import 'server-only'
import {operationRecords, signedReservationIds} from './operations-store'
import {checkReservationReadiness} from './reservation-readiness'

export async function requireReservationReadiness(reservation:string,current:string,target:string) {
  if (!((current==='confirmed' && target==='in_progress') ||
    (current==='in_progress' && target==='completed'))) return
  const [inspections, signed] = await Promise.all([
    operationRecords('inspection'),
    target==='in_progress' ? signedReservationIds() : Promise.resolve([]),
  ])
  checkReservationReadiness(reservation,current,target,inspections,signed)
}
