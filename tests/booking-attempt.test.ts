import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bookingAttempt} from '../lib/booking-attempt'
test('unchanged retries keep one booking identity; edited requests get a new identity',()=>{
 let sequence=0
 const key=()=>String(++sequence),first=bookingAttempt(null,'first',key)
 assert.equal(bookingAttempt(first,'first',key),first)
 assert.equal(sequence,1)
 const second=bookingAttempt(first,'edited',key)
 assert.equal(second.key,'2');assert.equal(bookingAttempt(second,'edited',key),second)
})
