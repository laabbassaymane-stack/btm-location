import { createAdminClient } from "@/lib/supabase/admin"
import { MIN_RENTAL_DAYS, MIN_RENTAL_MS, rentalDays } from "@/lib/rental"
import { publicContent } from "@/lib/cms-store"
import { discountedEstimate } from "@/lib/site-content"
import type { Json } from "@/types/database.types"

const HOLD_MINUTES = 15
const MAX_RENTAL_DAYS = 90

const clean = (value: unknown, maximum: number) =>
  typeof value === "string" ? value.trim().slice(0, maximum) : ""

export async function POST(request: Request) {
  const origin = request.headers.get("origin")
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return Response.json({ message: "Origine non autorisée." }, { status: 403 })
  }
  if (Number(request.headers.get("content-length") ?? 0) > 20_000) {
    return Response.json({ message: "Demande trop volumineuse." }, { status: 413 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ message: "Données invalides." }, { status: 400 })
  }
  const input = body as Record<string, unknown>
  const customer = input.customer && typeof input.customer === "object" && !Array.isArray(input.customer)
    ? input.customer as Record<string, unknown> : {}
  const vehicleSlug = clean(input.vehicleSlug, 100)
  const pickupLocation = clean(input.pickupLocation, 50)
  const returnLocation = clean(input.returnLocation, 50)
  const deliveryAddress = clean(input.deliveryAddress, 500)
  const flightNumber = clean(input.flightNumber, 100)
  const customerName = clean(customer.name, 120)
  const customerPhone = clean(customer.phone, 30)
  const customerEmail = clean(customer.email, 254)
  const customerMessage = clean(customer.message, 2_000)
  const locale = input.locale
  const paymentMode = input.paymentMode
  const checkoutMethod = input.checkoutMethod
  const pickupAt = new Date(String(input.pickupAt ?? ""))
  const returnAt = new Date(String(input.returnAt ?? ""))
  const optionIds = Array.isArray(input.optionIds)
    ? [...new Set(input.optionIds.filter((value): value is string => typeof value === "string"))]
    : []
  const content = await publicContent()
  const { agency, pickupLocations, rentalOptions, discountTiers } = content

  if (!vehicleSlug || customerName.length < 2 ||
    customerPhone.replace(/\D/g, "").length < 9 ||
    customerPhone.replace(/\D/g, "").length > 15 ||
    (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) ||
    !pickupLocations.some(({ id }) => id === pickupLocation) ||
    !pickupLocations.some(({ id }) => id === returnLocation) ||
    (locale !== "fr" && locale !== "en" && locale !== "ar") ||
    (checkoutMethod !== "online" && checkoutMethod !== "pay_later") ||
    (paymentMode !== "deposit" && paymentMode !== "full") ||
    !agency.payment.allowedModes.includes(paymentMode) || input.termsAccepted !== true) {
    return Response.json({ message: "Informations de réservation invalides." }, { status: 400 })
  }
  if (!Number.isFinite(pickupAt.getTime()) || !Number.isFinite(returnAt.getTime()) ||
    pickupAt.getTime() < Date.now() - 60_000 || returnAt <= pickupAt) {
    return Response.json({ message: "Période de location invalide." }, { status: 400 })
  }
  if (returnAt.getTime() - pickupAt.getTime() < MIN_RENTAL_MS) {
    return Response.json({ message: "La durée minimale de location est de trois jours." }, { status: 400 })
  }
  const days = rentalDays(pickupAt.toISOString(), returnAt.toISOString())
  if (days < MIN_RENTAL_DAYS || days > MAX_RENTAL_DAYS) {
    return Response.json({ message: "La location doit durer entre 3 et 90 jours." }, { status: 400 })
  }
  const selectedOptions = optionIds.map((id) => rentalOptions.find((option) => option.id === id))
  if (selectedOptions.some((option) => !option)) {
    return Response.json({ message: "Une option sélectionnée est invalide." }, { status: 400 })
  }
  if ((pickupLocation === "delivery" || returnLocation === "delivery") && !deliveryAddress) {
    return Response.json({ message: "L’adresse de livraison est obligatoire." }, { status: 400 })
  }

  const supabase = createAdminClient()
  const { data: vehicle, error: vehicleError } = await supabase.from("vehicles")
    .select("id, daily_rate, security_deposit, status").eq("slug", vehicleSlug).maybeSingle()
  if (vehicleError) {
    console.error("Unable to load public booking vehicle:", vehicleError)
    return Response.json({ message: "Impossible de vérifier le véhicule." }, { status: 500 })
  }
  if (!vehicle || vehicle.status !== "active") {
    return Response.json({ message: "Ce véhicule n’est pas disponible." }, { status: 409 })
  }

  const deliveryFee = [pickupLocation, returnLocation].reduce(
    (sum, id) => sum + (pickupLocations.find((location) => location.id === id)?.fee ?? 0), 0)
  const optionSnapshot = selectedOptions.map((option) => {
    const quantity = option!.unit === "day" ? days : 1
    return { id: option!.id, unit: option!.unit, unitPriceDh: option!.price,
      quantity, totalDh: option!.price * quantity }
  })
  const optionsTotal = optionSnapshot.reduce((sum, option) => sum + option.totalDh, 0)
  const baseAmount = vehicle.daily_rate * days
  const discount = discountedEstimate(baseAmount, days, discountTiers)
  const totalAmount = discount.rentalDh + deliveryFee + optionsTotal
  const requiredAdvance = paymentMode === "deposit"
    ? Math.ceil(totalAmount * agency.payment.depositPercent / 100) : totalAmount
  const holdExpiresAt = new Date(Date.now() + HOLD_MINUTES * 60_000).toISOString()
  const pricingSnapshot: Json = { currency: "MAD", days,
    checkoutMethod,
    dailyRateDh: vehicle.daily_rate, baseAmountDh: baseAmount,
    discountPercent: discount.discountPercent, discountDh: discount.discountDh,
    rentalAmountDh: discount.rentalDh,
    deliveryFeeDh: deliveryFee, optionsTotalDh: optionsTotal,
    totalAmountDh: totalAmount, requiredAdvanceDh: requiredAdvance,
    securityDepositDh: vehicle.security_deposit }

  const { data, error } = await supabase.rpc("create_public_reservation", {
    p_vehicle_id: vehicle.id, p_pickup_at: pickupAt.toISOString(),
    p_return_at: returnAt.toISOString(), p_pickup_location: pickupLocation,
    p_return_location: returnLocation, p_delivery_address: deliveryAddress,
    p_flight_number: flightNumber, p_locale: locale, p_payment_mode: paymentMode,
    p_customer_name: customerName, p_customer_phone: customerPhone,
    p_customer_email: customerEmail, p_customer_message: customerMessage,
    p_daily_rate: vehicle.daily_rate, p_delivery_fee: deliveryFee,
    p_total_amount: totalAmount, p_required_advance: requiredAdvance,
    p_selected_options: optionSnapshot as Json, p_pricing_snapshot: pricingSnapshot,
    p_hold_expires_at: holdExpiresAt,
  })
  if (error) {
    if (error.code === "P0001" || error.code === "23P01") {
      return Response.json({ message: "Ce véhicule n’est plus disponible pour cette période." }, { status: 409 })
    }
    console.error("Unable to create public reservation:", error)
    return Response.json({ message: "Impossible de créer la réservation." }, { status: 500 })
  }
  const reservation = data?.[0]
  if (!reservation) {
    return Response.json({ message: "Impossible de créer la réservation." }, { status: 500 })
  }

  const { data: paymentAttempt, error: paymentAttemptError } = await supabase
    .from("reservations")
    .select("checkout_payment_key")
    .eq("id", reservation.reservation_id)
    .eq("public_token", reservation.public_token)
    .single()
  if (paymentAttemptError || !paymentAttempt) {
    console.error("Unable to load persistent payment attempt:", paymentAttemptError)
    return Response.json({ message: "Impossible de préparer le paiement." }, { status: 500 })
  }

  if (checkoutMethod === "pay_later") {
    const { error: releaseError } = await supabase
      .from("reservation_holds")
      .update({
        released_at: new Date().toISOString(),
        release_reason: "pay_later_pending_review",
      })
      .eq("reservation_id", reservation.reservation_id)
      .is("released_at", null)

    if (releaseError) {
      console.error("Unable to release pay-later hold:", releaseError)
    }
  }

  return Response.json({ reservationId: reservation.reservation_id,
    publicToken: reservation.public_token, reference: reservation.booking_reference,
    holdExpiresAt: reservation.hold_expires_at,
    paymentAttemptKey: paymentAttempt.checkout_payment_key,
    checkoutMethod,
    payment: { mode: paymentMode, amountDh: requiredAdvance, currency: "MAD" } },
  { status: 201 })
}
