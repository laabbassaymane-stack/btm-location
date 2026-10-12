import {signatureDigest} from './agency-signature'
import {canonicalJson} from './reservation-amendment'
import type {HandoverBinding} from './handover-evidence'
export type InspectionConsent={version:1;documentHash:string;signatureHash:string;consentedAt:string;bookingBinding:HandoverBinding}
export function inspectionDocumentHash(data:Record<string,string|boolean>,files:Record<string,unknown>[],bookingBinding?:HandoverBinding) {
 // Workflow flags change when a draft is validated; they are not observations.
 const {status:_status,clientApproved:_approved,...observations}=data
 const attachments=files.map(file=>({id:file.id,name:file.name,mime:file.mime,size:file.size,contentHash:signatureDigest(String(file.content))})).sort((a,b)=>String(a.id).localeCompare(String(b.id)))
 return signatureDigest(canonicalJson({version:1,observations,attachments,...(bookingBinding?{bookingBinding}:{})}))
}
