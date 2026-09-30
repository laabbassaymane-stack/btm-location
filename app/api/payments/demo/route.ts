import { createAdminClient } from "@/lib/supabase/admin"

const outcomes = ["success", "refused", "cancelled", "pending"] as const

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return Response.json({ message: "Origine non autorisée." }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  const reservationId = typeof body?.reservationId === "string" ? body.reservationId : ""
  const publicToken = typeof body?.publicToken === "string" ? body.publicToken : ""
  const configuredOutcome = process.env.DEMO_PAYMENT_OUTCOME ?? "success"
  const outcome = outcomes.includes(
    configuredOutcome as (typeof outcomes)[number]
  )
    ? configuredOutcome
    : "success"
  const idempotencyKey = typeof body?.idempotencyKey === "string" ? body.idempotencyKey : ""
  if (!reservationId || !publicToken || !idempotencyKey) {
    return Response.json({ message: "Paiement de démonstration invalide." }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc("finalize_demo_payment", {
    p_reservation_id: reservationId,
    p_public_token: publicToken,
    p_outcome: outcome,
    p_idempotency_key: idempotencyKey,
  })
  if (error) {
    if (error.code === "P0001") {
      return Response.json({ message: "Cette réservation ne peut plus être payée." }, { status: 409 })
    }
    console.error("Unable to finalize demo payment:", error)
    return Response.json({ message: "Impossible de traiter le paiement." }, { status: 500 })
  }
  const payment = data?.[0]
  if (!payment) {
    return Response.json({ message: "Impossible de traiter le paiement." }, { status: 500 })
  }
  const { data: receipt, error: receiptError } = await supabase
    .from("payments")
    .select("external_reference, received_at")
    .eq("reservation_id", reservationId)
    .eq("direction", "payment")
    .eq("method", "online")
    .eq("status", "completed")
    .order("received_at", { ascending: false })
    .limit(1)
    .single()

  if (receiptError || !receipt) {
    console.error("Unable to load demo payment receipt:", receiptError)
    return Response.json({ message: "Impossible de générer le justificatif." }, { status: 500 })
  }

  return Response.json({
    status: payment.payment_status,
    paidAmount: payment.paid_amount,
    reference: payment.booking_reference,
    transactionReference: receipt.external_reference,
    paidAt: receipt.received_at,
    simulated: true,
  })
}
