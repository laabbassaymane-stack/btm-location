export type BookingAttempt={fingerprint:string;key:string}
export function bookingAttempt(previous:BookingAttempt|null,fingerprint:string,newKey:()=>string):BookingAttempt {
 return previous?.fingerprint===fingerprint?previous:{fingerprint,key:newKey()}
}
