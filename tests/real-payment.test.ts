import assert from 'node:assert/strict'
import test from 'node:test'
import {isRealPayment} from '../lib/real-payment'
test('historical provider, metadata and reference simulation markers never count as funds',()=>{
 for(const row of [{provider:'demo'},{provider:' DEMO '},{metadata:{simulated:true}},{metadata:{simulated:' true '}},{metadata:{simulated:1}},{external_reference:'DEMO-LEGACY'},{external_reference:' demo-legacy '},{isDemo:true},{simulated:true}])assert.equal(isRealPayment(row),false)
 for(const row of [{provider:null},{provider:'manual'},{provider:'bank',metadata:{simulated:false}},{external_reference:'BANK-VERIFIED-TEST'}])assert.equal(isRealPayment(row),true)
})
