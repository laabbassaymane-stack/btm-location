import { parseStaffBooking, UUID, type StaffBookingInput, type StaffBookingQuote } from './staff-booking'

export type AmendmentCurrent = {id:string;reference:string;updatedAt:string;status:string;vehicleId:string;vehicleLabel:string;pickupAt:string;returnAt:string;pickupLocation:string;returnLocation:string;deliveryAddress:string;flightNumber:string;optionIds:string[];totalDh:number;paidDh:number;franchiseAssuranceDh?:number;paymentMode:string}
export type AmendmentReview = {quote:Omit<StaffBookingQuote,'checkoutMethod'> & {checkoutMethod:unknown};oldTotalDh:number;newTotalDh:number;paidDh:number;differenceDh:number;balanceDh:number;refundRequiredDh:number}

export type AmendmentInput = Pick<StaffBookingInput,'requestKey'|'vehicleId'|'pickupAt'|'returnAt'|'pickupLocation'|'returnLocation'|'deliveryAddress'|'flightNumber'|'optionIds'> & {
  reservationId:string; expectedUpdatedAt:string; reason:string
}
export function parseAmendment(raw:unknown):AmendmentInput {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Données invalides.')
  const body=raw as Record<string,unknown>
  if(typeof body.reservationId!=='string'||!UUID.test(body.reservationId)||typeof body.expectedUpdatedAt!=='string'||!Number.isFinite(Date.parse(body.expectedUpdatedAt)))throw new Error('Dossier invalide. Rechargez-le.')
  if(typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>1000)throw new Error('Indiquez un motif de modification (5 à 1 000 caractères).')
  const booking=parseStaffBooking({...body,channel:'phone',initialStatus:'requested',customerId:'',customer:{name:'Validation',phone:'0600000000',email:''},paymentMode:'deposit',notes:''})
  const {requestKey,vehicleId,pickupAt,returnAt,pickupLocation,returnLocation,deliveryAddress,flightNumber,optionIds}=booking
  return {reservationId:body.reservationId,expectedUpdatedAt:body.expectedUpdatedAt,reason:body.reason.trim(),requestKey,vehicleId,pickupAt,returnAt,pickupLocation,returnLocation,deliveryAddress,flightNumber,optionIds}
}
export function amendmentBlocked(booking:{status:string;pickup_at:string;contract_prepared_at?:string|null},now=Date.now()) {
  if(!['pending','confirmed'].includes(booking.status))return 'Seules les demandes et réservations confirmées avant départ peuvent être modifiées.'
  if(Date.parse(booking.pickup_at)<=now)return 'Le départ est déjà passé. Utilisez une action dédiée à la location en cours.'
  if(booking.contract_prepared_at)return 'Un contrat a déjà été préparé. Un avenant est nécessaire; la modification directe est bloquée.'
  return ''
}
export function amendmentVehicleError(currentVehicleId:string,requestedVehicleId:string) {
  return currentVehicleId===requestedVehicleId?'':'Le véhicule réservé ne peut pas être changé ici. Un remplacement doit être traité séparément avec l’accord du client.'
}
export function canonicalJson(value:unknown):string {
  if(Array.isArray(value))return `[${value.map(canonicalJson).join(',')}]`
  if(value&&typeof value==='object')return `{${Object.entries(value).sort(([a],[b])=>a.localeCompare(b)).map(([key,item])=>`${JSON.stringify(key)}:${canonicalJson(item)}`).join(',')}}`
  return JSON.stringify(value)
}
