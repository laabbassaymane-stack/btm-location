export type DemoOutcome = 'success' | 'refused' | 'cancelled' | 'pending'
export type CheckoutMethod = 'online' | 'pay_later'
export type ReservationCheckout = { reservationId:string; publicToken:string; reference:string; holdExpiresAt:string; paymentAttemptKey?:string; checkoutMethod:CheckoutMethod; payment:{ mode:'deposit'|'full'; amountDh:number; currency:'MAD' } }
export type ReservationRequest = { vehicleSlug:string; pickupAt:string; returnAt:string; pickupLocation:string; returnLocation:string; deliveryAddress:string; flightNumber:string; locale:'fr'|'en'|'ar'; optionIds:string[]; paymentMode:'deposit'|'full'; checkoutMethod:CheckoutMethod; termsAccepted:true; customer:{ name:string; phone:string; email:string; message:string } }
export type PaymentResult = { status:DemoOutcome; simulated:boolean; paidAmount:number; reference:string; transactionReference?:string|null; paidAt?:string }
export type AvailabilityResult = { pickupAt:string; returnAt:string; availability:Record<string,boolean> }
export const checkoutMethodEnabled=(method:CheckoutMethod)=>method==='pay_later'
export const agencyPaymentResult=(checkout:ReservationCheckout):PaymentResult=>({status:'pending',simulated:false,paidAmount:0,reference:checkout.reference})

async function post<T>(path:string,body:unknown):Promise<T>{
  const response=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const payload=await response.json().catch(()=>({}))
  if(!response.ok)throw new Error(payload.message||'La demande a échoué.')
  return payload as T
}

export const createReservation=(input:ReservationRequest)=>post<ReservationCheckout>('/api/reservations',input)
export async function checkAvailability(pickupAt:string,returnAt:string):Promise<AvailabilityResult>{
  const query=new URLSearchParams({pickupAt,returnAt})
  const response=await fetch(`/api/availability?${query}`,{cache:'no-store'})
  const payload=await response.json().catch(()=>({}))
  if(!response.ok)throw new Error(payload.message||'Impossible de vérifier la disponibilité.')
  return payload as AvailabilityResult
}
