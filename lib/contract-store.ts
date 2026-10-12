import 'server-only'
import { randomUUID } from 'node:crypto'
import { createAdminClient } from './supabase/admin'
import { query, contentRecord } from './cms-store'
import { signatureRecord } from './signature-store'
import { BackendError } from './admin-backend'
import { signatureDigest, validateSignature } from './agency-signature'
import { validateContractDetails, missingContractDetails, clientContractDetails, type ContractDetails } from './contract-details'
import {partnerPublicVehicle} from './partner-vehicle'
import { contractConsent, type Contract } from './contract-types'
import {secondDriverRequired,syncSignedContractEvidence} from './handover-evidence'

async function schema(){await query('CREATE TABLE IF NOT EXISTS rental_contracts (id TEXT PRIMARY KEY, reservation_id TEXT NOT NULL, data TEXT NOT NULL, signed_at TEXT)');await query('CREATE UNIQUE INDEX IF NOT EXISTS rental_contracts_one_signed ON rental_contracts(reservation_id) WHERE signed_at IS NOT NULL')}
export async function hasPreparedContract(reservation:string){await schema();return (await query('SELECT id FROM rental_contracts WHERE reservation_id=$1 LIMIT 1',[reservation])).length>0}
export async function freezeContractBooking(reservation:string,token:string){
  const result=await createAdminClient().rpc('freeze_reservation_contract',{p_id:reservation,p_token:token})
  if(result.error)throw new BackendError('La protection des contrats doit être activée par la nouvelle migration.',503)
}
async function bookingFor(reservation:string,token:string){
  await preparationSchema()
  if(!/^[0-9a-f-]{36}$/i.test(reservation)||token.length<16||token.length>200)throw new BackendError('Contrat introuvable.',404)
  const {data,error}=await createAdminClient().from('reservations').select('id,booking_reference,status,customer_id,vehicle_id,partner_operation_id,selected_options,actual_vehicle,franchise_assurance_amount,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,updated_at,customer:customers!reservations_customer_id_fkey(full_name,phone,email),vehicle:vehicles!reservations_vehicle_id_fkey(brand,model,registration_number,security_deposit,included_km,extra_km_rate)').eq('id',reservation).eq('public_token',token).maybeSingle()
  if(error||!data)throw new BackendError('Contrat introuvable.',404)
  const contractPreparation=await preparedContractDetails(reservation),assigned=partnerPublicVehicle(data.actual_vehicle)
  return {...data,contractPreparation,contractDetails:{...contractPreparation,...(assigned??{})}}
}
export async function getContract(reservation:string,token:string,create=false){
  let booking=await bookingFor(reservation,token)
  await schema()
  const rows=await query('SELECT data FROM rental_contracts WHERE reservation_id=$1 ORDER BY id',[reservation])
  const existing=rows.map(row=>JSON.parse(String(row.data)) as Contract)
  // Do not lock a booking merely because someone opened an unavailable
  // contract feature. New snapshots require valid agency settings first.
  if(create&&!existing.length&&['confirmed','in_progress','active','completed'].includes(booking.status)){
    const setting=await signatureRecord()
    if(!setting?.contractEnabled||!setting.image||!setting.contractTerms)throw new BackendError('L’agence doit activer la signature des contrats et valider ses conditions.',409)
  }
  if(existing.length||create){
    // Freeze under the same Postgres row lock as amendments before using a
    // contract snapshot; legacy local archives are also synchronized on access.
    if(existing.length||['confirmed','in_progress','active','completed'].includes(booking.status)){
      await freezeContractBooking(reservation,token)
      booking=await bookingFor(reservation,token)
    }
  }
  const signed=existing.find(item=>item.clientSignature)
  if(signed){await syncSignedContractEvidence(signed,booking);return signed}
  if(!['confirmed','active','in_progress','completed'].includes(booking.status))throw new BackendError('Le contrat sera disponible après confirmation de la réservation par l’agence.',409)
  const hash=signatureDigest(JSON.stringify({presentationVersion:4,booking}))
  const draft=existing.find(item=>item.bookingHash===hash&&new Date(item.expiresAt).getTime()>Date.now())
  if(draft)return draft
  if(!create)throw new BackendError('Ouvrez le contrat pour préparer votre signature.',409)
  const setting=await signatureRecord()
  if(!setting?.contractEnabled||!setting.image||!setting.contractTerms)throw new BackendError('L’agence doit activer la signature des contrats et valider ses conditions.',409)
  const {content}=await contentRecord()
  const c=booking.customer,v=booking.vehicle
  if(!c||!v)throw new BackendError('Dossier de location incomplet.',409)
  const contract:Contract={templateVersion:2,details:clientContractDetails(booking.contractDetails),id:randomUUID(),reservationId:reservation,reference:booking.booking_reference,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+7*86400000).toISOString(),bookingHash:hash,agency:{name:content.agency.name,address:content.agency.address,phone:content.agency.phoneDisplay,email:content.agency.email},customer:{name:c.full_name,phone:c.phone,email:c.email??''},vehicle:{name:booking.contractDetails.vehicleName||`${v.brand} ${v.model}`,registration:booking.contractDetails.registration||v.registration_number,deposit:booking.franchise_assurance_amount,includedKm:v.included_km,extraKm:v.extra_km_rate},pickupAt:booking.pickup_at,returnAt:booking.return_at,pickupLocation:booking.pickup_location,returnLocation:booking.return_location,dailyRate:booking.daily_rate_locked,total:booking.total_amount,terms:setting.contractTerms.replace(/caution/gi,'franchise assurance'),agencySignature:{name:setting.name,role:setting.role,image:setting.image,revision:setting.revision},clientSignature:null}
  await query('INSERT INTO rental_contracts (id,reservation_id,data) VALUES ($1,$2,$3)',[contract.id,reservation,JSON.stringify(contract)])
  return contract
}
export async function signContract(reservation:string,token:string,body:Record<string,unknown>){
  const current=await getContract(reservation,token)
  if(current.clientSignature)throw new BackendError('Ce contrat est déjà signé. Téléchargez votre exemplaire.',409)
  if(!(await signatureRecord())?.contractEnabled)throw new BackendError('L’agence a suspendu la signature des contrats. Contactez-la.',409)
  if(body.id!==current.id||body.hash!==signatureDigest(JSON.stringify(current))||body.consent!==true)throw new BackendError('Le contrat a changé ou le consentement est manquant. Rechargez-le.',409)
  // Re-check the live dossier immediately before accepting a signature.
  const booking=await bookingFor(reservation,token)
  {const missing=missingContractDetails(current.details,new Date(),current.returnAt,current.pickupAt,secondDriverRequired(current.details??{},booking.selected_options));if(missing.length)throw new BackendError('Complétez le contrat avant signature : '+missing.join(', ')+'.',400)}
  if(!['confirmed','active','in_progress','completed'].includes(booking.status)||signatureDigest(JSON.stringify({presentationVersion:4,booking}))!==current.bookingHash)throw new BackendError('La réservation a changé. Rechargez le contrat.',409)
  const input=await validateSignature({name:body.name,role:'Locataire',reason:'Signature du contrat',image:body.image,revision:0,enabled:true,authorized:true,contractEnabled:false,contractTerms:''})
  if(input.name.normalize('NFKC').toLocaleLowerCase()!==current.customer.name.trim().normalize('NFKC').toLocaleLowerCase())throw new BackendError('Utilisez le nom complet indiqué sur la réservation.',400)
  const signed:Contract={...current,clientSignature:{name:input.name,image:input.image,signedAt:new Date().toISOString(),consent:contractConsent,documentHash:signatureDigest(JSON.stringify(current))}}
  const rows=await query("UPDATE rental_contracts SET data=$1,signed_at=$2 WHERE id=$3 AND signed_at IS NULL AND NOT EXISTS (SELECT 1 FROM rental_contracts WHERE reservation_id=$4 AND signed_at IS NOT NULL) AND COALESCE((SELECT data FROM rental_contract_preparation WHERE reservation_id=$5),'{}')=$6 RETURNING id",[JSON.stringify(signed),signed.clientSignature!.signedAt,current.id,reservation,reservation,JSON.stringify(booking.contractPreparation)])
  if(!rows.length)throw new BackendError('Un exemplaire a déjà été signé. Rechargez la page.',409)
  await syncSignedContractEvidence(signed,booking)
  return signed
}
export async function contractArchive(){await schema();return(await query('SELECT data FROM rental_contracts WHERE signed_at IS NOT NULL ORDER BY signed_at DESC')).map(row=>{const c=JSON.parse(String(row.data)) as Contract;return{id:c.id,reservationId:c.reservationId,reference:c.reference,client:c.customer.name,signedAt:c.clientSignature!.signedAt,hash:c.clientSignature!.documentHash}})}
export async function archivedContract(id:string){await schema();const rows=await query('SELECT data FROM rental_contracts WHERE id=$1 AND signed_at IS NOT NULL',[id]);if(!rows.length)throw new BackendError('Contrat introuvable.',404);return JSON.parse(String(rows[0].data)) as Contract}

async function preparationSchema(){await schema();await query('CREATE TABLE IF NOT EXISTS rental_contract_preparation (reservation_id TEXT PRIMARY KEY, data TEXT NOT NULL)')}
export async function preparedContractDetails(reservation:string):Promise<ContractDetails>{await preparationSchema();const rows=await query('SELECT data FROM rental_contract_preparation WHERE reservation_id=$1',[reservation]);return rows.length?JSON.parse(String(rows[0].data)):{} }
export async function contractPreparationState(reservation:string){
 await preparationSchema()
 const saved=await preparedContractDetails(reservation)
 const rows=await query('SELECT data FROM rental_contracts WHERE reservation_id=$1 AND signed_at IS NOT NULL LIMIT 1',[reservation])
 const signed=rows.length?JSON.parse(String(rows[0].data)) as Contract:null
 return {details:signed?{...saved,...signed.details}:saved,signedContract:signed?{id:signed.id,signedAt:signed.clientSignature!.signedAt}:null}
}
export async function saveContractDetails(reservation:string,value:unknown){
 if(!/^[0-9a-f-]{36}$/i.test(reservation))throw new BackendError('Réservation invalide.',400)
 let details:ContractDetails;try{details=validateContractDetails(value)}catch(error){throw new BackendError(error instanceof Error?error.message:'Données invalides.',400)}
 await preparationSchema()
 const rows=await query('INSERT INTO rental_contract_preparation (reservation_id,data) SELECT $1,$2 WHERE NOT EXISTS (SELECT 1 FROM rental_contracts WHERE reservation_id=$3 AND signed_at IS NOT NULL) ON CONFLICT (reservation_id) DO UPDATE SET data=excluded.data WHERE NOT EXISTS (SELECT 1 FROM rental_contracts WHERE reservation_id=$4 AND signed_at IS NOT NULL) RETURNING reservation_id',[reservation,JSON.stringify(details),reservation,reservation])
 if(!rows.length)throw new BackendError('Le contrat est déjà signé et ne peut plus être modifié.',409)
 return details
}
