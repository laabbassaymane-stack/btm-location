import { createClient } from '@/lib/supabase/server'
import { validOrigin } from '@/lib/admin-backend'
import { dateTime } from '@/lib/admin-types'
import { parsePaymentAdjustment } from '@/lib/payment-adjustment'
import type { Json } from '@/types/database.types'
import { readDatabaseRows, readDatabaseIds } from '@/lib/database-pages'

const fail=(message:string,status=400)=>Response.json({message},{status,headers:{'Cache-Control':'private, no-store'}})
const ok=(body:unknown)=>Response.json(body,{headers:{'Cache-Control':'private, no-store'}})
async function staff(){const db=await createClient();const auth=await db.auth.getUser();if(auth.error||!auth.data.user)return {error:fail('Connexion requise.',401)};const profile=await db.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single();if(profile.error||!profile.data?.is_active||!['owner','receptionist'].includes(profile.data.role))return {error:fail('Accès non autorisé.',403)};return {db,role:profile.data.role,userId:auth.data.user.id}}
function rpcError(error:{code?:string;message:string}){
  const messages:Record<string,string>={invalid_adjustment:'Demande invalide. Vérifiez le montant, le motif, la preuve et le mode de remboursement.',invalid_adjustment_decision:'Décision invalide. Confirmez la vérification et indiquez un motif.',adjustment_retry_changed:'Cette tentative existe avec des informations différentes. Rechargez l’historique.',completed_payment_required:'Seul un paiement encaissé peut être corrigé ou remboursé.',online_refund_provider_required:'Un paiement en ligne doit être remboursé par le prestataire de paiement.',adjustment_exceeds_available:'Ce montant dépasse la partie encore disponible de ce paiement.',adjustment_already_resolved:'Cette demande a déjà été traitée.',owner_required:'Décision réservée au propriétaire.',refund_authorization_required:'Le remboursement doit être autorisé par le propriétaire avant sa confirmation.',invalid_adjustment_execution:'Vérifiez le mode, la référence et la confirmation de restitution.'}
  if(error.code==='42501')return fail(messages[error.message]??'Action non autorisée.',403)
  if(error.code==='P0002')return fail('Paiement ou demande introuvable.',404)
  if(error.code==='PGRST202'||error.code==='42P01')return fail('La migration des corrections et remboursements doit être appliquée.',503)
  return fail(messages[error.message]??'Opération refusée. Rechargez puis vérifiez les informations.',error.code==='22023'?400:409)
}
export async function GET(){try{
  const actor=await staff();if(actor.error)return actor.error
  const adjustments=await readDatabaseRows((after,size)=>{
    let query=actor.db.from('payment_adjustments').select('*').order('id').limit(size)
    if(after)query=query.gt('id',after)
    return query
  })
  const result={data:adjustments.sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id))}
  const reservationIds=[...new Set(result.data.map(row=>row.reservation_id))],personIds=[...new Set(result.data.flatMap(row=>[row.requested_by,row.decided_by,row.executed_by]).filter((id):id is string=>Boolean(id)))]
  const [bookingRows,personRows]=await Promise.all([
    readDatabaseIds(reservationIds,(batch,after,size)=>{
      let query=actor.db.from('reservations').select('id,booking_reference').in('id',batch).order('id').limit(size)
      if(after)query=query.gt('id',after)
      return query
    }),
    readDatabaseIds(personIds,(batch,after,size)=>{
      let query=actor.db.from('profiles').select('id,full_name').in('id',batch).order('id').limit(size)
      if(after)query=query.gt('id',after)
      return query
    }),
  ])
  const bookings={data:bookingRows},people={data:personRows}
  const name=(id:string|null)=>people.data?.find(person=>person.id===id)?.full_name??(id?'Ancien membre':'—')
  return ok(result.data.map(row=>({id:row.id,reservationId:row.reservation_id,reservationReference:bookings.data?.find(booking=>booking.id===row.reservation_id)?.booking_reference??'—',paymentId:row.payment_id,kind:row.kind,amountDh:row.amount,reason:row.reason,evidence:row.evidence,refundMethod:row.refund_method??'',reference:row.external_reference??'',status:row.status,requestedBy:name(row.requested_by),createdAt:row.created_at,dateLabel:dateTime(row.created_at),decidedBy:name(row.decided_by),decidedAt:row.decided_at,decisionLabel:row.decided_at?dateTime(row.decided_at):null,decisionReason:row.decision_reason??'',resultingPaymentId:row.resulting_payment_id,workflowVersion:row.workflow_version,executedBy:name(row.executed_by),executionLabel:row.executed_at?dateTime(row.executed_at):null,executionReason:row.execution_reason??''})))
}catch{return fail('Demandes indisponibles.',503)}}
export async function POST(request:Request){if(!validOrigin(request))return fail('Origine non autorisée.',403);try{
  const actor=await staff();if(actor.error)return actor.error
  const raw=await request.text();if(raw.length>8000)return fail('Demande trop volumineuse.',413)
  let input;try{input=parsePaymentAdjustment(JSON.parse(raw))}catch(cause){return fail(cause instanceof Error?cause.message:'Demande invalide.')}
  if(!['request','execute'].includes(input.action)&&actor.role!=='owner')return fail('Décision réservée au propriétaire.',403)
  const result=await actor.db.rpc('manage_payment_adjustment_v2',{p_request:input as unknown as Json})
  if(result.error)return rpcError(result.error)
  return ok({id:result.data})
}catch{return fail('Enregistrement interrompu. Rechargez l’historique avant de réessayer.',503)}}
