import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clientDateBounds, clientDateLabel, clientTripInstants, estimateClientTrip, validateClientTrip } from '../components/client/trip-time'
import { initialTrip } from '../lib/rental'
import { defaultSiteContent } from '../lib/site-content'

test('public Casablanca form conversion and labels are independent of the device timezone', () => {
  const original = process.env.TZ
  try {
    for (const zone of ['UTC', 'America/New_York', 'Asia/Tokyo', 'Africa/Casablanca']) {
      process.env.TZ = zone
      const trip = { ...initialTrip, start: '2030-05-01T10:00', end: '2030-05-04T10:00' }
      const iso = clientTripInstants(trip)
      assert.equal(iso.start, '2030-05-01T09:00:00.000Z')
      assert.equal(iso.end, '2030-05-04T09:00:00.000Z')
      assert.equal(validateClientTrip(trip), null)
      assert.match(clientDateLabel(trip.start, 'en'), /10:00/)
      assert.deepEqual(clientDateBounds(trip.start), { min: '2030-05-04T10:00', max: '2030-07-30T10:00' })
    }
  } finally { if (original === undefined) delete process.env.TZ; else process.env.TZ = original }
})

test('public period accepts exactly 90 days and rejects one extra minute before availability or POST', () => {
  const trip = { ...initialTrip, start: '2030-05-01T10:00', end: '2030-07-30T10:00' }
  assert.equal(validateClientTrip(trip), null)
  assert.equal(validateClientTrip({ ...trip, end: '2030-07-30T10:01' }), 'clientErrMaxDays')
  assert.equal(validateClientTrip({ ...trip, end: '2030-08-01T10:00' }), 'clientErrMaxDays')
  assert.equal(estimateClientTrip(defaultSiteContent.vehicles[0], { ...trip, end: '2030-08-01T10:00' }, []), null)
})

test('minimum and maximum durations use elapsed time across Casablanca clock changes', () => {
  // Morocco resumes UTC+1 on 22 March 2026; 10:00 to 10:00 is only 71h.
  const before = Date.now
  Date.now = () => Date.parse('2026-03-01T00:00:00Z')
  try {
    const trip = { ...initialTrip, start: '2026-03-20T10:00', end: '2026-03-23T10:00' }
    assert.equal(validateClientTrip(trip), 'errMinDays')
    assert.equal(clientDateBounds(trip.start).min, '2026-03-23T11:00')
    assert.equal(validateClientTrip({ ...trip, end: '2026-03-23T11:00' }), null)
    assert.equal(estimateClientTrip(defaultSiteContent.vehicles[0], { ...trip, end: '2026-03-23T11:00' }, [])?.days, 3)
    assert.equal(validateClientTrip({ ...trip, start: '2026-03-22T02:30' }), 'clientErrClockTime')
    assert.equal(validateClientTrip({ ...trip, start: '2026-02-15T02:30' }), 'clientErrClockTime')
  } finally { Date.now = before }
})
