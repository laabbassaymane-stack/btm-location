import test from 'node:test'
import assert from 'node:assert/strict'
import { reservationTimeDisplay } from '../lib/reservation-time-display'

test('server booking labels preserve instants and Casablanca calendar dates', () => {
  const start = '2026-10-03T23:09:00Z', end = '2026-10-09T18:09:00Z'
  const display = reservationTimeDisplay(start, end)
  assert.equal(display.startDay, '2026-10-03')
  assert.equal(display.endDay, '2026-10-09')
  assert.match(display.startLabel, /3 oct\. 2026, 23:09/)
  assert.match(display.endLabel, /18:09/)
  assert.equal(start, '2026-10-03T23:09:00Z')
})

test('server labels follow the Ramadan offset rather than adding a fixed hour', () => {
  assert.match(reservationTimeDisplay('2026-02-20T12:00:00Z', '2026-02-23T12:00:00Z').startLabel, /12:00/)
  assert.equal(reservationTimeDisplay('', 'invalid').startLabel, '—')
  assert.equal(reservationTimeDisplay('', 'invalid').endDay, '')
})
