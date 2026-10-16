import { createAdminClient } from "@/lib/supabase/admin"
import { MIN_RENTAL_MS } from "@/lib/rental"

const MAX_RENTAL_DAYS = 90

export async function GET(request: Request) {
  const url = new URL(request.url)
  const pickupAt = new Date(url.searchParams.get("pickupAt") ?? "")
  const returnAt = new Date(url.searchParams.get("returnAt") ?? "")

  if (
    !Number.isFinite(pickupAt.getTime()) ||
    !Number.isFinite(returnAt.getTime()) ||
    returnAt <= pickupAt ||
    returnAt.getTime() - pickupAt.getTime() < MIN_RENTAL_MS ||
    returnAt.getTime() - pickupAt.getTime() > MAX_RENTAL_DAYS * 86_400_000
  ) {
    return Response.json(
      { message: "Période de location invalide." },
      { status: 400 }
    )
  }

  const supabase = createAdminClient()
  const start = pickupAt.toISOString()
  const end = returnAt.toISOString()

  const [vehiclesResult, reservationsResult, blocksResult, holdsResult] =
    await Promise.all([
      supabase.from("vehicles").select("id, slug, status"),
      supabase
        .from("reservations")
        .select("fleet_vehicle_id")
        .in("status", ["confirmed", "in_progress"])
        .lt("pickup_at", end)
        .gt("return_at", start),
      supabase
        .from("vehicle_blocks")
        .select("vehicle_id")
        .lt("starts_at", end)
        .gt("ends_at", start),
      supabase
        .from("reservation_holds")
        .select("vehicle_id")
        .is("released_at", null)
        .gt("expires_at", new Date().toISOString())
        .lt("starts_at", end)
        .gt("ends_at", start),
    ])

  const error =
    vehiclesResult.error ??
    reservationsResult.error ??
    blocksResult.error ??
    holdsResult.error

  if (error) {
    console.error("Unable to check vehicle availability:", error)
    return Response.json(
      { message: "Impossible de vérifier la disponibilité." },
      { status: 500 }
    )
  }

  const unavailableIds = new Set([
    ...(reservationsResult.data ?? []).map((row) => row.fleet_vehicle_id),
    ...(blocksResult.data ?? []).map((row) => row.vehicle_id),
    ...(holdsResult.data ?? []).map((row) => row.vehicle_id),
  ])

  const availability = Object.fromEntries(
    (vehiclesResult.data ?? []).map((vehicle) => [
      vehicle.slug,
      vehicle.status === "active" && !unavailableIds.has(vehicle.id),
    ])
  )

  return Response.json(
    { pickupAt: start, returnAt: end, availability },
    { headers: { "Cache-Control": "no-store" } }
  )
}
