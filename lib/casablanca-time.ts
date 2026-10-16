import { MIN_RENTAL_MS, MAX_RENTAL_MS } from './rental-period'
import zone from './casablanca-zone.json'

export const CASABLANCA_TZ_VERSION = zone.version

// Browser/Node ICU databases can disagree. All arithmetic uses the same
// reviewed IANA transitions; Intl is used only for locale formatting in UTC.
export function casablancaOffsetSeconds(timestamp:number) {
  if(!Number.isFinite(timestamp))throw new Error('Date invalide.')
  let low=0,high=zone.untils.length-1
  while(low<high){const middle=Math.floor((low+high)/2),until=zone.untils[middle];if(until!==null&&timestamp>=until)low=middle+1;else high=middle}
  return zone.offsetSeconds[low]
}
function shiftedDate(value:string|number|Date) {
  const timestamp=value instanceof Date?value.getTime():typeof value==='number'?value:Date.parse(value)
  return new Date(timestamp+casablancaOffsetSeconds(timestamp)*1000)
}
export function formatCasablanca(value:string|number|Date,locale='fr-MA',options:Intl.DateTimeFormatOptions={dateStyle:'medium',timeStyle:'short'}) {
  return new Intl.DateTimeFormat(locale,{...options,timeZone:'UTC'}).format(shiftedDate(value))
}
export function casablancaLocalTime(iso: string) {
  return shiftedDate(iso).toISOString().slice(0,16)
}
export function casablancaTimeToIso(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error('Date invalide.')
  const wall = new Date(`${local}:00Z`).getTime()
  if (!Number.isFinite(wall)||new Date(wall).toISOString().slice(0,16)!==local) throw new Error('Date invalide.')
  // Never silently choose either side of a historical overlap or clock gap.
  const candidates = [...new Set(zone.offsetSeconds)].map(offset=>wall-offset*1000).filter(time => casablancaLocalTime(new Date(time).toISOString()) === local)
  if (candidates.length !== 1) throw new Error('Cette heure est ambiguë ou inexistante lors du changement d’heure. Choisissez une autre heure.')
  return new Date(candidates[0]).toISOString()
}

// Datetime-local inputs represent agency wall time, never the device's timezone.
// Explicit offsets remain useful for server-side calculations and stored records.
export function rentalTimeToIso(value: string) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return casablancaTimeToIso(value)
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) throw new Error('Date invalide.')
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) throw new Error('Date invalide.')
  return date.toISOString()
}

export function rentalTimestamp(value: string) {
  try { return Date.parse(rentalTimeToIso(value)) } catch { return NaN }
}

export function rentalReturnBound(start: string, duration: number) {
  const time = rentalTimestamp(start)
  return Number.isFinite(time) ? casablancaLocalTime(new Date(time + duration).toISOString()) : ''
}

export function staffBookingPeriod(startLocal: string, endLocal: string, now = Date.now()) {
  if (!startLocal || !endLocal) return { valid:false, message:'' }
  try {
    const start = casablancaTimeToIso(startLocal), end = casablancaTimeToIso(endLocal)
    const duration = Date.parse(end) - Date.parse(start)
    if (duration <= 0) return { valid:false, message:'Le retour doit être après le départ.' }
    if (duration < MIN_RENTAL_MS) return { valid:false, message:'La durée minimum de location est de 3 jours complets.' }
    if (duration > MAX_RENTAL_MS) return { valid:false, message:'La durée maximum de location est de 90 jours.' }
    if (Date.parse(start) < now - 60_000) return { valid:false, message:'Le départ doit être dans le futur.' }
    return { valid:true, message:'', start, end }
  } catch (cause) {
    return { valid:false, message:cause instanceof Error ? cause.message : 'Date invalide.' }
  }
}
