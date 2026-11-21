import type { ContractDetails } from './contract-details'
export const contractConsent = 'J’ai lu le contrat et ses conditions. Je confirme être le locataire nommé et j’accepte de signer ce document électroniquement avec ma signature dessinée.'
export type Contract = {
  minimumLicenseYears?:number
  templateVersion?:2; details?:ContractDetails; id:string; reservationId:string; reference:string; createdAt:string; expiresAt:string; bookingHash:string
  agency:{name:string;address:string;phone:string;email:string}
  customer:{name:string;phone:string;email:string}
  vehicle:{name:string;registration:string;deposit:number;includedKm?:number;extraKm?:number}
  pickupAt:string;returnAt:string;pickupLocation:string;returnLocation:string;dailyRate:number;total:number
  displayAmounts?:{dailyRate:string;total:string;includedKm?:string;extraKm?:string}
  terms:string; agencySignature:{name:string;role:string;image:string;revision:number}
  clientSignature:null|{name:string;image:string;signedAt:string;consent:string;documentHash:string}
  paperSignature?:{signedAt:string;recordedAt:string;recordedBy:string;recordedByName:string;documentHash:string;attachmentHash:string}
}
export const contractSigned=(contract:Contract)=>Boolean(contract.clientSignature||contract.paperSignature)
export const contractSignedAt=(contract:Contract)=>contract.clientSignature?.signedAt??contract.paperSignature?.signedAt??''
