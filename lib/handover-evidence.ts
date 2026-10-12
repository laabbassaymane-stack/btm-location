import 'server-only'
import {createAdminClient} from './supabase/admin'
import {BackendError} from './admin-backend'
import type {Contract} from './contract-types'
import type {ContractDetails} from './contract-details'
import {missingContractDetails} from './contract-details'
import {signatureDigest} from './agency-signature'
import {partnerPublicVehicle} from './partner-vehicle'
import type {Json} from '@/types/database.types'

export type HandoverBinding={customerId:string;vehicleId:string;partnerOperationId:string|null;customerName:string;vehicleName:string;registration:string;pickupEpoch:number;returnEpoch:number;totalDh:number;franchiseDh:number}
export function handoverBinding(booking:{customer_id:string;vehicle_id:string;partner_operation_id?:string|null;pickup_at:string;return_at:string;total_amount:number;franchise_assurance_amount:number;customerName:string;vehicleName:string;registration:string}):HandoverBinding {
 return {customerId:booking.customer_id,vehicleId:booking.vehicle_id,partnerOperationId:booking.partner_operation_id??null,customerName:booking.customerName,vehicleName:booking.vehicleName,registration:booking.registration,pickupEpoch:Date.parse(booking.pickup_at)/1000,returnEpoch:Date.parse(booking.return_at)/1000,totalDh:booking.total_amount,franchiseDh:booking.franchise_assurance_amount}
}
function isoDate(value:string|undefined){const m=value?.match(/^(\d{2})[/.](\d{2})[/.](\d{4})$/);return m?`${m[3]}-${m[2]}-${m[1]}`:value??null}
export function secondDriverRequired(details:ContractDetails,options:unknown=[]){return Boolean(details.secondName||details.secondLicense||details.secondLicenseDate||details.secondLicenseExpiry||Array.isArray(options)&&options.some(option=>option&&typeof option==='object'&&option.id==='driver'))}
export async function writeHandoverEvidence(reservation:string,kind:'contract'|'departure_inspection',document:string,hash:string,binding:HandoverBinding,licences:Record<string,unknown>={}) {
 const result=await createAdminClient().rpc('record_handover_evidence',{p_reservation:reservation,p_kind:kind,p_document:document,p_hash:hash,p_binding:binding,p_licences:licences as Json})
 if(result.error?.message==='handover_document_changed')throw new BackendError('La preuve signée ne correspond plus à la réservation. Un nouveau consentement est requis.',409)
 if(result.error||result.data!==true)throw new BackendError('Document enregistré, mais preuve de remise non synchronisée. Rechargez le document puis réessayez. La migration d’intégrité doit être appliquée.',503)
}
export async function syncSignedContractEvidence(contract:Contract,booking:{status:string;customer_id:string;vehicle_id:string;partner_operation_id?:string|null;actual_vehicle?:unknown;pickup_at:string;return_at:string;total_amount:number;franchise_assurance_amount:number;selected_options?:unknown;customer:{full_name:string};vehicle:{brand:string;model:string;registration_number:string}}){
 // Completed/in-progress archives are never rewritten or retroactively gated.
 if(booking.status!=='confirmed')return
 const signed=contract.clientSignature
 if(!signed||signed.documentHash!==signatureDigest(JSON.stringify({...contract,clientSignature:null})))throw new BackendError('L’empreinte du contrat signé ne correspond plus à son contenu.',409)
 const second=secondDriverRequired(contract.details??{},booking.selected_options),missing=missingContractDetails(contract.details,new Date(),booking.return_at,booking.pickup_at,second)
 if(missing.length)throw new BackendError('Permis incompatibles avec la remise : '+missing.join(', ')+'.',409)
 const vehicle=partnerPublicVehicle(booking.actual_vehicle)??{vehicleName:`${booking.vehicle.brand} ${booking.vehicle.model}`.trim(),registration:booking.vehicle.registration_number}
 if(Date.parse(contract.pickupAt)!==Date.parse(booking.pickup_at)||Date.parse(contract.returnAt)!==Date.parse(booking.return_at)||contract.total!==booking.total_amount||contract.vehicle.deposit!==booking.franchise_assurance_amount||contract.vehicle.registration!==vehicle.registration||contract.vehicle.name!==vehicle.vehicleName||contract.customer.name!==booking.customer.full_name)throw new BackendError('Le contrat signé ne correspond plus à la réservation.',409)
 await writeHandoverEvidence(contract.reservationId,'contract',contract.id,signed.documentHash,handoverBinding({...booking,customerName:booking.customer.full_name,...vehicle}),{driverIssued:isoDate(contract.details?.driverLicenseDate),driverExpiry:isoDate(contract.details?.driverLicenseExpiry),hasSecond:second,secondIssued:isoDate(contract.details?.secondLicenseDate),secondExpiry:isoDate(contract.details?.secondLicenseExpiry)})
}
