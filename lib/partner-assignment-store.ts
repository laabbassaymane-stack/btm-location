import 'server-only'
import {randomUUID} from 'node:crypto'
import {queryTransaction} from './cms-store'
import {createAdminClient} from './supabase/admin'
import {operationById,type OperationsActor} from './operations-store'
import {hasPreparedContract} from './contract-store'
import {BackendError} from './admin-backend'
import {casablancaTimeToIso} from './casablanca-time'
import type {Json} from '@/types/database.types'
import type {Operation,OperationsCatalog} from './operations'

const messages:Record<string,string>={owner_required:'Accès réservé au propriétaire.',reservation_changed:'La réservation a changé. Actualisez puis réessayez.',partner_assignment_blocked:'Affectation bloquée : confirmez la réservation, avant le départ et avant toute préparation du contrat.',partner_period_invalid:'La mise à disposition et l’assurance doivent couvrir toute la location.',partner_franchise_mismatch:'La franchise du partenaire doit correspondre au montant convenu dans la réservation.',partner_is_fleet_vehicle:'Cette immatriculation appartient déjà au parc : utilisez un véhicule extérieur distinct.',partner_request_changed:'Cette affectation existe déjà avec d’autres données, ou a été clôturée. Créez un nouveau dossier.',original_vehicle_unavailable:'La voiture initiale est maintenant réservée ou immobilisée. Le partenaire reste affecté.',partner_assignment_not_found:'Aucune affectation de planning trouvée.'}
function rpcError(error:{code?:string;message:string}):never{
 if(error.code==='PGRST202'||error.code==='42703'||error.code==='42P01')throw new BackendError('Appliquez la migration des affectations partenaires avant cette opération.',503)
 if(error.code==='23P01'||error.code==='23505')throw new BackendError('Ce véhicule partenaire ou cette réservation est déjà affecté sur cette période.',409)
 throw new BackendError(messages[error.message]||'Affectation non confirmée. Actualisez le dossier et réessayez la même action.',error.code==='42501'?403:409)
}
async function lockRecord(record:Operation){
 if(record.assignmentLocked)return record
 const mutation=randomUUID(),now=new Date().toISOString()
 try{await queryTransaction([
 {sql:"UPDATE agency_operations SET immutable=1,revision=revision+1,last_mutation=$1,updated_at=$2 WHERE id=$3 AND kind='partner' AND revision=$4 AND immutable=0",parameters:[mutation,now,record.id,record.revision]},
 {sql:'INSERT INTO agency_mutation_guards(id,accepted) VALUES($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,record.id,mutation]},
 {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}
 ])}catch{throw new BackendError('Le dossier partenaire a changé. Rechargez-le avant de l’affecter.',409)}
 return operationById(record.id)
}
export async function assignPartnerVehicle(actor:OperationsActor,id:string,revision:unknown,catalog:OperationsCatalog){
 if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403)
 const record=await operationById(id)
 if(record.kind!=='partner'||record.data.status!=='Confirmé'||!record.data.reservationId)throw new BackendError('Enregistrez un dossier partenaire confirmé et lié à une réservation.',400)
 if(record.revision!==revision)throw new BackendError('Le dossier partenaire a changé. Rechargez-le.',409)
 const booking=catalog.reservations.find(x=>x.id===record.data.reservationId)
 if(!booking?.updated_at)throw new BackendError('Réservation indisponible. Actualisez le dossier.',409)
 // Legacy local contracts must also remain immutable, even before their DB freeze was synchronized.
 if(!record.assignmentLocked&&await hasPreparedContract(booking.id))throw new BackendError('Un contrat est déjà préparé. Le remplacement nécessite un avenant.',409)
 const locked=await lockRecord(record),d=locked.data
 const result=await createAdminClient().rpc('assign_partner_vehicle',{p_actor:actor.id,p_operation:id,p_reservation:booking.id,p_expected_updated_at:booking.updated_at,p_vehicle:{vehicleName:d.vehicleName,registration:d.registration,insuranceExcess:d.insuranceExcess,insuranceExpiry:d.insuranceExpiry,startsAt:casablancaTimeToIso(String(d.startAt)),endsAt:casablancaTimeToIso(String(d.endAt))} as Json})
 if(result.error){
  // Only an explicit transactional rejection permits unfreezing. A lost response may have committed.
  if((!record.assignmentLocked||['reservation_changed','partner_assignment_blocked','partner_period_invalid','partner_franchise_mismatch','partner_is_fleet_vehicle'].includes(result.error.message))&&result.error.code&&['P0001','P0002','42501','22023','23P01','23505','PGRST202','42703','42P01'].includes(result.error.code))await queryTransaction([{sql:'UPDATE agency_operations SET immutable=0,revision=revision+1 WHERE id=$1 AND revision=$2 AND immutable=1',parameters:[id,locked.revision]}])
  rpcError(result.error)
 }
 return{message:'Véhicule affecté au dossier BTM DRIVE. La voiture initiale est libérée dans le planning.',record:await operationById(id)}
}
export async function releasePartnerVehicle(actor:OperationsActor,id:string,revision:unknown){
 if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403)
 const record=await operationById(id)
 if(record.kind!=='partner'||record.revision!==revision)throw new BackendError('Le dossier a changé. Rechargez-le.',409)
 const result=await createAdminClient().rpc('release_partner_vehicle',{p_actor:actor.id,p_operation:id})
 if(result.error)rpcError(result.error)
 // The historical assignment cannot be reused. A new replacement uses a new dossier.
 const data={...record.data,status:'Annulé'}
 const mutation=randomUUID()
 try{await queryTransaction([
 {sql:'UPDATE agency_operations SET data=$1,slot=NULL,revision=revision+1,immutable=1,updated_at=$2,last_mutation=$3 WHERE id=$4 AND revision=$5',parameters:[JSON.stringify({data}),new Date().toISOString(),mutation,id,record.revision]},
 {sql:'INSERT INTO agency_mutation_guards(id,accepted) VALUES($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,id,mutation]},
 {sql:'UPDATE agency_partner_slots SET active=0 WHERE id=$1',parameters:[id]},
 {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}
 ])}catch{throw new BackendError('Le planning est revenu au véhicule initial, mais le dossier a changé. Rechargez puis réessayez le retour pour terminer la synchronisation.',409)}
 return{message:'Retour au véhicule initial confirmé. Le planning réserve à nouveau cette voiture.',record:await operationById(id)}
}
