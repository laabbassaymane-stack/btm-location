import { pickupLocations, rentalOptions, type Vehicle } from './site-data'
import type { TranslationKey } from './i18n'
import { discountedEstimate, type SiteContent } from './site-content'

export type Trip = { start: string; end: string; pickup: string; dropoff: string; address: string }
export type Client = { name: string; phone: string; email: string; comment: string; flight: string }
export const initialTrip: Trip = { start:'', end:'', pickup:'agency', dropoff:'agency', address:'' }
export const initialClient: Client = { name:'', phone:'', email:'', comment:'', flight:'' }
export const MIN_RENTAL_DAYS = 3
export const MIN_RENTAL_MS = MIN_RENTAL_DAYS * 86_400_000

export function validateTrip(trip: Trip, now = Date.now()): TranslationKey | null {
  if (!trip.start || !trip.end) return 'errDates'
  const start = new Date(trip.start).getTime(), end = new Date(trip.end).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'errDates'
  if (start < now - 60_000) return 'errPast'
  if (end <= start) return 'errOrder'
  if (end - start < MIN_RENTAL_MS) return 'errMinDays'
  if ((trip.pickup === 'delivery' || trip.dropoff === 'delivery') && !trip.address.trim()) return 'errAddress'
  return null
}

export function validateClient(client: Client): TranslationKey | null {
  if (client.name.trim().length < 2) return 'errName'
  if (client.phone.replace(/\D/g,'').length < 9) return 'errPhone'
  if (client.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(client.email)) return 'errEmail'
  return null
}

export function rentalDays(start: string, end: string) {
  const diff = new Date(end).getTime() - new Date(start).getTime()
  return Number.isFinite(diff) && diff > 0 ? Math.max(1, Math.ceil(diff / 86_400_000)) : 0
}

export function estimate(vehicle: Vehicle, trip: Trip, optionIds: string[], content?: Pick<SiteContent, 'pickupLocations' | 'rentalOptions' | 'discountTiers'>) {
  const days = rentalDays(trip.start, trip.end)
  const base = days * vehicle.price
  const selectedOptions = (content?.rentalOptions ?? rentalOptions).filter(option => optionIds.includes(option.id))
  const options = selectedOptions.map(option => ({ ...option, total: option.price * (option.unit === 'day' ? days : 1) }))
  const optionsTotal = options.reduce((sum, option) => sum + option.total, 0)
  const delivery = [trip.pickup, trip.dropoff].reduce((sum, id) => sum + ((content?.pickupLocations ?? pickupLocations).find(place => place.id === id)?.fee ?? 0), 0)
  const discount = discountedEstimate(base, days, content?.discountTiers ?? [])
  return { days, base, ...discount, options, optionsTotal, delivery, total: discount.rentalDh + optionsTotal + delivery, deposit: vehicle.deposit }
}

export const money = (amount: number) => `${new Intl.NumberFormat('fr-MA').format(amount)} DH`
