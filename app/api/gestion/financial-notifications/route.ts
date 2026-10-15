import { createClient } from '@/lib/supabase/server'
import { dateTime, moneyDh } from '@/lib/admin-types'
import { prepareFinancialNotifications, type FinancialNotification } from '@/lib/financial-notifications'

export const runtime='nodejs'
const respond=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const PAGE_SIZE=50
const READ_BATCH_SIZE=200

type PaymentRow={id:string;reservation_id:string;amount:number;external_reference:string|null;received_at:string}
type GuaranteeRow={id:string;reservation_id:string;amount:number;reference:string|null;created_at:string}
type AdjustmentRow={id:string;reservation_id:string;amount:number;kind:string;reason:string;created_at:string;decided_at?:string|null}
type DeductionRow={id:string;reservation_id:string;amount:number;reason:string;created_at:string}
type ReadResult<T>={data:T[]|null;error:{message:string}|null}

async function readThrough<T>(required:number,query:(from:number,to:number)=>PromiseLike<ReadResult<T>>){
  const rows:T[]=[]
  for(let from=0;from<required;from+=READ_BATCH_SIZE){
    const to=Math.min(required,from+READ_BATCH_SIZE)-1
    const result=await query(from,to)
    if(result.error)return {data:rows,error:result.error}
    const batch=result.data??[]
    rows.push(...batch)
    if(batch.length<to-from+1)break
  }
  return {data:rows,error:null}
}

export async function GET(request:Request){
  try{
    const url=new URL(request.url)
    const requestedPage=Number(url.searchParams.get('page')??'1')
    const page=Number.isSafeInteger(requestedPage)&&requestedPage>0?requestedPage:1
    const requestedFilter=url.searchParams.get('filter')
    const filter=requestedFilter==='verification'||requestedFilter==='owner'?requestedFilter:'all'
    const db=await createClient()
    const auth=await db.auth.getUser()
    if(auth.error||!auth.data.user)return respond({message:'Connexion requise.'},401)
    const profile=await db.from('profiles').select('role,is_active').eq('id',auth.data.user.id).single()
    if(profile.error||!profile.data?.is_active||!['owner','receptionist'].includes(profile.data.role))return respond({message:'Accès non autorisé.'},403)
    const role=profile.data.role as 'owner'|'receptionist'
    const includeVerification=filter!=='owner'
    const includeOwner=role==='owner'&&filter!=='verification'
    const required=page*PAGE_SIZE
    const [paymentCount,guaranteeCount,adjustmentCount,deductionCount,payments,guarantees,adjustments,deductions,authorizedCount,authorizedRefunds]=await Promise.all([
      db.from('payments').select('id',{count:'exact',head:true}).eq('direction','payment').eq('status','pending').eq('method','bank_transfer').not('staff_request_key','is',null),
      db.from('guarantee_entries').select('id',{count:'exact',head:true}).eq('kind','collection').eq('status','pending').eq('method','transfer'),
      role==='owner'?db.from('payment_adjustments').select('id',{count:'exact',head:true}).eq('status','pending'):Promise.resolve({count:0,error:null}),
      role==='owner'?db.from('guarantee_deductions').select('id',{count:'exact',head:true}).eq('status','pending'):Promise.resolve({count:0,error:null}),
      includeVerification?readThrough<PaymentRow>(required,(from,to)=>db.from('payments').select('id,reservation_id,amount,external_reference,received_at').eq('direction','payment').eq('status','pending').eq('method','bank_transfer').not('staff_request_key','is',null).order('received_at',{ascending:false}).order('id',{ascending:false}).range(from,to)):Promise.resolve({data:[],error:null}),
      includeVerification?readThrough<GuaranteeRow>(required,(from,to)=>db.from('guarantee_entries').select('id,reservation_id,amount,reference,created_at').eq('kind','collection').eq('status','pending').eq('method','transfer').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)):Promise.resolve({data:[],error:null}),
      includeOwner?readThrough<AdjustmentRow>(required,(from,to)=>db.from('payment_adjustments').select('id,reservation_id,amount,kind,reason,created_at').eq('status','pending').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)):Promise.resolve({data:[],error:null}),
      includeOwner?readThrough<DeductionRow>(required,(from,to)=>db.from('guarantee_deductions').select('id,reservation_id,amount,reason,created_at').eq('status','pending').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)):Promise.resolve({data:[],error:null}),
      db.from('payment_adjustments').select('id',{count:'exact',head:true}).eq('status','authorized'),
      includeVerification?readThrough<AdjustmentRow>(required,(from,to)=>db.from('payment_adjustments').select('id,reservation_id,amount,kind,reason,created_at,decided_at').eq('status','authorized').order('created_at',{ascending:false}).order('id',{ascending:false}).range(from,to)):Promise.resolve({data:[],error:null}),
    ])
    if(authorizedCount.error||authorizedRefunds.error||paymentCount.error||guaranteeCount.error||adjustmentCount.error||deductionCount.error||payments.error||guarantees.error||adjustments.error||deductions.error)return respond({message:'Alertes financières indisponibles.'},503)
    const reservationIds=[...new Set([...(payments.data??[]),...(guarantees.data??[]),...(adjustments.data??[]),...(deductions.data??[]),...(authorizedRefunds.data??[])].map(row=>row.reservation_id))]
    const reservations=reservationIds.length?await db.from('reservations').select('id,booking_reference').in('id',reservationIds):{data:[],error:null}
    if(reservations.error)return respond({message:'Alertes financières indisponibles.'},503)
    const references=new Map((reservations.data??[]).map(row=>[row.id,row.booking_reference]))
    const ref=(id:string)=>references.get(id)??'Dossier indisponible'
    const guaranteeHref=(id:string)=>`/gestion/paiements?reservation=${encodeURIComponent(id)}#franchise-assurance`
    const groups:FinancialNotification[][]=[
      (authorizedRefunds.data??[]).map(row=>({id:`refund-execution-${row.id}`,kind:'refund_execution',ownerOnly:false,title:'Remboursement autorisé — à exécuter',description:`${moneyDh(row.amount)} · confirmer seulement après restitution réelle`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.decided_at??row.created_at),href:'/gestion/paiements#payment-adjustments'})),
      (payments.data??[]).map(row=>({id:`payment-${row.id}`,kind:'rental_transfer',ownerOnly:false,title:'Virement de location à vérifier',description:`${moneyDh(row.amount)} · ${row.external_reference||'Référence non disponible'}`,reservationReference:ref(row.reservation_id),createdAt:row.received_at,dateLabel:dateTime(row.received_at),href:`/gestion/paiements?reservation=${encodeURIComponent(row.reservation_id)}#payment-history`})),
      (guarantees.data??[]).map(row=>({id:`guarantee-${row.id}`,kind:'guarantee_transfer',ownerOnly:false,title:'Virement de franchise assurance à vérifier',description:`${moneyDh(row.amount)} · ${row.reference||'Référence non disponible'}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:guaranteeHref(row.reservation_id)})),
      (adjustments.data??[]).map(row=>({id:`adjustment-${row.id}`,kind:'payment_adjustment',ownerOnly:true,title:row.kind==='refund'?'Remboursement à décider':'Correction comptable à décider',description:`${moneyDh(row.amount)} · ${row.reason}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:'/gestion/paiements#payment-adjustments'})),
      (deductions.data??[]).map(row=>({id:`deduction-${row.id}`,kind:'guarantee_deduction',ownerOnly:true,title:'Retenue de franchise assurance à décider',description:`${moneyDh(row.amount)} · ${row.reason}`,reservationReference:ref(row.reservation_id),createdAt:row.created_at,dateLabel:dateTime(row.created_at),href:guaranteeHref(row.reservation_id)})),
    ]
    const verification=(paymentCount.count??0)+(guaranteeCount.count??0)+(authorizedCount.count??0)
    const ownerDecision=role==='owner'?(adjustmentCount.count??0)+(deductionCount.count??0):0
    const total=verification+ownerDecision
    const selectedTotal=filter==='verification'?verification:filter==='owner'?ownerDecision:total
    return respond(prepareFinancialNotifications(groups,role,{page,pageSize:PAGE_SIZE,total:selectedTotal,counts:{total,verification,ownerDecision}}))
  }catch{return respond({message:'Alertes financières indisponibles.'},503)}
}
