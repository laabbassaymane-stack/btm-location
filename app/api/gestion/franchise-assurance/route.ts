import { createClient } from '@/lib/supabase/server'
import { dateTime } from '@/lib/admin-types'
import { validOrigin } from '@/lib/admin-backend'
import { guaranteeTotals, parseGuaranteeInput } from '@/lib/franchise-assurance'
import type { Json } from '@/types/database.types'
async function staff(){const db=await createClient();const auth=await db.auth.getUser();if(auth.error||!auth.data.user)return {error:Response.json({message:'Connexion requise.'},{status:401})};const profile=await db.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single();if(profile.error||!profile.data?.is_active||!['owner','receptionist'].includes(profile.data.role))return {error:Response.json({message:'Accès non autorisé.'},{status:403})};return {db,role:profile.data.role}}
const fail=(message:string,status=400)=>Response.json({message},{status,headers:{'Cache-Control':'private, no-store'}})
export async function GET(request:Request){try{
  const actor=await staff();if(actor.error)return actor.error
  const id=new URL(request.url).searchParams.get('reservation')??''
  if(!/^[0-9a-f-]{36}$/i.test(id))return fail('Dossier invalide.')
  const [booking,entries,deductions]=await Promise.all([actor.db.from('reservations').select('franchise_assurance_amount,status').eq('id',id).single(),actor.db.from('guarantee_entries').select('*').eq('reservation_id',id).order('created_at'),actor.db.from('guarantee_deductions').select('*').eq('reservation_id',id).order('created_at')])
  if(booking.error||entries.error||deductions.error)return fail('Franchise assurance indisponible. Vérifiez la migration.',503)
  const names=await actor.db.from('profiles').select('id,full_name');if(names.error)return fail('Équipe indisponible.',503)
  const name=(id:string|null)=>names.data.find(n=>n.id===id)?.full_name??id??'Serveur'
  const recordIds=[...entries.data.map(e=>e.id),...deductions.data.map(d=>d.id)]
  const audit=actor.role==='owner'&&recordIds.length?await actor.db.from('audit_logs').select('id,action,changed_at,changed_by,new_data').in('table_name',['guarantee_entries','guarantee_deductions']).in('record_id',recordIds).order('changed_at'):{data:[],error:null}
  if(audit.error)return fail('Audit indisponible.',503)
  return Response.json({...guaranteeTotals(booking.data.franchise_assurance_amount,entries.data,deductions.data),bookingStatus:booking.data.status,
    entries:entries.data.map(e=>({...e,request:undefined,receipt_snapshot:undefined,dateLabel:dateTime(e.verified_at??e.created_at),actor:name(e.recorded_by)})),deductions:deductions.data.map(d=>({...d,request:undefined,dateLabel:dateTime(d.created_at),actor:name(d.requested_by),decisionActor:name(d.decided_by)})),
    audit:(audit.data??[]).map(a=>({id:a.id,action:a.action,atLabel:dateTime(a.changed_at),actor:name(a.changed_by),reason:typeof a.new_data==='object'&&a.new_data&&!Array.isArray(a.new_data)?String(a.new_data.decision_reason??a.new_data.reason??''):''}))},{headers:{'Cache-Control':'private, no-store'}})
}catch{return fail('Franchise assurance indisponible.',503)}}
export async function POST(request:Request){if(!validOrigin(request))return fail('Origine non autorisée.',403);try{
  const actor=await staff();if(actor.error)return actor.error
  const raw=await request.text();if(raw.length>8000)return fail('Demande trop volumineuse.')
  let input;try{input=parseGuaranteeInput(JSON.parse(raw))}catch(cause){return fail((cause as Error).message)}
  const result=await actor.db.rpc('manage_franchise_assurance',{p_request:input as unknown as Json})
  if(result.error){const messages:Record<string,string>={guarantee_collection_blocked:'Collecte bloquée : dossier fermé, montant déjà reçu ou virement en attente.',guarantee_return_blocked:'Restitution bloquée : clôturez la location, traitez les virements et les demandes de retenue. Le montant doit être égal au montant détenu.',deduction_requires_evidence_and_held_funds:'Retenue impossible : dossier non clôturé, preuves manquantes ou fonds insuffisants.',deduction_exceeds_held:'Les fonds ou le dossier ont changé. Rechargez.',guarantee_retry_changed:'Tentative déjà utilisée avec des informations différentes.',guarantee_already_resolved:'Virement déjà traité.',deduction_already_resolved:'Demande déjà traitée.'};return fail(result.error.code==='42501'?'Action non autorisée.':result.error.code==='23505'?'Référence déjà enregistrée.':messages[result.error.message]??'Opération refusée. Rechargez le dossier et vérifiez les informations.',result.error.code==='42501'?403:result.error.code==='PGRST202'?503:409)}
  return Response.json({id:result.data},{headers:{'Cache-Control':'private, no-store'}})
}catch{return fail('Enregistrement interrompu. Réessayez la même tentative sans modifier les informations.',503)}}
