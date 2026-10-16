import { casablancaLocalTime, casablancaTimeToIso, formatCasablanca } from '@/lib/casablanca-time'
import { estimate, MIN_RENTAL_MS, validateTrip, type Trip } from '@/lib/rental'
import type { Locale } from '@/lib/site-data'
import type { TranslationKey } from '@/lib/i18n'

const MAX_CLIENT_RENTAL_MS = 90 * 86_400_000

// Keep form values as Casablanca wall-clock strings; convert only at boundaries.
export function clientTripInstants(trip: Trip): Trip {
  return { ...trip, start: casablancaTimeToIso(trip.start), end: casablancaTimeToIso(trip.end) }
}

export function validateClientTrip(trip: Trip, now = Date.now()): TranslationKey | null {
  if (!trip.start || !trip.end) return 'errDates'
  let instants: Trip
  try { instants = clientTripInstants(trip) } catch { return 'clientErrClockTime' }
  const issue = validateTrip(instants, now)
  if (issue) return issue
  if (Date.parse(instants.end) - Date.parse(instants.start) > MAX_CLIENT_RENTAL_MS) return 'clientErrMaxDays'
  return null
}

// Native datetime-local controls display agency wall time, not the phone's zone.
export function clientMinimumStart(now = Date.now()) {
  return casablancaLocalTime(new Date(now).toISOString())
}

export function clientDateBounds(start: string) {
  try {
    const time = Date.parse(casablancaTimeToIso(start))
    return {
      min: casablancaLocalTime(new Date(time + MIN_RENTAL_MS).toISOString()),
      max: casablancaLocalTime(new Date(time + MAX_CLIENT_RENTAL_MS).toISOString()),
    }
  } catch { return { min: '', max: '' } }
}

export function clientDateLabel(value: string, locale: Locale) {
  try {
    return formatCasablanca(casablancaTimeToIso(value),locale === 'ar' ? 'ar-MA' : locale === 'en' ? 'en-GB' : 'fr-MA')
  } catch { return '—' }
}

export function estimateClientTrip(...[vehicle, trip, options, content]: Parameters<typeof estimate>) {
  if (validateClientTrip({ ...trip, pickup: 'agency', dropoff: 'agency', address: '' })) return null
  return estimate(vehicle, clientTripInstants(trip), options, content)
}
