import type { GuaranteeEntryRow, GuaranteeDeductionRow } from '@/types/database.types'
export type GuaranteeAction='collect'|'return'|'verify'|'refuse'|'request_deduction'|'approve_deduction'|'reject_deduction'
export type GuaranteeInput={reservationId:string;requestKey:string;action:GuaranteeAction;targetId?:string;amountDh?:number;method?:string;reference:string;reason:string;evidence:string;confirmed:true}
export type GuaranteeData={requiredDh:number;receivedDh:number;heldDh:number;pendingDh:number;returnedDh:number;deductedDh:number;reservedDh:number;status:string;bookingStatus:string;entries:(GuaranteeEntryRow&{dateLabel:string;actor:string})[];deductions:(GuaranteeDeductionRow&{dateLabel:string;actor:string;decisionActor:string})[];audit:{id:number;action:string;atLabel:string;actor:string;reason:string}[]}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function parseGuaranteeInput(raw:unknown):GuaranteeInput {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Demande invalide.')
  const value=raw as Record<string,unknown>
  if(value.confirmed!==true)throw new Error('Confirmez explicitement la réception, la restitution ou la décision.')
  if(!uuid.test(String(value.reservationId))||!uuid.test(String(value.requestKey)))throw new Error('Identifiant invalide.')
  if(!['collect','return','verify','refuse','request_deduction','approve_deduction','reject_deduction'].includes(String(value.action)))throw new Error('Action non autorisée.')
  const reason=typeof value.reason==='string'?value.reason.trim():''
  const reference=typeof value.reference==='string'?value.reference.trim():''
  const evidence=typeof value.evidence==='string'?value.evidence.trim():''
  if(reason.length<5||reason.length>1000||reference.length>120||evidence.length>2000)throw new Error('Indiquez un motif (5 à 1 000 caractères).')
  const result:GuaranteeInput={reservationId:String(value.reservationId),requestKey:String(value.requestKey),action:value.action as GuaranteeAction,reason,reference,evidence,confirmed:true}
  if(['verify','refuse','approve_deduction','reject_deduction'].includes(result.action)){
    if(!uuid.test(String(value.targetId)))throw new Error('Opération cible invalide.')
    result.targetId=String(value.targetId)
  }else{
    if(typeof value.amountDh!=='number'||!Number.isFinite(value.amountDh)||value.amountDh<=0||value.amountDh>9999999999.99||Math.abs(value.amountDh*100-Math.round(value.amountDh*100))>0.0001)throw new Error('Montant positif à deux décimales requis.')
    result.amountDh=value.amountDh
    if(result.action==='request_deduction'){
      if(evidence.length<5)throw new Error('Référence du constat, devis ou preuves obligatoire.')
    }else{
      if(!['cash','transfer','terminal'].includes(String(value.method))||(result.action==='return'&&value.method==='terminal'))throw new Error('Mode invalide.')
      if(value.method!=='cash'&&reference.length<3)throw new Error('Référence bancaire ou terminal obligatoire.')
      result.method=String(value.method)
    }
  }
  return result
}
export function guaranteeTotals(required:number,entries:Pick<GuaranteeEntryRow,'kind'|'amount'|'status'>[],deductions:Pick<GuaranteeDeductionRow,'amount'|'status'>[]) {
  const sum=(kind:string,status='completed')=>entries.filter(e=>e.kind===kind&&e.status===status).reduce((n,e)=>n+e.amount,0)
  const receivedDh=sum('collection'),returnedDh=sum('return'),deductedDh=sum('deduction'),heldDh=Math.round((receivedDh-returnedDh-deductedDh)*100)/100,pendingDh=sum('collection','pending'),reservedDh=deductions.filter(d=>d.status==='pending').reduce((n,d)=>n+d.amount,0)
  const status=required<=0?'Montant à configurer':heldDh>=required?'Reçue':receivedDh>0&&heldDh===0?(deductedDh?'Clôturée avec retenue':'Restituée'):returnedDh||deductedDh?'Restitution / retenue en cours':receivedDh>0?'Partiellement reçue':pendingDh>0?'Virement à vérifier':'Non reçue'
  return {requiredDh:required,receivedDh,returnedDh,deductedDh,heldDh,pendingDh,reservedDh,status}
}
