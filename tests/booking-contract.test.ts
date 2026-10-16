import assert from 'node:assert/strict'
import { test } from 'node:test'
import { estimate, MIN_RENTAL_DAYS, MIN_RENTAL_MS, rentalDays, validateTrip } from '../lib/rental'
import { mapPublicVehicle, type PublicVehicleRow } from '../lib/public-vehicle'
import { agencyPaymentResult, checkoutMethodEnabled, type ReservationCheckout } from '../lib/payment-service'
import type { Vehicle } from '../lib/site-data'

const future = new Date(Date.now() + 10 * 86_400_000)
const at = (offsetMs:number) => new Date(future.getTime() + offsetMs).toISOString()

test('the minimum rental duration is intentionally three complete days', () => {
  assert.equal(MIN_RENTAL_DAYS, 3)
  assert.equal(MIN_RENTAL_MS, 3 * 86_400_000)
  assert.equal(validateTrip({start:at(0),end:at(MIN_RENTAL_MS - 1),pickup:'agency',dropoff:'agency',address:''}), 'errMinDays')
  assert.equal(validateTrip({start:at(0),end:at(MIN_RENTAL_MS),pickup:'agency',dropoff:'agency',address:''}), null)
})

test('started 24-hour periods round up when calculating rental days', () => {
  assert.equal(rentalDays(at(0), at(3 * 86_400_000)), 3)
  assert.equal(rentalDays(at(0), at(3 * 86_400_000 + 1)), 4)
})

test('pricing uses the live vehicle rate supplied by the catalogue', () => {
  const vehicle:Vehicle = {
    slug:'contract-car',brand:'Test',model:'Contract',category:'SUV',
    transmission:'Automatique',fuel:'Hybride',seats:5,doors:5,luggage:3,
    airConditioning:true,price:777,deposit:4000,includedKm:200,extraKm:2,
    image:'/icon.svg',gallery:['/icon.svg'],
    description:{fr:'',en:'',ar:''},conditions:{fr:'',en:'',ar:''},
  }
  const result=estimate(vehicle,{start:at(0),end:at(MIN_RENTAL_MS),pickup:'agency',dropoff:'agency',address:''},[])
  assert.equal(result.days,3)
  assert.equal(result.base,2331)
  assert.equal(result.total,2331)
})

test('Supabase vehicle rows map their current status-independent public price and details', () => {
  const row:PublicVehicleRow = {
    slug:'dacia-test',brand:'Dacia',model:'Test',category:'SUV',transmission:'manual',fuel:'diesel',
    seats:5,doors:5,luggage:3,air_conditioning:true,daily_rate:615,security_deposit:4200,
    included_km:250,extra_km_rate:3,image_url:'/fleet/test.png',description_fr:'FR',description_en:'EN',
    description_ar:'AR',conditions_fr:'CFR',conditions_en:'CEN',conditions_ar:'CAR',
  }
  const vehicle=mapPublicVehicle(row)
  assert.equal(vehicle.price,615)
  assert.equal(vehicle.deposit,4200)
  assert.equal(vehicle.transmission,'Manuelle')
  assert.equal(vehicle.fuel,'Diesel')
})

test('agency payment is active without creating a simulated payment',()=>{
  const checkout:ReservationCheckout={
    reservationId:'11111111-1111-1111-1111-111111111111',
    publicToken:'22222222-2222-2222-2222-222222222222',
    reference:'BTM-AGENCY',holdExpiresAt:at(60_000),paymentAttemptKey:'agency-attempt-key',
    checkoutMethod:'pay_later',payment:{mode:'deposit',amountDh:300,currency:'MAD'},
  }
  assert.equal(checkoutMethodEnabled('pay_later'),true)
  assert.equal(checkoutMethodEnabled('online'),false)
  assert.deepEqual(agencyPaymentResult(checkout),{status:'pending',simulated:false,paidAmount:0,reference:'BTM-AGENCY'})
})
