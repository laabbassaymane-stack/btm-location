import 'server-only'
import {queryTransaction,query} from './cms-store'
import {getContract,preparedContractDetails} from './contract-store'
import {signatureDigest} from './agency-signature'
import {missingContractDetails} from './contract-details'
import {contractSigned,type Contract} from './contract-types'
import {paperFilePdf,paperFileHash} from './paper-contract-file'
import {BackendError} from './admin-backend'

type Actor={id:string;name:string;role:string}
export async function registerPaperContract(actor:Actor,reservation:string,token:string,input:{id:string;hash:string;confirmed:boolean},file:File){
 if(!['owner','receptionist'].includes(actor.role))throw new BackendError('Accès réservé au personnel actif.',403)
 if(input.confirmed!==true)throw new BackendError('Confirmez la signature physique du client et la copie complète.',400)
 const current=await getContract(reservation,token)
 if(contractSigned(current))throw new BackendError('Ce contrat est déjà signé.',409)
 if(input.id!==current.id||input.hash!==signatureDigest(JSON.stringify(current)))throw new BackendError('Le contrat a changé. Rechargez le projet avant enregistrement.',409)
 const missing=missingContractDetails(current.details,new Date(),current.returnAt,current.pickupAt)
 if(missing.length)throw new BackendError('Complétez le contrat avant signature : '+missing.join(', ')+'.',409)
 let bytes:Uint8Array;try{bytes=await paperFilePdf(file)}catch(e){throw new BackendError(e instanceof Error?e.message:'Copie invalide.',400)}
 // Recheck after parsing the file; an owner may have edited the draft meanwhile.
 const prepared=await preparedContractDetails(reservation),checked=await getContract(reservation,token)
 if(contractSigned(checked)||checked.id!==current.id||signatureDigest(JSON.stringify(checked))!==input.hash)throw new BackendError('Le contrat a changé. Rechargez-le.',409)
 const now=new Date().toISOString(),signed:Contract={...current,paperSignature:{signedAt:now,recordedAt:now,recordedBy:actor.id,recordedByName:actor.name,documentHash:input.hash,attachmentHash:paperFileHash(bytes)}}
 await query('CREATE TABLE IF NOT EXISTS rental_contract_paper_files (contract_id TEXT PRIMARY KEY, content TEXT NOT NULL)')
 const payload=JSON.stringify(signed)
 const results=await queryTransaction([
  {sql:"UPDATE rental_contracts SET data=$1,signed_at=$2 WHERE id=$3 AND data=$4 AND signed_at IS NULL AND NOT EXISTS (SELECT 1 FROM rental_contracts WHERE reservation_id=$5 AND signed_at IS NOT NULL) AND COALESCE((SELECT data FROM rental_contract_preparation WHERE reservation_id=$6),'{}')=$7 RETURNING id",parameters:[payload,now,current.id,JSON.stringify(current),reservation,reservation,JSON.stringify(prepared)]},
  {sql:'INSERT INTO rental_contract_paper_files (contract_id,content) SELECT $1,$2 WHERE EXISTS (SELECT 1 FROM rental_contracts WHERE id=$3 AND data=$4)',parameters:[current.id,Buffer.from(bytes).toString('base64'),current.id,payload]},
 ])
 if(!results[0].length)throw new BackendError('Le contrat a changé ou a déjà été signé. Rechargez-le.',409)
 return signed
}
