import test from 'node:test'
import assert from 'node:assert/strict'
import { parseStaffBooking, staffBookingQuote } from '../lib/staff-booking'
import { casablancaLocalTime, casablancaTimeToIso, staffBookingPeriod } from '../lib/casablanca-time'
import { defaultSiteContent } from '../lib/site-content'
import { dateTime } from '../lib/admin-types'

const start = Date.now() + 10 * 86400000

test('staff date feedback distinguishes invalid duration from vehicle availability',()=>{
  const now=Date.parse('2026-10-01T12:00:00Z')
  assert.equal(staffBookingPeriod('','',now).message,'')
  assert.match(staffBookingPeriod('2026-10-03T17:08','2026-10-05T17:08',now).message,/minimum.*3 jours complets/)
  assert.equal(staffBookingPeriod('2026-10-03T17:08','2026-10-06T17:07',now).valid,false)
  assert.equal(staffBookingPeriod('2026-10-03T17:08','2026-10-06T17:08',now).valid,true)
  assert.match(staffBookingPeriod('2026-10-03T17:08','2026-10-03T17:08',now).message,/après/)
  assert.match(staffBookingPeriod('2026-10-03T17:08','2027-01-03T17:08',now).message,/maximum/)
  assert.match(staffBookingPeriod('2026-09-01T17:08','2026-09-05T17:08',now).message,/futur/)
})
const input = () => ({requestKey:'10000000-0000-0000-0000-000000000001',vehicleId:'20000000-0000-0000-0000-000000000001',
  channel:'phone',initialStatus:'confirmed',customerId:'',customer:{name:'Test Client',phone:'0600000000',email:''},
  pickupAt:new Date(start).toISOString(),returnAt:new Date(start+3*86400000).toISOString(),
  pickupLocation:'agency',returnLocation:'agency',deliveryAddress:'',flightNumber:'',paymentMode:'deposit',notes:'',optionIds:[]})
test('staff booking rejects short rentals, unknown channels and invalid customer details',()=>{
  assert.equal(parseStaffBooking(input()).channel,'phone')
  assert.throws(()=>parseStaffBooking({...input(),returnAt:new Date(start+3*86400000-1).toISOString()}),/3 et 90/)
  assert.throws(()=>parseStaffBooking({...input(),channel:'website'}),/Choix/)
  assert.throws(()=>parseStaffBooking({...input(),customer:{name:'x',phone:'1',email:''}}),/Vérifiez/)
  assert.throws(()=>parseStaffBooking({...input(),pickupAt:'2026-10-30T12:00'}),/fuseau/)
  assert.throws(()=>parseStaffBooking({...input(),optionIds:[1]}),/Options/)
})
test('staff price is recalculated from operational rates, published fees and options',()=>{
  const parsed=parseStaffBooking(input())
  const content={...defaultSiteContent,discountTiers:[{minDays:3,percent:10}]}
  const result=staffBookingQuote(parsed,{daily_rate:100,security_deposit:1000},content)
  assert.equal(result.baseAmountDh,300);assert.equal(result.discountDh,30);assert.equal(result.totalAmountDh,270)
  assert.equal(result.requiredAdvanceDh,81);assert.equal(result.securityDepositDh,1000)
  assert.equal(result.checkoutMethod,'pay_later')
  assert.throws(()=>staffBookingQuote({...parsed,optionIds:['forged']},{daily_rate:100,security_deposit:0},content),/Option/)
  assert.throws(()=>staffBookingQuote({...parsed,pickupLocation:'delivery'},{daily_rate:100,security_deposit:0},content),/adresse/)
  assert.equal(staffBookingQuote({...parsed,paymentMode:'full'},{daily_rate:100,security_deposit:0},content).requiredAdvanceDh,270)
})
test('Casablanca input conversion is independent of the browser timezone',()=>{
  assert.equal(casablancaTimeToIso('2026-10-20T12:00'),'2026-10-20T12:00:00.000Z')
  assert.equal(casablancaLocalTime('2026-10-20T11:00:00Z'),'2026-10-20T11:00')
  assert.throws(()=>casablancaTimeToIso('2026-02-30T12:00'),/heure|Date/)
  assert.throws(()=>casablancaTimeToIso(''),/Date/)
})

test('management displays booking times in Casablanca regardless of device timezone',()=>{
  const previous = process.env.TZ
  try {
    for (const zone of ['Europe/Paris','America/New_York','UTC']) {
      process.env.TZ = zone
      const instant = casablancaTimeToIso('2026-10-03T17:08')
      assert.match(dateTime(instant), /17:08/, zone)
      assert.match(dateTime(casablancaTimeToIso('2026-10-03T00:08')), /3 oct\. 2026, 00:08/, zone)
    }
    assert.equal(dateTime(''), '—')
    assert.equal(dateTime('invalid'), '—')
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
})
