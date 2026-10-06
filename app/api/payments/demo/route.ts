export async function POST() {
  return Response.json(
    { message: "Le paiement de démonstration est désactivé. Choisissez le règlement auprès de l’agence." },
    { status: 410, headers: { "Cache-Control": "no-store" } },
  )
}
