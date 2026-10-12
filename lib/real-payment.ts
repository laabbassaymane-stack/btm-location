// Legacy demo records stay readable, but never represent funds received.
export function isRealPayment(payment:{provider?:string|null;metadata?:unknown;external_reference?:string|null;isDemo?:boolean;simulated?:boolean}) {
 const metadata=payment.metadata&&typeof payment.metadata==='object'?payment.metadata as Record<string,unknown>:{}
 return payment.provider?.trim().toLowerCase()!=='demo'&&!payment.external_reference?.trim().toUpperCase().startsWith('DEMO-')&&payment.isDemo!==true&&payment.simulated!==true&&!['true','1','yes'].includes(String(metadata.simulated??false).trim().toLowerCase())
}
