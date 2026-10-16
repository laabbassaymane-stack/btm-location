import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverPrefill,expenseFleetVehicle,remainingAmountInput} from '../lib/practical-prefill'
import type {OperationsCatalog} from '../lib/operations'
test('amount suggestions subtract completed and pending amounts without implying receipt',()=>{
 assert.equal(remainingAmountInput(1170,0,0),'1170.00')
 assert.equal(remainingAmountInput(1170,200,300),'670.00')
 assert.equal(remainingAmountInput(3000,500,1000),'1500.00')
 assert.equal(remainingAmountInput(100,100,0),'')
 assert.equal(remainingAmountInput(100,50,100),'')
 assert.equal(remainingAmountInput(0.3,0.1,0),'0.20')
 assert.equal(remainingAmountInput(NaN,0,0),'')
})
test('linked expenses reuse only fleet allocation, not the freed vehicle of an outside-car rental',()=>{
 const r={vehicle_id:'fleet',partner_operation_id:null} as OperationsCatalog['reservations'][number]
 assert.equal(expenseFleetVehicle(r),'fleet')
 assert.equal(expenseFleetVehicle({...r,partner_operation_id:'outside'}),'')
})
test('returning-driver prefill fills blanks only and excludes all unrelated contract data',()=>{
 const reused=driverPrefill({driverLicense:'NEW',driverAddress:'   '},{driverLicense:'OLD',driverAddress:'Casablanca',driverIdentity:'TEST-ID',secondName:'OTHER',fuel:'4/4',insurance:true,insuranceExcess:'9999',partnerAgency:'PRIVATE',departureKm:'100',advance1:'500'})
 assert.deepEqual(reused,{driverAddress:'Casablanca',driverIdentity:'TEST-ID'})
 assert.deepEqual(driverPrefill({},{}),{})
})
