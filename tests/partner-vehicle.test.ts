import {test} from 'node:test'
import assert from 'node:assert/strict'
import {partnerPublicVehicle,partnerVehicleKey} from '../lib/partner-vehicle'
test('partner plates identify the same car despite case and common separators',()=>{
 assert.equal(partnerVehicleKey(' 999-a /6 '),partnerVehicleKey('999 A-6'))
})
test('actual vehicle projection contains no supplier or authorization data',()=>{
 assert.deepEqual(partnerPublicVehicle({vehicleName:'Clio',registration:'999-A-6',insuranceExcess:5000,partnerAgency:'Private',authorization:'Secret'}),{vehicleName:'Clio',registration:'999-A-6',insuranceExcess:'5000'})
 assert.equal(partnerPublicVehicle(null),null)
})
