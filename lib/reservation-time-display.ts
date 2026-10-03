import { dateTime } from './admin-types'
import { casablancaLocalTime } from './casablanca-time'

// Call on the server. Browsers with older Morocco timezone rules must render
// these strings verbatim, not recalculate the offset from the stored instant.
export function reservationTimeDisplay(startAt: string, endAt: string) {
  const day = (value: string) => Number.isFinite(Date.parse(value))
    ? casablancaLocalTime(value).slice(0, 10) : ''
  return {
    startLabel: dateTime(startAt), endLabel: dateTime(endAt),
    startDay: day(startAt), endDay: day(endAt),
  }
}
