export type DemoOutcome = 'success' | 'refused' | 'cancelled' | 'pending'
export type CheckoutMethod = 'online' | 'pay_later'
export type ReservationCheckout = { reservationId:string; publicToken:string; reference:string; holdExpiresAt:string; paymentAttemptKey?:string; checkoutMethod:CheckoutMethod; payment:{ mode:'deposit'|'full'; amountDh:number; currency:'MAD' } }
export type ReservationRequest = { requestKey:string; vehicleSlug:string; pickupAt:string; returnAt:string; pickupLocation:string; returnLocation:string; deliveryAddress:string; flightNumber:string; locale:'fr'|'en'|'ar'; optionIds:string[]; paymentMode:'deposit'|'full'; checkoutMethod:CheckoutMethod; termsAccepted:true; customer:{ name:string; phone:string; email:string; message:string } }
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
export function verifiedAvailability(payload:unknown,pickupAt:string,returnAt:string):AvailabilityResult {
  if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Invalid availability response')
  const result=payload as Partial<AvailabilityResult>
  if(typeof result.pickupAt!=='string'||typeof result.returnAt!=='string'||
    !Number.isFinite(Date.parse(pickupAt))||!Number.isFinite(Date.parse(returnAt))||
    Date.parse(result.pickupAt)!==Date.parse(pickupAt)||Date.parse(result.returnAt)!==Date.parse(returnAt)||
    !result.availability||typeof result.availability!=='object'||Array.isArray(result.availability)||
    Object.values(result.availability).some(value=>typeof value!=='boolean'))throw new Error('Invalid availability response')
  return result as AvailabilityResult
}
export async function checkAvailability(pickupAt:string,returnAt:string,signal?:AbortSignal):Promise<AvailabilityResult>{
  const query=new URLSearchParams({pickupAt,returnAt})
  const controller=new AbortController()
  const abort=()=>controller.abort()
  signal?.addEventListener('abort',abort,{once:true})
  if(signal?.aborted)controller.abort()
  const timeout=setTimeout(abort,10_000)
  try {
    const response=await fetch(`/api/availability?${query}`,{cache:'no-store',signal:controller.signal})
    const payload=await response.json()
    if(!response.ok)throw new Error('Impossible de vérifier la disponibilité.')
    return verifiedAvailability(payload,pickupAt,returnAt)
  } finally {clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
