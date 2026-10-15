const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const amount=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=9999999999.99&&Math.abs(value*100-Math.round(value*100))<0.0001
const note=(value:unknown,min:number,max:number,label:string)=>{
  if(typeof value!=='string'||value.trim().length<min||value.length>max)throw new Error(`${label} doit contenir entre ${min} et ${max} caractères.`)
  return value.trim()
}
export type PaymentAdjustment={id:string;reservationId:string;reservationReference:string;paymentId:string;kind:'refund'|'correction';amountDh:number;reason:string;evidence:string;refundMethod:string;reference:string;status:'pending'|'authorized'|'approved'|'rejected';requestedBy:string;createdAt:string;dateLabel:string;decidedBy:string;decidedAt:string|null;decisionLabel:string|null;decisionReason:string;resultingPaymentId:string|null;workflowVersion?:number;executedBy?:string;executionLabel?:string|null;executionReason?:string}
export type AdjustmentRequest={action:'request';requestKey:string;paymentId:string;kind:'refund'|'correction';amountDh:number;reason:string;evidence:string;refundMethod:string;reference:string}
export type AdjustmentDecision={action:'approve'|'reject';id:string;reason:string;confirmed:boolean}
export type AdjustmentExecution={action:'execute';id:string;reason:string;confirmed:true;refundMethod:string;reference:string}
export function parsePaymentAdjustment(value:unknown):AdjustmentRequest|AdjustmentDecision|AdjustmentExecution {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Demande invalide.')
  const input=value as Record<string,unknown>,action=String(input.action)
  if(action==='request'){
    if(!uuid.test(String(input.requestKey))||!uuid.test(String(input.paymentId)))throw new Error('Paiement ou tentative invalide.')
    if(!['refund','correction'].includes(String(input.kind))||!amount(input.amountDh))throw new Error('Type ou montant invalide.')
    const reason=note(input.reason,5,1000,'Le motif'),evidence=note(input.evidence,3,1000,'La preuve ou référence')
    const refundMethod=String(input.refundMethod??''),reference=typeof input.reference==='string'?input.reference.trim():''
    if(reference.length>120||/[\u0000-\u001f]/.test(reference))throw new Error('Référence invalide.')
    if(input.kind==='refund'&&(refundMethod||reference))throw new Error('Demandez d’abord l’autorisation du propriétaire. Le mode et la référence se renseignent après exécution.')
    if(input.kind==='correction'&&(refundMethod||reference))throw new Error('Une correction comptable ne doit pas déclarer un remboursement au client.')
    return {action:'request',requestKey:String(input.requestKey),paymentId:String(input.paymentId),kind:input.kind as 'refund'|'correction',amountDh:input.amountDh as number,reason,evidence,refundMethod,reference}
  }
  if(action==='execute'){
    if(!uuid.test(String(input.id))||input.confirmed!==true)throw new Error('Confirmez la restitution réellement effectuée après autorisation.')
    const reason=note(input.reason,5,1000,'La preuve d’exécution'),refundMethod=String(input.refundMethod??''),reference=typeof input.reference==='string'?input.reference.trim():''
    if(!['cash','transfer','terminal'].includes(refundMethod)||reference.length>120||/[\u0000-\u001f]/.test(reference)||(refundMethod!=='cash'&&reference.length<3))throw new Error('Mode ou référence du remboursement invalide.')
    return {action:'execute',id:String(input.id),reason,confirmed:true,refundMethod,reference}
  }
  if(!['approve','reject'].includes(action)||!uuid.test(String(input.id)))throw new Error('Décision invalide.')
  const reason=note(input.reason,5,1000,'Le motif de décision')
  if(action==='approve'&&input.confirmed!==true)throw new Error('Confirmez la vérification avant approbation.')
  return {action:action as 'approve'|'reject',id:String(input.id),reason,confirmed:input.confirmed===true}
}
