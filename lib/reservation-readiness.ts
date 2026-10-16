import type {Operation} from './operations'

export class ReservationReadinessError extends Error {
  constructor(message:string) { super(message) }
}

// Existing notes and repeated statuses must not retroactively invalidate legacy rentals.
export function checkReservationReadiness(
  reservation:string, current:string, target:string,
  inspections:Operation[], signedReservations:string[],
) {
  const starts = current==='confirmed' && target==='in_progress'
  const closes = current==='in_progress' && target==='completed'
  if (!starts && !closes) return
  if (starts && !signedReservations.includes(reservation)) {
    throw new ReservationReadinessError('Le contrat doit être signé, électroniquement ou sur papier enregistré, avant la remise du véhicule.')
  }
  const phase = starts ? 'Départ' : 'Retour'
  const valid = inspections.some(record => record.kind==='inspection' &&
    record.data.reservationId===reservation && record.data.phase===phase &&
    record.data.status==='Validé' && record.data.clientApproved===true && Boolean(record.signature||record.paperSignature?.fileId))
  if (!valid) throw new ReservationReadinessError(starts
    ? 'Validez l’état des lieux de départ avec les observations, les photos et la signature du client avant la remise du véhicule.'
    : 'Validez l’état des lieux de retour avant de terminer la location.')
}
