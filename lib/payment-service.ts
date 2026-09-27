// Remplacer cette implémentation par une session créée côté serveur chez le prestataire.
// Le retour navigateur ne doit jamais confirmer seul un paiement ou une réservation.
export type DemoOutcome = 'success' | 'refused' | 'cancelled' | 'pending'
export type PaymentResult = { status: DemoOutcome; simulated: true; paidAmount: number }

export async function startDemoPayment(outcome: DemoOutcome, amount: number): Promise<PaymentResult> {
  await new Promise(resolve => setTimeout(resolve, 950))
  return { status: outcome, simulated: true, paidAmount: outcome === 'success' ? amount : 0 }
}
