import 'server-only'
import {createAdminClient} from './supabase/admin'
import {getContract} from './contract-store'
import {contractSigned} from './contract-types'
import {missingContractDetails} from './contract-details'
import {signatureDigest,validateSignature} from './agency-signature'
import {signatureRecord} from './signature-store'
import {BackendError} from './admin-backend'
import {operationRecords} from './operations-store'
import {paperFilePdf,paperFileHash} from './paper-contract-file'
import {parseExtensionDays,type RentalExtension} from './rental-extension'
import {canonicalJson} from './reservation-amendment'
import {UUID} from './staff-booking'
import type {Json} from '@/types/database.types'

export type ExtensionRecord=RentalExtension&{token:string;paper_content?:string|null}
const messages:Record<string,string>={owner_required:'Le propriétaire doit approuver cette prolongation.',staff_required:'Ce compte n’est plus autorisé.',extension_pending:'Un avenant attend déjà une signature. Annulez-le avant une nouvelle proposition.',extension_expired:'Cette proposition est expirée ou annulée. Contactez l’agence.',extension_blocked:'Prolongation indisponible : dossier clôturé, retour passé ou véhicule partenaire. Contactez le propriétaire.',vehicle_unavailable:'Le véhicule n’est plus disponible pour ces jours supplémentaires.',reservation_changed:'Le véhicule, les dates ou le prix ont changé. Faites préparer un nouvel avenant.',request_key_reused:'Cette tentative est déjà utilisée.',extension_immutable:'Un avenant signé ne peut plus être modifié.',extension_changed:'Le document a changé. Rechargez-le.',signature_required:'Signature et confirmation explicite requises.'}
async function rpc(actor:string|null,action:string,request:Record<string,unknown>,document:unknown={}){
 const result=await createAdminClient().rpc('manage_signed_extension',{p_actor:actor,p_action:action,p_request:request as Json,p_document:document as Json})
 if(result.error)throw new BackendError(result.error.message==='extension_return_started'?'La validation du retour est engagée. Aucune prolongation n’est possible.':messages[result.error.message]??(result.error.code==='PGRST202'?'Activez la migration des prolongations avant de continuer.':'Impossible de traiter la prolongation.'),result.error.code==='42501'?403:result.error.code==='P0002'?404:result.error.code==='P0001'?409:result.error.code==='22023'?400:503)
 return result.data
}
export function publicExtension(e:ExtensionRecord):RentalExtension{
 return {id:e.id,reservation_id:e.reservation_id,status:e.status==='awaiting_signature'&&Date.parse(e.expires_at)<=Date.now()?'expired':e.status,created_at:e.created_at,expires_at:e.expires_at,signed_at:e.signed_at,document:e.document,signature:e.signature?{method:e.signature.method,name:e.signature.name,image:e.signature.image,attachmentHash:e.signature.attachmentHash,signedAt:e.signature.signedAt}:null}
}
export async function extensionList(actor:string,reservation:string){if(!UUID.test(reservation))throw new BackendError('Dossier invalide.',400);return await rpc(actor,'list',{reservationId:reservation}) as unknown as ExtensionRecord[]}
export async function extensionGet(actor:string|null,id:string,token?:string){if(!UUID.test(id)||(!actor&&(!token||!UUID.test(token))))throw new BackendError('Avenant introuvable.',404);return await rpc(actor,'get',{id,...(!actor?{token}: {})}) as unknown as ExtensionRecord}
async function noValidatedReturn(reservation:string){if((await operationRecords('inspection')).some(x=>x.data.reservationId===reservation&&x.data.phase==='Retour'&&x.data.status==='Validé'))throw new BackendError('Un retour est déjà validé. La prolongation est bloquée.',409)}
async function original(reservation:string){
 const {data,error}=await createAdminClient().from('reservations').select('*').eq('id',reservation).single()
 if(error||!data)throw new BackendError('Dossier introuvable.',404)
 const c=await getContract(reservation,data.public_token)
 if(!contractSigned(c))throw new BackendError('Signez d’abord le contrat initial.',409)
 return{booking:data,contract:c}
}
export async function createExtension(actor:string,body:Record<string,unknown>){
 if(typeof body.id!=='string'||!UUID.test(body.id)||typeof body.reservationId!=='string'||!UUID.test(body.reservationId)||(body.preview!==true&&body.reviewed!==true)||typeof body.reason!=='string'||body.reason.trim().length<5||body.reason.length>1000)throw new BackendError('Vérifiez les informations et indiquez un motif avant approbation.',400)
 let days:number;try{days=parseExtensionDays(body.days)}catch(e){throw new BackendError((e as Error).message,400)}
 const {booking:b,contract:c}=await original(body.reservationId)
 await noValidatedReturn(b.id)
 const missing=missingContractDetails(c.details,new Date(),new Date(Date.parse(b.return_at)+days*86400000).toISOString(),c.pickupAt)
 if(missing.length)throw new BackendError('Les documents doivent couvrir la prolongation : '+missing.join(', ')+'.',409)
 const setting=await signatureRecord();if(!setting?.contractEnabled||!setting.image)throw new BackendError('La signature de l’agence doit être activée.',409)
 const baseline={customer:b.customer_id,vehicle:b.vehicle_id,fleet:b.fleet_vehicle_id,partner:b.partner_operation_id,pickup:b.pickup_at,return:b.return_at,rate:b.daily_rate_locked,total:b.total_amount,options:b.selected_options}
 const reviewHash=signatureDigest(canonicalJson({baseline,days,originalContractHash:signatureDigest(JSON.stringify(c))}))
 if(body.preview!==true&&body.reviewHash!==reviewHash)throw new BackendError('Le prix ou les dates ont changé. Recalculez puis approuvez le récapitulatif.',409)
 return await rpc(actor,body.preview===true?'preview':'create',{id:body.id,reservationId:b.id,days,reason:body.reason.trim(),reviewed:body.preview!==true},{baseline,reviewHash,originalContractId:c.id,originalContractHash:signatureDigest(JSON.stringify(c)),reference:c.reference,customerName:c.customer.name,vehicleName:c.vehicle.name,registration:c.vehicle.registration,agencyName:c.agency.name,agencySignature:{name:setting.name,image:setting.image}}) as unknown as ExtensionRecord
}
export async function cancelExtension(actor:string,id:string){if(!UUID.test(id))throw new BackendError('Avenant invalide.',400);return rpc(actor,'cancel',{id})}
export async function acceptExtension(actor:{id:string;name:string}|null,id:string,token:string|undefined,body:Record<string,unknown>,file?:File){
 const e=await extensionGet(actor?.id??null,id,token)
 if(e.status==='signed')return e // archived retry: never writes twice
 if(e.status!=='awaiting_signature'||Date.parse(e.expires_at)<=Date.now())throw new BackendError(messages.extension_expired,409)
 if(body.documentHash!==e.document.documentHash)throw new BackendError(messages.extension_changed,409)
 await noValidatedReturn(e.reservation_id)
 const {contract:c}=await original(e.reservation_id)
 if(c.id!==e.document.originalContractId||signatureDigest(JSON.stringify(c))!==e.document.originalContractHash)throw new BackendError('Le contrat d’origine ne correspond plus. Contactez l’agence.',409)
 const missing=missingContractDetails(c.details,new Date(),e.document.returnAt,c.pickupAt)
 if(missing.length)throw new BackendError('Documents invalides pour la nouvelle période : '+missing.join(', ')+'.',409)
 if(actor){
  if(body.confirmed!==true||!file)throw new BackendError('Joignez la copie complète et confirmez la signature physique du client.',400)
  let bytes:Uint8Array;try{bytes=await paperFilePdf(file)}catch(err){throw new BackendError((err as Error).message,400)}
  return await rpc(actor.id,'sign',{id,documentHash:body.documentHash,confirmed:true},{signature:{method:'paper',name:e.document.customerName,recordedByName:actor.name,attachmentHash:paperFileHash(bytes)},paperContent:Buffer.from(bytes).toString('base64')}) as unknown as ExtensionRecord
 }
 if(body.consent!==true||!(await signatureRecord())?.contractEnabled)throw new BackendError('Consentement explicite requis ; signature de l’agence active obligatoire.',400)
 let input;try{input=await validateSignature({name:body.name,image:body.image,role:'Locataire',reason:'Signature de prolongation',authorized:true,enabled:true,revision:0,contractEnabled:false,contractTerms:''})}catch(err){throw new BackendError((err as Error).message,400)}
 if(input.name.normalize('NFKC').toLocaleLowerCase()!==e.document.customerName.trim().normalize('NFKC').toLocaleLowerCase())throw new BackendError('Utilisez le nom du locataire indiqué sur le document.',400)
 return await rpc(null,'sign',{id,token,documentHash:body.documentHash},{signature:{method:'digital',name:input.name,image:input.image,consent:true}}) as unknown as ExtensionRecord
}
