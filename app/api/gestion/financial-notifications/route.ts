import { createClient } from '@/lib/supabase/server'
import { dateTime, moneyDh } from '@/lib/admin-types'
import { prepareFinancialNotifications, type FinancialNotification } from '@/lib/financial-notifications'

export const runtime='nodejs'
const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})

export async function GET(){
  try{
    const db=await createClient()
    const auth=await db.auth.getUser()
    if(auth.error||!auth.data.user)return respond({message:'Connexion requise.'},401)
    const profile=await db.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single()
    if(profile.error||!profile.data?.is_active||!['owner','receptionist'].includes(profile.data.role))return respond({message:'Accès non autorisé.'},403)
    const role=profile.data.role as 'owner'|'receptionist'
    const [payments,guarantees,adjustments,deductions]=await Promise.all([
      db.from('payments').select('id,reservation_id,amount,external_reference,received_at').eq('direction','payment').eq('status','pending').eq('method','bank_transfer').not('staff_request_key','is',null).order('received_at',{ascending:false}).limit(250),
      db.from('guarantee_entries').select('id,reservation_id,amount,reference,created_at').eq('kind','collection').eq('status','pending').eq('method','transfer').order('created_at',{ascending:false}).limit(250),
      role==='owner'?db.from('payment_adjustments').select('id,reservation_id,amount,kind,reason,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(250):Promise.resolve({data:[],error:null}),
      role==='owner'?db.from('guarantee_deductions').select('id,reservation_id,amount,reason,created_at').eq('status','pending').order('created_at',{ascending:false}).limit(250):Promise.resolve({data:[],error:null}),
    ])
    if(payments.error||guarantees.error||adjustments.error||deductions.error)return respond({message:'Alertes financières indisponibles.'},503)
    const reservationIds=[...new Set([...(payments.data??[]),...(guarantees.data??[]),...(adjustments.data??[]),...(deductions.data??[])].map(row=>row.reservation_id))]
    const reservations=reservationIds.length?await db.from('reservations').select('id,booking_reference').in('id',reservationIds):{data:[],error:null}
    if(reservations.error)return respond({message:'Alertes financières indisponibles.'},503)
    const references=new Map((reservations.data??[]).map(row=>[row.id,row.booking_reference]))
    const ref=(id:string)=>references.get(id)??'Dossier indisponible'
    const guaranteeHref=(id:string)=>`/gestion/paiements?reservation=${encodeURIComponent(id)}#franchise-assurance`
    const groups:FinancialNotification[][]=[
      (payments.data??[]).map(row=>({id:`payment-${row.id}`,kind:'rental_transfer',ownerOnly:false,title:'Virement de location à vérifier',description:`${moneyDh(row.amount)} · ${row.external_reference||'Référence non disponible'}`,reservationReference:ref(row.reservation_id),createdAt:row.received_at,dateLabel:dateTime(row.received_at),href:'/gestion/paiements#payment-history'})),
      (guarantees.data??[]).map(row=>({id:`guarantee-${row.id}`,kind:'guarantee_transfer',ownerOnly:false,title:'Virement de franchise assurance à vérifier',description:`${moneyDh(row.amount)} · ${row.reference||'Référence non disponible'}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:guaranteeHref(row.reservation_id)})),
      (adjustments.data??[]).map(row=>({id:`adjustment-${row.id}`,kind:'payment_adjustment',ownerOnly:true,title:row.kind==='refund'?'Remboursement à décider':'Correction comptable à décider',description:`${moneyDh(row.amount)} · ${row.reason}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:'/gestion/paiements#payment-adjustments'})),
      (deductions.data??[]).map(row=>({id:`deduction-${row.id}`,kind:'guarantee_deduction',ownerOnly:true,title:'Retenue de franchise assurance à décider',description:`${moneyDh(row.amount)} · ${row.reason}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:guaranteeHref(row.reservation_id)})),
    ]
    return respond(prepareFinancialNotifications(groups,role))
  }catch{return respond({message:'Alertes financières indisponibles.'},503)}
}
