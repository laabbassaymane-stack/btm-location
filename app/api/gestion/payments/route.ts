import { createClient } from '@/lib/supabase/server'
import { validOrigin } from '@/lib/admin-backend'
import { parseManualPayment } from '@/lib/manual-payment'
import type { Json } from '@/types/database.types'
import { dateTime } from '@/lib/admin-types'
import { readDatabaseRows, readDatabaseIds } from '@/lib/database-pages'

async function staff() {
  const db=await createClient()
  const {data,error}=await db.auth.getUser()
  if(error||!data.user)return {error:Response.json({message:'Connexion requise.'},{status:401})}
  const profile=await db.from('profiles').select('role,is_active').eq('id',data.user.id).single()
  if(profile.error||!profile.data?.is_active||!['owner','receptionist'].includes(profile.data.role))return {error:Response.json({message:'Accès non autorisé.'},{status:403})}
  return {db,role:profile.data.role}
}
const fail=(message:string,status=400)=>Response.json({message},{status,headers:{'Cache-Control':'private, no-store'}})
const ok=(data:unknown)=>Response.json(data,{headers:{'Cache-Control':'private, no-store'}})
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
function rpcError(error:{code?:string;message:string}) {
  if(error.code==='42501')return fail('Action non autorisée.',403)
  if(error.code==='P0002')return fail('Dossier ou paiement introuvable.',404)
  if(error.code==='23505')return fail('Cette référence de paiement est déjà enregistrée.',409)
  if(error.code==='PGRST202'||error.code==='42703')return fail('La migration des encaissements doit être appliquée.',503)
  const messages:Record<string,string>={payment_retry_changed:'Une tentative existe déjà avec des informations différentes. Vérifiez l’historique.',reservation_cancelled:'Cette réservation est annulée.',payment_exceeds_collectible_balance:'Montant trop élevé : vérifiez le solde et les paiements en attente.',payment_already_resolved:'Ce virement a déjà été traité.',payment_verification_conflict:'Dossier modifié ou annulé : vérification du virement bloquée. Consultez le propriétaire.'}
  return fail(messages[error.message]??'Enregistrement impossible. Vérifiez l’historique avant de réessayer.',error.code==='22023'?400:409)
}
export async function GET(request:Request) {
  try {
    const actor=await staff();if(actor.error)return actor.error
    const id=new URL(request.url).searchParams.get('audit')
    if(id){
      if(actor.role!=='owner')return fail('Accès réservé au propriétaire.',403)
      if(!uuid.test(id))return fail('Paiement invalide.')
      const result=await actor.db.from('audit_logs').select('id,action,changed_at,changed_by,old_data,new_data').eq('table_name','payments').eq('record_id',id).order('changed_at')
      if(result.error)return fail('Historique indisponible.',503)
      const ids=[...new Set(result.data.map(row=>row.changed_by).filter((value):value is string=>Boolean(value)))]
      const names=ids.length?await actor.db.from('profiles').select('id,full_name').in('id',ids):{data:[],error:null}
      if(names.error)return fail('Historique indisponible.',503)
      return ok(result.data.map(row=>({id:row.id,action:row.action,at:row.changed_at,atLabel:dateTime(row.changed_at),actor:names.data?.find(p=>p.id===row.changed_by)?.full_name??row.changed_by??'Serveur',before:row.old_data,after:row.new_data})))
    }
    const payments=await readDatabaseRows((after,size)=>{
      let query=actor.db.from('payments').select('id,reservation_id,amount,received_at,completed_at,method,status,direction,external_reference,notes,recorded_by,staff_request_key,receipt_snapshot').order('id').limit(size)
      if(after)query=query.gt('id',after)
      return query
    })
    const result={data:payments.sort((a,b)=>b.received_at.localeCompare(a.received_at)||b.id.localeCompare(a.id))}
    const ids=[...new Set(result.data.map(p=>p.reservation_id))]
    const bookings={data:await readDatabaseIds(ids,(batch,after,size)=>{
      let query=actor.db.from('reservations').select('id,booking_reference').in('id',batch).order('id').limit(size)
      if(after)query=query.gt('id',after)
      return query
    })}
    const actors=[...new Set(result.data.map(p=>p.recorded_by).filter((id):id is string=>Boolean(id)))]
    const profiles={data:await readDatabaseIds(actors,(batch,after,size)=>{
      let query=actor.db.from('profiles').select('id,full_name').in('id',batch).order('id').limit(size)
      if(after)query=query.gt('id',after)
      return query
    })}
    return ok(result.data.map(p=>({id:p.id,reservationId:p.reservation_id,reservationReference:bookings.data?.find(r=>r.id===p.reservation_id)?.booking_reference??'—',amountDh:p.amount,date:p.received_at,dateLabel:dateTime(p.received_at),verifiedAt:p.completed_at,verifiedLabel:p.completed_at?dateTime(p.completed_at):null,method:p.method,direction:p.direction,
      status:p.direction==='refund'&&p.status==='completed'?'refunded':p.status==='completed'?'validated':['failed','cancelled'].includes(p.status)?'refused':'pending',source:p.method==='online'?'online':'manual',reference:p.external_reference??'',notes:p.notes??'',recordedBy:profiles.data?.find(a=>a.id===p.recorded_by)?.full_name??'Serveur',
      verifiable:p.method==='bank_transfer'&&p.status==='pending'&&Boolean(p.staff_request_key),isDemo:(p.external_reference??'').startsWith('DEMO-'),hasReceipt:p.status==='completed'&&p.direction==='payment',adjustmentKind:(p.receipt_snapshot as {adjustmentKind?:string}|null)?.adjustmentKind==='correction'?'correction':p.direction==='refund'?'refund':undefined})))
  }catch{return fail('Service de paiements indisponible.',503)}
}
export async function POST(request:Request) {
  if(!validOrigin(request))return fail('Origine non autorisée.',403)
  try{
    const actor=await staff();if(actor.error)return actor.error
    const raw=await request.text();if(raw.length>6000)return fail('Demande trop volumineuse.')
    let input;try{input=parseManualPayment(JSON.parse(raw))}catch(cause){return fail(cause instanceof Error?cause.message:'Paiement invalide.')}
    const result=await actor.db.rpc('collect_staff_payment',{p_request:input as unknown as Json})
    if(result.error)return rpcError(result.error)
    return ok({id:result.data,status:input.method==='transfer'?'pending':'validated'})
  }catch{return fail('Enregistrement interrompu. Vérifiez l’historique puis réessayez sans changer les informations.',503)}
}
export async function PATCH(request:Request) {
  if(!validOrigin(request))return fail('Origine non autorisée.',403)
  try{
    const actor=await staff();if(actor.error)return actor.error
    const raw=await request.text();if(raw.length>4000)return fail('Demande trop volumineuse.')
    const input=JSON.parse(raw)
    if(!uuid.test(String(input.id))||typeof input.accept!=='boolean'||typeof input.reason!=='string'||input.reason.trim().length<5||input.reason.length>1000)return fail('Indiquez un motif de vérification (5 à 1000 caractères).')
    const result=await actor.db.rpc('verify_staff_transfer',{p_payment:input.id,p_accept:input.accept,p_reason:input.reason.trim()})
    if(result.error)return rpcError(result.error)
    return ok({id:result.data})
  }catch{return fail('Vérification indisponible.',503)}
}
