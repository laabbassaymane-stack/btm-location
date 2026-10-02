import { MIN_RENTAL_MS } from './rental'

const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone:'Africa/Casablanca', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hourCycle:'h23',
})
export function casablancaLocalTime(iso: string) {
  const parts = formatter.formatToParts(new Date(iso))
  const value = (name: string) => parts.find(part => part.type === name)!.value
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`
}
export function casablancaTimeToIso(local: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) throw new Error('Date invalide.')
  const wall = new Date(`${local}:00Z`).getTime()
  if (!Number.isFinite(wall)) throw new Error('Date invalide.')
  // Modern Morocco alternates between UTC and UTC+1. Reject nonexistent or
  // ambiguous clock-change times rather than silently choosing an instant.
  const candidates = [wall,wall - 3_600_000].filter(time => casablancaLocalTime(new Date(time).toISOString()) === local)
  if (candidates.length !== 1) throw new Error('Cette heure est ambiguë ou inexistante lors du changement d’heure. Choisissez une autre heure.')
  return new Date(candidates[0]).toISOString()
}

export function staffBookingPeriod(startLocal: string, endLocal: string, now = Date.now()) {
  if (!startLocal || !endLocal) return { valid:false, message:'' }
  try {
    const start = casablancaTimeToIso(startLocal), end = casablancaTimeToIso(endLocal)
    const duration = Date.parse(end) - Date.parse(start)
    if (duration <= 0) return { valid:false, message:'Le retour doit être après le départ.' }
    if (duration < MIN_RENTAL_MS) return { valid:false, message:'La durée minimum de location est de 3 jours complets.' }
    if (duration > 90 * 86_400_000) return { valid:false, message:'La durée maximum de location est de 90 jours.' }
    if (Date.parse(start) < now - 60_000) return { valid:false, message:'Le départ doit être dans le futur.' }
    return { valid:true, message:'', start, end }
  } catch (cause) {
    return { valid:false, message:cause instanceof Error ? cause.message : 'Date invalide.' }
  }
}
