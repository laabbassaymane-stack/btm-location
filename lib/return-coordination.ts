import 'server-only'
import {createAdminClient} from './supabase/admin'
import {BackendError} from './admin-backend'
import type {OperationsCatalog} from './operations'

const messages:Record<string,string>={
 return_extension_pending:'Un avenant attend une signature. Le propriétaire doit l’annuler avant de valider le retour.',
 return_reservation_changed:'Les dates, le véhicule ou le montant ont changé. Rechargez le dossier avant de valider le retour.',
 return_reserved:'La validation de ce retour est engagée. Reprenez ce même dossier ; aucune suppression ni prolongation n’est possible.',
 return_not_started:'La location doit avoir commencé avant de valider le retour.',
 staff_required:'Ce compte n’est plus autorisé.',
}
export async function coordinateReturn(actor:string,reservation:string,inspection:string,booking?:OperationsCatalog['reservations'][number]){
 let result
 try{result=await createAdminClient().rpc('reserve_rental_return',{
  p_actor:actor,p_reservation:reservation,p_inspection:inspection,
  p_action:booking?'reserve':'check_delete',
  p_expected:booking?{vehicleId:booking.vehicle_id,pickupAt:booking.pickup_at,returnAt:booking.return_at,totalAmount:booking.total_amount}:null,
 })}catch{throw new BackendError('Coordination du retour indisponible. Réessayez ce même dossier ; sa validation reste en attente et ses pièces sont protégées.',503)}
 if(result.error)throw new BackendError(messages[result.error.message]??'Coordination du retour indisponible. Ne validez pas depuis une ancienne version ; réessayez ce même dossier.',result.error.code==='42501'?403:result.error.code==='P0001'?409:503)
}
