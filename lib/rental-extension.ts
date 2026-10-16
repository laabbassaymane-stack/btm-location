export const extensionConsent='J’ai lu cet avenant de prolongation. Je confirme être le locataire nommé et j’accepte les nouvelles dates et le montant supplémentaire. Le contrat initial reste inchangé.'
export type ExtensionDocument={originalContractId:string;originalContractHash:string;reference:string;customerName:string;vehicleName:string;registration:string;agencyName:string;agencySignature:{name:string;image:string};oldReturnAt:string;returnAt:string;days:number;dailyRate:number;dailyOptions:number;extraAmount:number;oldTotal:number;total:number;documentHash:string;reviewHash:string}
export type RentalExtension={id:string;reservation_id:string;status:'awaiting_signature'|'signed'|'cancelled'|'expired';created_at:string;expires_at:string;signed_at:string|null;document:ExtensionDocument;signature:null|{method:'paper'|'digital';name?:string;image?:string;attachmentHash?:string;signedAt:string;recordedBy?:string|null};url?:string}
export function extensionWhatsAppUrl(url:string,reference:string){
 const link=new URL(url)
 if(!['https:','http:'].includes(link.protocol)||link.pathname!=='/reservation/prolongation'||!link.searchParams.get('id')||!link.searchParams.get('token'))throw new Error('Lien de prolongation invalide.')
 return `https://wa.me/?text=${encodeURIComponent(`Bonjour, voici l’avenant de prolongation BTM DRIVE (${reference}) à lire et signer :\n${link.href}\nLe contrat initial reste inchangé. Ce lien est personnel ; ne le transférez pas.`)}`
}
export function parseExtensionDays(value:unknown){if(typeof value!=='number'||!Number.isInteger(value)||value<1||value>30)throw new Error('Choisissez entre 1 et 30 jours supplémentaires.');return value}
