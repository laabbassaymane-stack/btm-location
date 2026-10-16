import {partnerPublicVehicle} from '@/lib/partner-vehicle'
import {isAccountingCorrection} from '@/lib/payment-movement'
import {readDatabaseRows} from '@/lib/database-pages'
import {requireReservationReadiness} from '@/lib/reservation-readiness-store'
import {ReservationReadinessError} from '@/lib/reservation-readiness'
import { createClient } from "@/lib/supabase/server"
import { reservationTimeDisplay } from '@/lib/reservation-time-display'
import { POST as collectPayment } from '@/app/api/gestion/payments/route'
import { createAdminClient } from "@/lib/supabase/admin"
import type {
  StaffReservation,
  StaffVehicle,
} from "@/lib/admin-types"
import {
  toStaffAccounts,
  toStaffClients,
} from "@/lib/admin-directory"
import type { Database } from "@/types/database.types"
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

const locationLabels: Record<string, string> = {
  agency: "Agence à Casablanca",
  airport: "Aéroport Mohammed V",
  delivery: "Livraison à une adresse",
}

type ReservationQueryRow = Pick<
  Database["public"]["Tables"]["reservations"]["Row"],
  | "id"
  | "booking_reference"
  | "pickup_at"
  | "return_at"
  | "pickup_location"
  | "return_location"
  | "status"
  | "total_amount"
  | "internal_notes"
  | "actual_vehicle"
> & {
    customer: Pick<
      Database["public"]["Tables"]["customers"]["Row"],
      "full_name" | "phone"
    > | null
    vehicle: Pick<
      Database["public"]["Tables"]["vehicles"]["Row"],
      "brand" | "model"
    > | null
    payments: Array<
      Pick<
        Database["public"]["Tables"]["payments"]["Row"],
        "amount" | "direction" | "status" | "receipt_snapshot"
      >
    >
  }

type PaymentQueryRow = Pick<
  Database["public"]["Tables"]["payments"]["Row"],
  | "id"
  | "reservation_id"
  | "amount"
  | "received_at"
  | "method"
  | "status"
  | "direction"
  | "receipt_snapshot"
>

async function getAuthenticatedStaff() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return {
      error: Response.json({ message: "Supabase n’est pas configuré." }, { status: 503 }),
    }
  }
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub

  if (claimsError || !userId) {
    return {
      error: Response.json(
        { message: "Session non authentifiée." },
        { status: 401 }
      ),
    }
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", userId)
    .single()

  if (profileError || !profile?.is_active) {
    return {
      error: Response.json(
        { message: "Accès non autorisé." },
        { status: 403 }
      ),
    }
  }

  return { supabase, userId, role: profile.role }
}

async function getClientsFromSupabase() {
  const staff = await getAuthenticatedStaff()
  if (staff.error) return staff.error

  let clients
  try {
    const rows=await readDatabaseRows((after,size)=>{
      let q=staff.supabase.from('customers').select('id,full_name,phone,email,reservations(count)').order('id').limit(size)
      if(after)q=q.gt('id',after)
      return q
    })
    clients=toStaffClients(rows.sort((a,b)=>a.full_name.localeCompare(b.full_name)||a.id.localeCompare(b.id)))
  } catch {return Response.json({message:'Impossible de charger tous les clients.'},{status:503})}

  return Response.json(clients, {
    headers: { "Cache-Control": "no-store" },
  })
}

async function getAccountsFromSupabase() {
  const staff = await getAuthenticatedStaff()
  if (staff.error) return staff.error

  if (staff.role !== "owner") {
    return Response.json(
      { message: "Accès réservé au propriétaire." },
      { status: 403 }
    )
  }

  const { data: profiles, error: profilesError } = await staff.supabase
    .from("profiles")
    .select("id, full_name, role, is_active")
    .order("full_name", { ascending: true })

  if (profilesError) {
    console.error("Unable to load staff profiles:", profilesError)
    return Response.json(
      { message: "Impossible de charger l’équipe." },
      { status: 500 }
    )
  }

  const { data: invitations, error: invitationsError } =
    await staff.supabase
      .from("staff_invitations")
      .select("auth_user_id, accepted_at, expires_at, revoked_at")

  if (invitationsError) {
    console.error("Unable to load staff invitations:", invitationsError)
    return Response.json(
      { message: "Impossible de charger l’équipe." },
      { status: 500 }
    )
  }

  try {
    const admin = createAdminClient()
    const { data: authData, error: usersError } =
      await admin.auth.admin.listUsers({ page: 1, perPage: 1000 })

    if (usersError) {
      console.error("Unable to load staff login emails:", usersError)
      return Response.json(
        { message: "Impossible de charger l’équipe." },
        { status: 500 }
      )
    }

    const accounts = toStaffAccounts(
      profiles ?? [],
      authData.users,
      invitations ?? []
    )

    return Response.json(accounts, {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("Unable to configure staff directory:", error)
    return Response.json(
      { message: "Impossible de charger l’équipe." },
      { status: 500 }
    )
  }
}

async function getPaymentsFromSupabase() {
  const staff = await getAuthenticatedStaff()
  if (staff.error) return staff.error

  const { data, error } = await staff.supabase
    .from("payments")
    .select(
      "id, reservation_id, amount, received_at, method, status, direction, receipt_snapshot"
    )
    .order("received_at", { ascending: false })

  if (error) {
    console.error("Unable to load payments:", error)
    return Response.json(
      { message: "Impossible de charger les paiements." },
      { status: 500 }
    )
  }

  const payments = (data ?? []) as PaymentQueryRow[]
  const reservationIds = [
    ...new Set(payments.map((payment) => payment.reservation_id)),
  ]
  const references = new Map<string, string>()

  if (reservationIds.length > 0) {
    const { data: reservations, error: reservationsError } =
      await staff.supabase
        .from("reservations")
        .select("id, booking_reference")
        .in("id", reservationIds)

    if (reservationsError) {
      console.error(
        "Unable to load payment reservations:",
        reservationsError
      )
      return Response.json(
        { message: "Impossible de charger les paiements." },
        { status: 500 }
      )
    }

    for (const reservation of reservations ?? []) {
      references.set(reservation.id, reservation.booking_reference)
    }
  }

  const result = payments.map((payment) => ({
    id: payment.id,
    reservationReference:
      references.get(payment.reservation_id) ?? "Réservation inconnue",
    amountDh: payment.amount,
    date: payment.received_at,
    adjustmentKind: isAccountingCorrection(payment.receipt_snapshot)?'correction':payment.direction==='refund'?'refund':undefined,
    method: payment.method,
    status:
      payment.direction === "refund" && payment.status === "completed"
        ? "refunded"
        : payment.status === "completed"
          ? "validated"
          : payment.status === "failed"
            ? "refused"
            : payment.status === "cancelled"
              ? "refused"
              : "pending",
    source: payment.method === "online" ? "online" : "manual",
  }))

  return Response.json(result, {
    headers: { "Cache-Control": "no-store" },
  })
}


async function getReservationsFromSupabase() {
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

  let data:ReservationQueryRow[]
  try {
    const [bookings,payments]=await Promise.all([
      readDatabaseRows((after,size)=>{let q=supabase.from('reservations').select('id,created_at,booking_reference,pickup_at,return_at,pickup_location,return_location,status,total_amount,internal_notes,actual_vehicle,customer:customers!reservations_customer_id_fkey(full_name,phone),vehicle:vehicles!reservations_vehicle_id_fkey(brand,model)').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
      readDatabaseRows((after,size)=>{let q=supabase.from('payments').select('id,reservation_id,amount,direction,status,receipt_snapshot').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
    ])
    const byReservation=new Map<string,ReservationQueryRow['payments']>()
    for(const {reservation_id,amount,direction,status,receipt_snapshot} of payments){const group=byReservation.get(reservation_id)??[];group.push({amount,direction,status,receipt_snapshot});byReservation.set(reservation_id,group)}
    data=bookings.sort((a,b)=>b.created_at.localeCompare(a.created_at)||b.id.localeCompare(a.id)).map(row=>({...row,payments:byReservation.get(row.id)??[]})) as ReservationQueryRow[]
  } catch {return Response.json({message:'Impossible de charger toutes les réservations et leurs règlements.'},{status:503})}

  const statusMap: Record<
    Database["public"]["Enums"]["reservation_status"],
    StaffReservation["status"]
  > = {
    pending: "requested",
    confirmed: "confirmed",
    in_progress: "active",
    completed: "completed",
    cancelled: "cancelled",
  }


  const reservations = (data ?? []) as ReservationQueryRow[]

  const result: StaffReservation[] = reservations.map((reservation) => {
    const partner=partnerPublicVehicle(reservation.actual_vehicle)
    const completedPayments = reservation.payments.filter(
      (payment) => payment.status === "completed"
    )
    const paidAmount = completedPayments.reduce(
      (total, payment) =>
        total +
        (payment.direction === "refund"
          ? -payment.amount
          : payment.amount),
      0
    )
    const paidDh = Math.max(0, paidAmount)
    const hasPendingPayment = reservation.payments.some(
      (payment) => payment.status === "pending"
    )
    const hasCompletedRefund = completedPayments.some(
      (payment) => payment.direction === "refund" && !isAccountingCorrection(payment.receipt_snapshot)
    )

    let paymentStatus: StaffReservation["paymentStatus"]

    if (
      reservation.total_amount > 0 &&
      paidDh >= reservation.total_amount
    ) {
      paymentStatus = "paid"
    } else if (paidDh > 0) {
      paymentStatus = "partial"
    } else if (hasPendingPayment) {
      paymentStatus = "pending"
    } else if (hasCompletedRefund) {
      paymentStatus = "refunded"
    } else {
      paymentStatus = "unpaid"
    }

    return {
      id: reservation.id,
      reference: reservation.booking_reference,
      clientName: reservation.customer?.full_name ?? "Client inconnu",
      clientPhone: reservation.customer?.phone ?? "",
      vehicleName: partner?.vehicleName || (reservation.vehicle
        ? `${reservation.vehicle.brand} ${reservation.vehicle.model}`
        : "Véhicule inconnu"),
      startAt: reservation.pickup_at,
      endAt: reservation.return_at,
      ...reservationTimeDisplay(reservation.pickup_at, reservation.return_at),
      pickupLocation:
        locationLabels[reservation.pickup_location] ??
        reservation.pickup_location,
      returnLocation:
        locationLabels[reservation.return_location] ??
        reservation.return_location,
      status: statusMap[reservation.status],
      paymentStatus,
      totalDh: reservation.total_amount,
      paidDh,
      notes: reservation.internal_notes ?? "",
    }
  })

  return Response.json(result, {
    headers: {
      "Cache-Control": "no-store",
    },
  })
}

async function updateReservationInSupabase(
  request: Request,
  reservationId: string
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

  if (profileError || !profile?.is_active) {
    return Response.json(
      { message: "Accès non autorisé." },
      { status: 403 }
    )
  }

  const body = await request.json().catch(() => null)

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json(
      { message: "Données invalides." },
      { status: 400 }
    )
  }

  const input = body as Record<string, unknown>

  if (input.status === undefined && input.notes === undefined) {
    return Response.json(
      { message: "Aucune modification reçue." },
      { status: 400 }
    )
  }

  if (input.notes !== undefined && typeof input.notes !== "string") {
    return Response.json(
      { message: "La note interne est invalide." },
      { status: 400 }
    )
  }

  if (typeof input.notes === "string" && input.notes.length > 2000) {
    return Response.json(
      { message: "La note interne ne peut pas dépasser 2 000 caractères." },
      { status: 400 }
    )
  }

  const statusMap: Record<
    StaffReservation["status"],
    Database["public"]["Enums"]["reservation_status"]
  > = {
    requested: "pending",
    confirmed: "confirmed",
    active: "in_progress",
    completed: "completed",
    cancelled: "cancelled",
  }

  let requestedStatus:
    | Database["public"]["Enums"]["reservation_status"]
    | undefined

  if (input.status !== undefined) {
    const status = input.status

    if (
      status !== "requested" &&
      status !== "confirmed" &&
      status !== "active" &&
      status !== "completed" &&
      status !== "cancelled"
    ) {
      return Response.json(
        { message: "Le statut de la réservation est invalide." },
        { status: 400 }
      )
    }

    requestedStatus = statusMap[status]
  }


  const notes = input.notes === undefined ? null : String(input.notes).trim()
  if (requestedStatus==='in_progress' || requestedStatus==='completed') {
    const current = await supabase.from('reservations').select('status').eq('id',reservationId).maybeSingle()
    if (current.error) return Response.json({message:'Impossible de vérifier le dossier avant changement de statut.'},{status:503})
    if (!current.data) return Response.json({message:'Réservation introuvable.'},{status:404})
    try {
      await requireReservationReadiness(reservationId,current.data.status,requestedStatus)
    } catch (error) {
      if (error instanceof ReservationReadinessError) return Response.json({message:error.message},{status:409})
      console.error('Unable to verify rental document readiness:',error)
      return Response.json({message:'Impossible de vérifier les documents et les constats. Aucun changement de statut effectué.'},{status:503})
    }
  }
  const trustedTransition=requestedStatus==='in_progress'||requestedStatus==='completed'
  const { data, error: updateError } = trustedTransition
    ? await createAdminClient().rpc('server_update_rental_status',{
      p_actor:userId,p_reservation_id:reservationId,p_status:requestedStatus!,p_internal_notes:notes,
    })
    : await supabase.rpc("staff_update_reservation",{
      p_reservation_id: reservationId,
      p_status: requestedStatus ?? null,
      p_internal_notes: notes,
    })
  const updatedReservation = data?.[0]

  if (updateError || !updatedReservation) {
    if(updateError?.code==='PGRST202')return Response.json({message:'La migration de sécurité des locations doit être appliquée avant cette action.'},{status:503})
    if(updateError?.code==='42501')return Response.json({message:'Action non autorisée.'},{status:403})
    if (updateError?.code === "P0002") {
      return Response.json({ message: "Réservation introuvable." }, { status: 404 })
    }
    if (updateError?.code === "P0001") {
      const messages: Record<string, string> = {
        invalid_status_transition: "Cette transition de statut n’est pas autorisée.",
        vehicle_unavailable: "Le véhicule est indisponible pour cette période.",
        advance_required: "L’avance requise doit être encaissée avant la confirmation.",
        franchise_assurance_required: "La franchise assurance doit être intégralement reçue et vérifiée avant la remise du véhicule.",
        rental_balance_required: "Le solde de location doit être intégralement payé et vérifié avant la remise du véhicule. Un virement en attente ne compte pas comme payé.",
        franchise_assurance_not_configured: "Le montant de franchise assurance n’est pas configuré pour ce dossier. Contactez le propriétaire.",
      }
      return Response.json(
        { message: messages[updateError.message] ?? "Impossible de modifier la réservation." },
        { status: 409 }
      )
    }
    console.error("Unable to update reservation:", updateError)

    return Response.json(
      { message: "Impossible de modifier la réservation." },
      { status: 500 }
    )
  }

  return Response.json({
    id: updatedReservation.reservation_id,
  })
}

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
    .select("fleet_vehicle_id, status, pickup_at, return_at")
    .in("status", ["confirmed", "in_progress"])

  if (reservationsError) {
    console.error(
      "Unable to load vehicle reservations:",
      reservationsError
    )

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
        (reservation) => reservation.fleet_vehicle_id === vehicle.id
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

function vehicleSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

async function createVehicleInSupabase(request: Request) {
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

  const body = await request.json().catch(() => null)

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json(
      { message: "Données invalides." },
      { status: 400 }
    )
  }

  const input = body as Record<string, unknown>
  const requiredTextFields = [
    ["brand", "La marque"],
    ["model", "Le modèle"],
    ["registration", "L’immatriculation"],
    ["category", "La catégorie"],
  ] as const

  for (const [inputName, label] of requiredTextFields) {
    const value = input[inputName]

    if (typeof value !== "string" || !value.trim()) {
      return Response.json(
        { message: `${label} est obligatoire.` },
        { status: 400 }
      )
    }
  }

  const optionalTextFields = [
    "color",
    "imageUrl",
    "descriptionFr",
    "descriptionEn",
    "conditionsFr",
    "conditionsEn",
  ] as const

  for (const inputName of optionalTextFields) {
    if (
      input[inputName] !== undefined &&
      typeof input[inputName] !== "string"
    ) {
      return Response.json(
        { message: `Le champ ${inputName} est invalide.` },
        { status: 400 }
      )
    }
  }

  const numericFields = [
    ["dailyPriceDh", 0.01, null, false, "Le tarif journalier"],
    ["securityDepositDh", 0.01, null, false, "La franchise assurance"],
    ["includedKm", 0, null, true, "Le kilométrage inclus"],
    ["extraKmPriceDh", 0, null, false, "Le tarif kilométrique"],
    ["seats", 1, 9, true, "Le nombre de places"],
    ["doors", 2, 6, true, "Le nombre de portes"],
    ["luggage", 0, 10, true, "La capacité des bagages"],
  ] as const

  const numericValues: Record<string, number> = {}

  for (
    const [
      inputName,
      minimum,
      maximum,
      integerRequired,
      label,
    ] of numericFields
  ) {
    const value = Number(input[inputName])

    if (
      !Number.isFinite(value) ||
      value < minimum ||
      (maximum !== null && value > maximum) ||
      (integerRequired && !Number.isInteger(value))
    ) {
      return Response.json(
        { message: `${label} est invalide.` },
        { status: 400 }
      )
    }

    numericValues[inputName] = value
  }

  let productionYear: number | null = null

  if (
    input.productionYear !== undefined &&
    input.productionYear !== null &&
    input.productionYear !== ""
  ) {
    productionYear = Number(input.productionYear)
    const maximumYear = new Date().getFullYear() + 1

    if (
      !Number.isInteger(productionYear) ||
      productionYear < 1950 ||
      productionYear > maximumYear
    ) {
      return Response.json(
        { message: "L’année du véhicule est invalide." },
        { status: 400 }
      )
    }
  }

  if (typeof input.airConditioning !== "boolean") {
    return Response.json(
      { message: "La valeur de climatisation est invalide." },
      { status: 400 }
    )
  }

  if (
    input.transmission !== "manual" &&
    input.transmission !== "automatic"
  ) {
    return Response.json(
      { message: "La transmission est invalide." },
      { status: 400 }
    )
  }

  if (
    input.fuel !== "gasoline" &&
    input.fuel !== "diesel" &&
    input.fuel !== "hybrid" &&
    input.fuel !== "electric"
  ) {
    return Response.json(
      { message: "Le carburant est invalide." },
      { status: 400 }
    )
  }

  if (
    input.operationalStatus !== "active" &&
    input.operationalStatus !== "maintenance" &&
    input.operationalStatus !== "inactive"
  ) {
    return Response.json(
      { message: "L’état du véhicule est invalide." },
      { status: 400 }
    )
  }

  const brand = String(input.brand).trim()
  const model = String(input.model).trim()
  const registration = String(input.registration).trim().toUpperCase()
  const category = String(input.category).trim()
  const baseSlug = vehicleSlug(`${brand}-${model}`) || "vehicule"

  const { data: existingRegistration, error: registrationError } =
    await supabase
      .from("vehicles")
      .select("id")
      .eq("registration_number", registration)
      .maybeSingle()

  if (registrationError) {
    console.error(
      "Unable to verify vehicle registration:",
      registrationError
    )

    return Response.json(
      { message: "Impossible de vérifier l’immatriculation." },
      { status: 500 }
    )
  }

  if (existingRegistration) {
    return Response.json(
      { message: "Cette immatriculation existe déjà." },
      { status: 409 }
    )
  }

  const { data: matchingSlugs, error: slugError } = await supabase
    .from("vehicles")
    .select("slug")
    .like("slug", `${baseSlug}%`)

  if (slugError) {
    console.error("Unable to generate vehicle slug:", slugError)

    return Response.json(
      { message: "Impossible de préparer le véhicule." },
      { status: 500 }
    )
  }

  const usedSlugs = new Set(
    (matchingSlugs ?? []).map((vehicle) => vehicle.slug)
  )
  let slug = baseSlug
  let suffix = 2

  while (usedSlugs.has(slug)) {
    slug = `${baseSlug}-${suffix}`
    suffix += 1
  }

  const optionalText = (name: (typeof optionalTextFields)[number]) => {
    const value = input[name]
    return typeof value === "string" && value.trim()
      ? value.trim()
      : null
  }

  const vehicleInput: Database["public"]["Tables"]["vehicles"]["Insert"] = {
    brand,
    model,
    registration_number: registration,
    category,
    slug,
    daily_rate: numericValues.dailyPriceDh,
    security_deposit: numericValues.securityDepositDh,
    included_km: numericValues.includedKm,
    extra_km_rate: numericValues.extraKmPriceDh,
    transmission: input.transmission,
    fuel: input.fuel,
    seats: numericValues.seats,
    doors: numericValues.doors,
    luggage: numericValues.luggage,
    air_conditioning: input.airConditioning,
    production_year: productionYear,
    color: optionalText("color"),
    image_url: optionalText("imageUrl"),
    description_fr: optionalText("descriptionFr"),
    description_en: optionalText("descriptionEn"),
    conditions_fr: optionalText("conditionsFr"),
    conditions_en: optionalText("conditionsEn"),
    status: input.operationalStatus,
    is_demo: false,
    created_by: userId,
    updated_by: userId,
  }

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .insert(vehicleInput)
    .select("id")
    .single()

  if (error?.code === "23505") {
    return Response.json(
      {
        message:
          "Cette immatriculation ou cet identifiant de véhicule existe déjà.",
      },
      { status: 409 }
    )
  }

  if (error || !vehicle) {
    console.error("Unable to create vehicle:", error)

    return Response.json(
      { message: "Impossible d’ajouter le véhicule." },
      { status: 500 }
    )
  }

  return Response.json(
    { id: vehicle.id },
    { status: 201 }
  )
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

  const body = await request.json().catch(() => null)

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json(
      { message: "Données invalides." },
      { status: 400 }
    )
  }

  const input = body as Record<string, unknown>
  const updates: Record<string, unknown> = {}

  const textFields = [
    ["brand", "brand", "La marque"],
    ["model", "model", "Le modèle"],
    ["registration", "registration_number", "L’immatriculation"],
    ["category", "category", "La catégorie"],
  ] as const

  for (const [inputName, databaseName, label] of textFields) {
    if (input[inputName] !== undefined) {
      const rawValue = input[inputName]

      if (typeof rawValue !== "string" || !rawValue.trim()) {
        return Response.json(
          { message: `${label} est obligatoire.` },
          { status: 400 }
        )
      }

      const value = rawValue.trim()

      updates[databaseName] =
        inputName === "registration" ? value.toUpperCase() : value
    }
  }

  const optionalTextFields = [
    ["color", "color"],
    ["imageUrl", "image_url"],
    ["descriptionFr", "description_fr"],
    ["descriptionEn", "description_en"],
    ["conditionsFr", "conditions_fr"],
    ["conditionsEn", "conditions_en"],
  ] as const

  for (const [inputName, databaseName] of optionalTextFields) {
    if (input[inputName] !== undefined) {
      const rawValue = input[inputName]

      if (typeof rawValue !== "string") {
        return Response.json(
          { message: `Le champ ${inputName} est invalide.` },
          { status: 400 }
        )
      }

      const value = rawValue.trim()
      updates[databaseName] = value || null
    }
  }

  const numericFields = [
    ["dailyPriceDh", "daily_rate", 0.01, null, false, "Le tarif journalier"],
    ["securityDepositDh", "security_deposit", 0.01, null, false, "La franchise assurance"],
    ["includedKm", "included_km", 0, null, true, "Le kilométrage inclus"],
    [
      "extraKmPriceDh",
      "extra_km_rate",
      0,
      null,
      false,
      "Le tarif kilométrique",
    ],
    ["seats", "seats", 1, 9, true, "Le nombre de places"],
    ["doors", "doors", 2, 6, true, "Le nombre de portes"],
    ["luggage", "luggage", 0, 10, true, "La capacité des bagages"],
  ] as const

  for (
    const [
      inputName,
      databaseName,
      minimum,
      maximum,
      integerRequired,
      label,
    ] of numericFields
  ) {
    if (input[inputName] !== undefined) {
      const value = Number(input[inputName])

      if (
        !Number.isFinite(value) ||
        value < minimum ||
        (maximum !== null && value > maximum) ||
        (integerRequired && !Number.isInteger(value))
      ) {
        return Response.json(
          { message: `${label} est invalide.` },
          { status: 400 }
        )
      }

      updates[databaseName] = value
    }
  }

  if (input.productionYear !== undefined) {
    if (input.productionYear === null || input.productionYear === "") {
      updates.production_year = null
    } else {
      const productionYear = Number(input.productionYear)
      const maximumYear = new Date().getFullYear() + 1

      if (
        !Number.isInteger(productionYear) ||
        productionYear < 1950 ||
        productionYear > maximumYear
      ) {
        return Response.json(
          { message: "L’année du véhicule est invalide." },
          { status: 400 }
        )
      }

      updates.production_year = productionYear
    }
  }

  if (input.airConditioning !== undefined) {
    if (typeof input.airConditioning !== "boolean") {
      return Response.json(
        { message: "La valeur de climatisation est invalide." },
        { status: 400 }
      )
    }

    updates.air_conditioning = input.airConditioning
  }

  if (input.transmission !== undefined) {
    if (
      input.transmission !== "manual" &&
      input.transmission !== "automatic"
    ) {
      return Response.json(
        { message: "La transmission est invalide." },
        { status: 400 }
      )
    }

    updates.transmission = input.transmission
  }

  if (input.fuel !== undefined) {
    if (
      input.fuel !== "gasoline" &&
      input.fuel !== "diesel" &&
      input.fuel !== "hybrid" &&
      input.fuel !== "electric"
    ) {
      return Response.json(
        { message: "Le carburant est invalide." },
        { status: 400 }
      )
    }

    updates.fuel = input.fuel
  }

  const requestedStatus = input.operationalStatus ?? input.status

  if (requestedStatus !== undefined) {
    const statusMap: Record<
      string,
      "active" | "maintenance" | "inactive"
    > = {
      active: "active",
      available: "active",
      reserved: "active",
      rented: "active",
      maintenance: "maintenance",
      inactive: "inactive",
    }

    const databaseStatus = statusMap[String(requestedStatus)]

    if (!databaseStatus) {
      return Response.json(
        { message: "L’état du véhicule est invalide." },
        { status: 400 }
      )
    }

    const { data: currentVehicle, error: currentVehicleError } =
      await supabase
        .from("vehicles")
        .select("status")
        .eq("id", vehicleId)
        .maybeSingle()

    if (currentVehicleError) {
      console.error(
        "Unable to load vehicle before status update:",
        currentVehicleError
      )

      return Response.json(
        { message: "Impossible de vérifier l’état du véhicule." },
        { status: 500 }
      )
    }

    if (!currentVehicle) {
      return Response.json(
        { message: "Véhicule introuvable." },
        { status: 404 }
      )
    }

    if (
      databaseStatus !== "active" &&
      currentVehicle.status !== databaseStatus
    ) {
      const now = new Date().toISOString()
      const [inProgressResult, confirmedResult] = await Promise.all([
        supabase
          .from("reservations")
          .select("id")
          .eq("fleet_vehicle_id", vehicleId)
          .eq("status", "in_progress")
          .limit(1),
        supabase
          .from("reservations")
          .select("id")
          .eq("fleet_vehicle_id", vehicleId)
          .eq("status", "confirmed")
          .gt("return_at", now)
          .limit(1),
      ])

      if (inProgressResult.error || confirmedResult.error) {
        console.error(
          "Unable to verify vehicle reservations before status update:",
          inProgressResult.error ?? confirmedResult.error
        )

        return Response.json(
          { message: "Impossible de vérifier les réservations du véhicule." },
          { status: 500 }
        )
      }

      if (
        (inProgressResult.data ?? []).length > 0 ||
        (confirmedResult.data ?? []).length > 0
      ) {
        return Response.json(
          {
            message:
              "Ce véhicule a une location en cours ou une réservation confirmée à venir.",
          },
          { status: 409 }
        )
      }
    }

    updates.status = databaseStatus
  }

  if (Object.keys(updates).length === 0) {
    return Response.json(
      { message: "Aucune modification reçue." },
      { status: 400 }
    )
  }

  updates.updated_by = userId

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .update(
      updates as Database["public"]["Tables"]["vehicles"]["Update"]
    )
    .eq("id", vehicleId)
    .select("id")
    .single()

  if (error?.code === "23505") {
    return Response.json(
      { message: "Cette immatriculation existe déjà." },
      { status: 409 }
    )
  }

  if (error || !vehicle) {
    console.error("Unable to update vehicle:", error)

    return Response.json(
      { message: "Impossible de modifier le véhicule." },
      { status: 500 }
    )
  }

  return Response.json({
    id: vehicle.id,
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
    resource === "reservations" &&
    !id
  ) {
    return getReservationsFromSupabase()
  }

  if (
    request.method === "GET" &&
    resource === "vehicles" &&
    !id
  ) {
    return getVehiclesFromSupabase()
  }

  if (
    request.method === "GET" &&
    resource === "payments" &&
    !id
  ) {
    return getPaymentsFromSupabase()
  }

  if (
    request.method === "GET" &&
    resource === "clients" &&
    !id
  ) {
    return getClientsFromSupabase()
  }

  if (
    request.method === "GET" &&
    resource === "users" &&
    !id
  ) {
    return getAccountsFromSupabase()
  }

  if (request.method !== "GET" && !validOrigin(request)) {
    return Response.json(
      { message: "Origine non autorisée." },
      { status: 403 }
    )
  }

  if (
    request.method === "PATCH" &&
    resource === "reservations" &&
    id
  ) {
    return updateReservationInSupabase(request, id)
  }

  if (
    request.method === "POST" &&
    resource === "vehicles" &&
    !id
  ) {
    return createVehicleInSupabase(request)
  }

  if (
    request.method === "PATCH" &&
    resource === "vehicles" &&
    id
  ) {
    return updateVehicleInSupabase(request, id)
  }

  if (
    request.method === "POST" &&
    resource === "payments" &&
    !id
  ) {
    return collectPayment(request)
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

    const output = method === "GET" ? unwrapList(payload) : payload ?? {}
    return Response.json(
      resource === 'reservations' && method === 'GET'
        ? (output as StaffReservation[]).map(item => ({...item, ...reservationTimeDisplay(item.startAt, item.endAt)}))
        : output,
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
