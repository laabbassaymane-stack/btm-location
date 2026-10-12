export const paymentMethods = { cash:'Espèces', transfer:'Virement bancaire', terminal:'Terminal à l’agence', bank_transfer:'Virement bancaire', card_terminal:'Terminal à l’agence', online:'En ligne' } as const
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function parseManualPayment(value:unknown) {
  const input = value as Record<string,unknown> | null
  if (!input || !uuid.test(String(input.reservationId)) || !uuid.test(String(input.requestKey))) throw new Error('Dossier ou identifiant de paiement invalide.')
  const amount = input.amountDh
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 9999999999.99 || Math.abs(amount*100-Math.round(amount*100)) > 0.0001) throw new Error('Saisissez un montant positif avec au maximum deux décimales.')
  if (!['cash','transfer','terminal'].includes(String(input.method))) throw new Error('Mode de paiement manuel invalide.')
  const reference = typeof input.reference === 'string' ? input.reference.trim() : ''
  const notes = typeof input.notes === 'string' ? input.notes.trim() : ''
  if (reference.length > 120 || notes.length > 1000 || /[\u0000-\u001f]/.test(reference)) throw new Error('Référence ou note invalide.')
  if(reference.toUpperCase().startsWith('DEMO-'))throw new Error('Cette référence est réservée aux anciens paiements de démonstration.')
  if (input.method !== 'cash' && reference.length < 3) throw new Error('Une référence bancaire ou de terminal est obligatoire.')
  return { reservationId:String(input.reservationId), requestKey:String(input.requestKey), amountDh:amount, method:String(input.method), reference, notes }
}
export type PaymentAudit = { id:number; action:string; at:string; atLabel:string; actor:string; before:unknown; after:unknown }
