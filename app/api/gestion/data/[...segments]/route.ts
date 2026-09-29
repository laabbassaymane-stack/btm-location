import { createClient } from "@/lib/supabase/server"
import type { StaffVehicle } from "@/lib/admin-types"
import {
  backendEndpoint,
  backendFetch,
  backendJson,
  currentStaff,
  publicError,
  unwrapList,
  validOrigin,
} from "@/lib/admin-backend"

const resources = [
  "reservations",
  "vehicles",
  "clients",
  "payments",
  "users",
] as const

type Resource = (typeof resources)[number]

async function getVehiclesFromSupabase() {
  const supabase = await createClient()

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()

  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    return Response.json(
      { message: "Session non authentifiée." },
      { status: 401 }
    )
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .single()

  if (profileError || !profile?.is_active) {
    return Response.json(
      { message: "Accès non autorisé." },
      { status: 403 }
    )
  }

  const { data: vehicles, error: vehiclesError } = await supabase
    .from("vehicles")
    .select(
      "id, brand, model, registration_number, category, daily_rate, security_deposit, included_km, extra_km_rate, transmission, fuel, seats, doors, luggage, air_conditioning, production_year, color, image_url, description_fr, description_en, conditions_fr, conditions_en, status, is_demo"
    )
    .order("brand")
    .order("model")

  if (vehiclesError) {
    console.error("Unable to load vehicles:", vehiclesError)

    return Response.json(
      { message: "Impossible de charger les véhicules." },
      { status: 500 }
    )
  }

  const { data: reservations, error: reservationsError } = await supabase
    .from("reservations")
    .select("vehicle_id, status, pickup_at, return_at")
    .in("status", ["confirmed", "in_progress"])

  if (reservationsError) {
    console.error("Unable to load vehicle reservations:", reservationsError)

    return Response.json(
      { message: "Impossible de vérifier la disponibilité des véhicules." },
      { status: 500 }
    )
  }

  const now = new Date()

  const result: StaffVehicle[] = (vehicles ?? []).map((vehicle) => {
    let status: StaffVehicle["status"]

    if (vehicle.status === "maintenance") {
      status = "maintenance"
    } else if (vehicle.status === "inactive") {
      status = "inactive"
    } else {
      const vehicleReservations = (reservations ?? []).filter(
        (reservation) => reservation.vehicle_id === vehicle.id
      )

      const currentlyRented = vehicleReservations.some(
        (reservation) => reservation.status === "in_progress"
      )

      const reserved = vehicleReservations.some(
        (reservation) =>
          reservation.status === "confirmed" &&
          new Date(reservation.return_at) > now
      )

      if (currentlyRented) {
        status = "rented"
      } else if (reserved) {
        status = "reserved"
      } else {
        status = "available"
      }
    }

    return {
      id: vehicle.id,
      brand: vehicle.brand,
      model: vehicle.model,
      registration: vehicle.registration_number,
      category: vehicle.category,
      dailyPriceDh: vehicle.daily_rate,
      securityDepositDh: vehicle.security_deposit,
      includedKm: vehicle.included_km,
      extraKmPriceDh: vehicle.extra_km_rate,
      transmission: vehicle.transmission,
      fuel: vehicle.fuel,
      seats: vehicle.seats,
      doors: vehicle.doors,
      luggage: vehicle.luggage,
      airConditioning: vehicle.air_conditioning,
      productionYear: vehicle.production_year,
      color: vehicle.color ?? "",
      imageUrl: vehicle.image_url ?? "",
      descriptionFr: vehicle.description_fr ?? "",
      descriptionEn: vehicle.description_en ?? "",
      conditionsFr: vehicle.conditions_fr ?? "",
      conditionsEn: vehicle.conditions_en ?? "",
      operationalStatus: vehicle.status,
      status,
      isDemo: vehicle.is_demo,
    }
  })

  return Response.json(result, {
    headers: {
      "Cache-Control": "no-store",
    },
  })
}
async function updateVehicleInSupabase(
  request: Request,
  vehicleId: string
) {
  const supabase = await createClient()

  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()

  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    return Response.json(
      { message: "Session non authentifiée." },
      { status: 401 }
    )
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .single()

  if (
    profileError ||
    !profile?.is_active ||
    profile.role !== "owner"
  ) {
    return Response.json(
      { message: "Action réservée au propriétaire." },
      { status: 403 }
    )
  }

  const input = await request.json().catch(() => null)

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return Response.json(
      { message: "Données invalides." },
      { status: 400 }
    )
  }

  const dailyRate = Number(input.dailyPriceDh)
  const requestedStatus = String(input.status ?? "")

  if (!Number.isFinite(dailyRate) || dailyRate <= 0) {
    return Response.json(
      { message: "Le tarif journalier doit être positif." },
      { status: 400 }
    )
  }

  const allowedStatuses = [
    "available",
    "reserved",
    "rented",
    "maintenance",
    "inactive",
  ]

  if (!allowedStatuses.includes(requestedStatus)) {
    return Response.json(
      { message: "État du véhicule invalide." },
      { status: 400 }
    )
  }

  const databaseStatus =
    requestedStatus === "maintenance"
      ? "maintenance"
      : requestedStatus === "inactive"
        ? "inactive"
        : "active"

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .update({
      daily_rate: dailyRate,
      status: databaseStatus,
      updated_by: userId,
    })
    .eq("id", vehicleId)
    .select(
      "id, brand, model, registration_number, category, daily_rate, status"
    )
    .single()

  if (error) {
    console.error("Unable to update vehicle:", error)

    return Response.json(
      { message: "Impossible de modifier le véhicule." },
      { status: 500 }
    )
  }

  return Response.json({
    id: vehicle.id,
    brand: vehicle.brand,
    model: vehicle.model,
    registration: vehicle.registration_number,
    category: vehicle.category,
    dailyPriceDh: vehicle.daily_rate,
    status:
      vehicle.status === "maintenance"
        ? "maintenance"
        : vehicle.status === "inactive"
          ? "inactive"
          : "available",
  })
}

async function handle(
  request: Request,
  params: Promise<{ segments: string[] }>
) {
  const { segments } = await params
  const [resource, id] = segments

  if (
    !resources.includes(resource as Resource) ||
    segments.length > 2
  ) {
    return Response.json(
      { message: "Ressource inconnue." },
      { status: 404 }
    )
  }

  if (
    request.method === "GET" &&
    resource === "vehicles" &&
    !id
  ) {
    return getVehiclesFromSupabase()
  }

  if (request.method !== "GET" && !validOrigin(request)) {
    return Response.json(
      { message: "Origine non autorisée." },
      { status: 403 }
    )
  }

  if (
    request.method === "PATCH" &&
    resource === "vehicles" &&
    id
  ) {
    return updateVehicleInSupabase(request, id)
  }

  try {
    const { token, user } = await currentStaff()
    const owner = user.role === "owner"
    const method = request.method

    const allowed =
      (method === "GET" && !id && (resource !== "users" || owner)) ||
      (method === "PATCH" &&
        Boolean(id) &&
        (resource === "reservations" ||
          (resource === "vehicles" && owner))) ||
      (method === "POST" && !id && resource === "payments")

    if (!allowed) {
      return Response.json(
        { message: "Action non autorisée pour ce rôle." },
        { status: 403 }
      )
    }

    let body: Record<string, unknown> | undefined

    if (method !== "GET") {
      const input = await request.json().catch(() => null)

      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return Response.json(
          { message: "Données invalides." },
          { status: 400 }
        )
      }

      if (resource === "reservations") {
        body = {
          status: input.status,
          notes: input.notes,
        }
      }

      if (resource === "vehicles") {
        body = {
          dailyPriceDh: input.dailyPriceDh,
          status: input.status,
        }
      }

      if (resource === "payments") {
        const amount = Number(input.amountDh)

        if (
          !input.reservationId ||
          !Number.isFinite(amount) ||
          amount <= 0 ||
          !["cash", "transfer", "terminal"].includes(
            String(input.method)
          )
        ) {
          return Response.json(
            { message: "Paiement manuel invalide." },
            { status: 400 }
          )
        }

        body = {
          reservationId: input.reservationId,
          amountDh: amount,
          method: input.method,
          source: "manual",
        }
      }
    }

    const response = await backendFetch(
      backendEndpoint(resource as Resource, id),
      token,
      {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      }
    )

    const payload = await backendJson(response)

    return Response.json(
      method === "GET" ? unwrapList(payload) : payload ?? {},
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    )
  } catch (error) {
    return publicError(error)
  }
}

type RouteContext = {
  params: Promise<{ segments: string[] }>
}

export const GET = (
  request: Request,
  context: RouteContext
) => handle(request, context.params)

export const POST = (
  request: Request,
  context: RouteContext
) => handle(request, context.params)

export const PATCH = (
  request: Request,
  context: RouteContext
) => handle(request, context.params)