import { MIN_RENTAL_MS, rentalDays } from './rental'
import { discountedEstimate, type SiteContent } from './site-content'

export type StaffBookingInput = {
  requestKey: string
  channel: 'phone' | 'in_person'
  initialStatus: 'requested' | 'confirmed'
  customerId: string
  customer: { name: string; phone: string; email: string }
  vehicleId: string
  pickupAt: string
  returnAt: string
  pickupLocation: string
  returnLocation: string
  deliveryAddress: string
  flightNumber: string
  optionIds: string[]
  paymentMode: 'deposit' | 'full'
  notes: string
}
export type StaffBookingQuote = {
  days: number; dailyRateDh: number; baseAmountDh: number
  discountPercent: number; discountDh: number; rentalAmountDh: number
  deliveryFeeDh: number; optionsTotalDh: number; totalAmountDh: number
  requiredAdvanceDh: number; securityDepositDh: number
  currency: 'MAD'; checkoutMethod: 'pay_later'
  options: { id: string; unit: string; unitPriceDh: number; quantity: number; totalDh: number }[]
}
export type StaffBookingConfig = Pick<SiteContent, 'pickupLocations' | 'rentalOptions'> & {
  payment: SiteContent['agency']['payment']
  vehicles: { id: string; brand: string; model: string; slug: string; registration_number: string }[]
  customers: { id: string; full_name: string; phone: string; email: string | null }[]
}
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function parseStaffBooking(raw: unknown, now = Date.now()): StaffBookingInput {
  const fail = (message: string): never => { throw new Error(message) }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail('Données invalides.')
  const body = raw as Record<string, unknown>
  const text = (value: unknown, max: number) => {
    if (typeof value !== 'string' || value.length > max) return fail('Un champ est invalide ou trop long.')
    return value.trim()
  }
  const customer = body.customer as Record<string, unknown> | undefined
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) return fail('Client invalide.')
  const result: StaffBookingInput = {
    requestKey: text(body.requestKey, 36), channel: body.channel as StaffBookingInput['channel'],
    initialStatus: body.initialStatus as StaffBookingInput['initialStatus'], customerId: text(body.customerId ?? '', 36),
    customer: { name: text(customer.name, 120), phone: text(customer.phone, 30), email: text(customer.email, 254) },
    vehicleId: text(body.vehicleId, 36), pickupAt: text(body.pickupAt, 40), returnAt: text(body.returnAt, 40),
    pickupLocation: text(body.pickupLocation, 50), returnLocation: text(body.returnLocation, 50),
    deliveryAddress: text(body.deliveryAddress, 500), flightNumber: text(body.flightNumber, 100),
    paymentMode: body.paymentMode as StaffBookingInput['paymentMode'], notes: text(body.notes, 2000), optionIds: [],
  }
  if (!UUID.test(result.requestKey) || !UUID.test(result.vehicleId) || (result.customerId && !UUID.test(result.customerId))) return fail('Identifiant invalide.')
  if (!['phone', 'in_person'].includes(result.channel) || !['requested', 'confirmed'].includes(result.initialStatus) || !['deposit', 'full'].includes(result.paymentMode)) return fail('Choix de réservation invalide.')
  const digits = result.customer.phone.replace(/\D/g, '')
  if (result.customer.name.length < 2 || digits.length < 9 || digits.length > 15 || (result.customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.customer.email))) return fail('Vérifiez le nom, le téléphone et l’adresse email du client.')
  // Explicit offsets prevent the server's timezone changing the customer's dates.
  if (!/[Zz]$|[+-]\d{2}:\d{2}$/.test(result.pickupAt) || !/[Zz]$|[+-]\d{2}:\d{2}$/.test(result.returnAt)) return fail('Les dates doivent préciser leur fuseau horaire.')
  const start = new Date(result.pickupAt).getTime(), end = new Date(result.returnAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < now - 60_000 || end - start < MIN_RENTAL_MS || end - start > 90 * 86_400_000) return fail('La location doit commencer dans le futur et durer entre 3 et 90 jours.')
  result.pickupAt = new Date(start).toISOString(); result.returnAt = new Date(end).toISOString()
  if (!Array.isArray(body.optionIds) || body.optionIds.length > 30 || body.optionIds.some(id => typeof id !== 'string' || id.length > 100)) return fail('Options invalides.')
  result.optionIds = [...new Set(body.optionIds as string[])].sort()
  return result
}

export function staffBookingQuote(input: Pick<StaffBookingInput,'pickupAt'|'returnAt'|'paymentMode'|'optionIds'|'pickupLocation'|'returnLocation'|'deliveryAddress'>, vehicle: { daily_rate: number; security_deposit: number }, content: SiteContent): StaffBookingQuote {
  if (!content.agency.payment.allowedModes.includes(input.paymentMode)) throw new Error('Ce mode de paiement n’est pas autorisé.')
  if (![input.pickupLocation, input.returnLocation].every(id => content.pickupLocations.some(place => place.id === id))) throw new Error('Lieu invalide.')
  if ([input.pickupLocation, input.returnLocation].includes('delivery') && !input.deliveryAddress) throw new Error('L’adresse de livraison est obligatoire.')
  const days = rentalDays(input.pickupAt, input.returnAt)
  const options = input.optionIds.map(id => {
    const option = content.rentalOptions.find(item => item.id === id)
    if (!option) throw new Error('Option invalide.')
    const quantity = option.unit === 'day' ? days : 1
    return { id, unit: option.unit, unitPriceDh: option.price, quantity, totalDh: option.price * quantity }
  })
  const deliveryFeeDh = [input.pickupLocation, input.returnLocation].reduce((sum, id) => sum + content.pickupLocations.find(place => place.id === id)!.fee, 0)
  const baseAmountDh = vehicle.daily_rate * days
  const discount = discountedEstimate(baseAmountDh, days, content.discountTiers)
  const optionsTotalDh = options.reduce((sum, option) => sum + option.totalDh, 0)
  const totalAmountDh = Math.round((discount.rentalDh + deliveryFeeDh + optionsTotalDh) * 100) / 100
  return { days, dailyRateDh: vehicle.daily_rate, baseAmountDh, discountPercent: discount.discountPercent,
    discountDh: discount.discountDh, rentalAmountDh: discount.rentalDh, deliveryFeeDh, optionsTotalDh, totalAmountDh,
    requiredAdvanceDh: input.paymentMode === 'full' ? totalAmountDh : Math.ceil(totalAmountDh * content.agency.payment.depositPercent / 100),
    securityDepositDh: vehicle.security_deposit, currency: 'MAD', checkoutMethod: 'pay_later', options }
}
