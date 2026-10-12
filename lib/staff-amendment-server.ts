import 'server-only'
import {isRealPayment} from './real-payment'
import { createAdminClient } from './supabase/admin'
import { publicContent } from './cms-store'
import { freezeContractBooking, hasPreparedContract } from './contract-store'
import { amendmentBlocked, amendmentVehicleError, canonicalJson, parseAmendment, type AmendmentInput } from './reservation-amendment'
import { staffBookingQuote, UUID } from './staff-booking'
import { MIN_RENTAL_MS } from './rental'
import type { Json } from '@/types/database.types'

const headers={'Cache-Control':'private, no-store'}
const response=(message:string,status=409)=>Response.json({message},{status,headers})
export async function loadAmendment(request:Request) {
  const url=new URL(request.url),id=url.searchParams.get('id')??''
  if(!UUID.test(id))return response('Identifiant invalide.',400)
  const db=createAdminClient()
  const result=await db.from('reservations').select('*').eq('id',id).single()
  if(result.error||!result.data)return response('Dossier introuvable ou nouvelle migration non activée.',503)
  const booking=result.data
  if(!('contract_prepared_at' in booking))return response('Appliquez la nouvelle migration de modification des réservations.',503)
  if(!booking.contract_prepared_at&&await hasPreparedContract(id)){
    await freezeContractBooking(id,booking.public_token)
    return response('Un contrat a déjà été préparé. Un avenant est nécessaire; la modification directe est bloquée.')
  }
  if(booking.partner_operation_id)return response('Un véhicule partenaire est affecté. Revenez au véhicule initial avant une modification de dates.')
  const blocked=amendmentBlocked(booking)
  if(blocked)return response(blocked)
  const start=url.searchParams.get('pickupAt'),end=url.searchParams.get('returnAt')
  if(start||end){
    const from=Date.parse(start??''),to=Date.parse(end??'')
    if(!Number.isFinite(from)||!Number.isFinite(to)||to-from<MIN_RENTAL_MS||to-from>90*86400000||from<Date.now()-60000)return response('Période invalide : minimum 3 jours complets.',400)
    const [vehicles,reservations,holds,blocks]=await Promise.all([
      db.from('vehicles').select('id,status').eq('id',booking.vehicle_id),
      db.from('reservations').select('fleet_vehicle_id').eq('fleet_vehicle_id',booking.vehicle_id).neq('id',id).in('status',['confirmed','in_progress']).lt('pickup_at',end!).gt('return_at',start!),
      db.from('reservation_holds').select('vehicle_id').eq('vehicle_id',booking.vehicle_id).neq('reservation_id',id).is('released_at',null).gt('expires_at',new Date().toISOString()).lt('starts_at',end!).gt('ends_at',start!),
      db.from('vehicle_blocks').select('vehicle_id').eq('vehicle_id',booking.vehicle_id).lt('starts_at',end!).gt('ends_at',start!),
    ])
    if(vehicles.error||reservations.error||holds.error||blocks.error)return response('Disponibilité indisponible.',503)
    const unavailable=new Set([...reservations.data.map(x=>({vehicle_id:x.fleet_vehicle_id})),...holds.data,...blocks.data].map(item=>item.vehicle_id))
    return Response.json({availability:Object.fromEntries(vehicles.data.map(v=>[v.id,v.status==='active'&&!unavailable.has(v.id)]))},{headers})
  }
  const payments=await db.from('payments').select('amount,direction,status,provider,metadata,external_reference').eq('reservation_id',id)
  const vehicle=await db.from('vehicles').select('brand,model,registration_number').eq('id',booking.vehicle_id).single()
  if(vehicle.error)return response('Impossible de charger le véhicule réservé.',503)
  if(payments.error)return response('Paiements indisponibles.',503)
  const paid=payments.data.filter(p=>p.status==='completed'&&isRealPayment(p)).reduce((sum,p)=>sum+(p.direction==='refund'?-p.amount:p.amount),0)
  return Response.json({current:{id,reference:booking.booking_reference,updatedAt:booking.updated_at,status:booking.status,
    vehicleId:booking.vehicle_id,vehicleLabel:`${vehicle.data.brand} ${vehicle.data.model} · ${vehicle.data.registration_number}`,pickupAt:booking.pickup_at,returnAt:booking.return_at,pickupLocation:booking.pickup_location,returnLocation:booking.return_location,
    deliveryAddress:booking.delivery_address??'',flightNumber:booking.flight_number??'',optionIds:(Array.isArray(booking.selected_options)?booking.selected_options:[]).flatMap(item=>item&&typeof item==='object'&&!Array.isArray(item)&&typeof item.id==='string'?[item.id]:[]),
    totalDh:booking.total_amount,paidDh:paid,franchiseAssuranceDh:booking.franchise_assurance_amount,paymentMode:booking.payment_mode??'deposit'}},{headers})
}
export async function saveAmendment(request:Request,actor:string) {
  const raw=await request.text()
  if(raw.length>20000)return response('Demande trop volumineuse.',413)
  let body,input:AmendmentInput
  try{body=JSON.parse(raw);input=parseAmendment(body)}catch(cause){return response(cause instanceof Error?cause.message:'Données invalides.',400)}
  const db=createAdminClient()
  // Retries return the original result without replaying pricing or overwriting
  // later changes. No privileged/customer/checkout fields are accepted.
  if(body.preview!==true){
    const attempt=await db.from('reservation_amendments').select('actor_id,request,after_data').eq('request_key',input.requestKey).maybeSingle()
    if(attempt.error)return response('La nouvelle migration doit être activée.',503)
    if(attempt.data){
      if(attempt.data.actor_id!==actor||canonicalJson(attempt.data.request)!==canonicalJson(input))return response('Cette tentative a déjà été utilisée pour une autre modification.')
      return Response.json({id:input.reservationId,replayed:true},{headers})
    }
  }
  const row=await db.from('reservations').select('*').eq('id',input.reservationId).single()
  if(row.error||!row.data)return response('Dossier introuvable.',404)
  const booking=row.data
  const vehicleError=amendmentVehicleError(booking.vehicle_id,input.vehicleId)
  if(vehicleError)return response(vehicleError)
  if(!('contract_prepared_at' in booking))return response('La nouvelle migration doit être activée.',503)
  if(!booking.contract_prepared_at&&await hasPreparedContract(booking.id)){
    await freezeContractBooking(booking.id,booking.public_token)
    return response('Un contrat existe déjà. Un avenant est nécessaire.')
  }
  const blocked=amendmentBlocked(booking)
  if(blocked)return response(blocked)
  if(Date.parse(input.expectedUpdatedAt)!==Date.parse(booking.updated_at)){
    // The concurrent first submission can finish between our initial retry
    // lookup and the reservation read. Re-check before reporting a stale form.
    if(body.preview!==true){
      const attempt=await db.from('reservation_amendments').select('actor_id,request').eq('request_key',input.requestKey).maybeSingle()
      if(attempt.data?.actor_id===actor&&canonicalJson(attempt.data.request)===canonicalJson(input))return Response.json({id:input.reservationId,replayed:true},{headers})
    }
    return response('Le dossier a changé. Fermez puis rouvrez la modification.')
  }
  const [content,vehicle,payments,holds]=await Promise.all([publicContent(),db.from('vehicles').select('daily_rate,security_deposit,status').eq('id',input.vehicleId).single(),
    db.from('payments').select('amount,direction,status,provider,metadata,external_reference').eq('reservation_id',booking.id),
    db.from('reservation_holds').select('id').eq('reservation_id',booking.id).is('released_at',null).gt('expires_at',new Date().toISOString())])
  if(vehicle.error||vehicle.data.status!=='active')return response('Véhicule indisponible.')
  if(payments.error||holds.error)return response('Impossible de vérifier les paiements.',503)
  if(payments.data.some(p=>p.status==='pending')||(booking.status==='pending'&&holds.data.length))return response('Un paiement ou checkout est en cours. Terminez-le ou attendez son expiration avant de modifier.')
  const paid=payments.data.filter(p=>p.status==='completed'&&isRealPayment(p)).reduce((sum,p)=>sum+(p.direction==='refund'?-p.amount:p.amount),0)
  let quote
  try{
    if(booking.payment_mode!==null&&!['deposit','full'].includes(booking.payment_mode))return response('Mode de paiement du dossier invalide.',409)
    quote=staffBookingQuote({...input,paymentMode:booking.payment_mode==='full'?'full':'deposit'},
      {daily_rate:booking.daily_rate_locked,security_deposit:vehicle.data.security_deposit},content)
    // Preserve the original checkout policy. Editing does not turn an online
    // booking into a pay-later booking or change its chosen payment mode.
  }catch(cause){return response(cause instanceof Error?cause.message:'Calcul impossible.',400)}
  const trustedQuote={...quote,checkoutMethod:typeof booking.pricing_snapshot==='object'&&booking.pricing_snapshot&&!Array.isArray(booking.pricing_snapshot)?booking.pricing_snapshot.checkoutMethod??'pay_later':'pay_later'}
  const review={quote:trustedQuote,oldTotalDh:booking.total_amount,newTotalDh:quote.totalAmountDh,paidDh:paid,differenceDh:Math.round((quote.totalAmountDh-booking.total_amount)*100)/100,balanceDh:Math.max(0,Math.round((quote.totalAmountDh-paid)*100)/100),refundRequiredDh:Math.max(0,Math.round((paid-quote.totalAmountDh)*100)/100)}
  if(body.preview===true)return Response.json(review,{headers})
  if(canonicalJson(body.review)!==canonicalJson(review))return response('Le prix ou les paiements ont changé. Vérifiez le nouveau récapitulatif.')
  if(review.refundRequiredDh>0)return response('Un remboursement est nécessaire avant cette réduction. Aucun remboursement automatique ne sera créé.')
  const result=await db.rpc('amend_staff_reservation',{p_actor:actor,p_request:input as unknown as Json,p_quote:trustedQuote as Json,p_paid:paid})
  if(result.error){
    const messages:Record<string,string>={vehicle_replacement_required:'Le remplacement du véhicule nécessite une procédure séparée.',vehicle_unavailable:'Le véhicule réservé est indisponible pour ces dates.',reservation_changed:'Le dossier a changé. Fermez puis rouvrez la modification.',amendment_blocked:'Modification bloquée : statut, départ passé ou contrat préparé.',checkout_in_progress:'Un paiement ou checkout est en cours.',payments_changed:'Les paiements ont changé. Vérifiez le nouveau récapitulatif.',refund_required:'Un remboursement est nécessaire avant cette réduction.',rate_changed:'Le tarif a changé. Vérifiez le récapitulatif.',staff_required:'Ce compte n’est plus autorisé.',request_key_reused:'Cette tentative est déjà utilisée.'}
    return response(messages[result.error.message]??'Impossible de modifier la réservation.',result.error.code==='42501'?403:result.error.code==='P0001'||result.error.code==='23P01'?409:503)
  }
  return Response.json(result.data,{headers})
}
