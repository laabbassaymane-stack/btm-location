import test from 'node:test'
import assert from 'node:assert/strict'
import { amendmentBlocked, amendmentVehicleError, canonicalJson, parseAmendment } from '../lib/reservation-amendment'

test('amendments require a reason, valid dates, identity and optimistic version; ignore privileged fields',()=>{
  const start=Date.now()+10*86400000
  const input={requestKey:'10000000-0000-4000-8000-000000000001',reservationId:'20000000-0000-4000-8000-000000000001',vehicleId:'30000000-0000-4000-8000-000000000001',expectedUpdatedAt:new Date().toISOString(),reason:'Customer requested extension',pickupAt:new Date(start).toISOString(),returnAt:new Date(start+4*86400000).toISOString(),pickupLocation:'agency',returnLocation:'agency',deliveryAddress:'',flightNumber:'',optionIds:[]}
  assert.equal(parseAmendment(input).reason,input.reason)
  assert.throws(()=>parseAmendment({...input,reason:' '}),/motif/)
  assert.throws(()=>parseAmendment({...input,returnAt:new Date(start+2*86400000).toISOString()}),/3 et 90/)
  assert.throws(()=>parseAmendment({...input,expectedUpdatedAt:'bad'}),/Dossier/)
  assert.equal('status' in parseAmendment({...input,status:'confirmed',totalAmount:1,customerId:'forged'}),false)
  assert.equal(canonicalJson({b:2,a:1}),canonicalJson({a:1,b:2}))
})
test('only pre-departure requests and confirmations without a prepared contract can be amended',()=>{
  const future=new Date(Date.now()+86400000).toISOString()
  assert.equal(amendmentBlocked({status:'pending',pickup_at:future}),'')
  assert.equal(amendmentBlocked({status:'confirmed',pickup_at:future}),'')
  for(const status of ['cancelled','in_progress','completed'])assert.ok(amendmentBlocked({status,pickup_at:future}))
  assert.match(amendmentBlocked({status:'confirmed',pickup_at:future,contract_prepared_at:future}),/avenant/)
  assert.match(amendmentBlocked({status:'pending',pickup_at:'2000-01-01T12:00:00Z'}),/départ/)
})
test('ordinary amendments keep the booked vehicle; replacement requires a separate process',()=>{
  assert.equal(amendmentVehicleError('original','original'),'')
  assert.match(amendmentVehicleError('original','replacement'),/séparément.*accord du client/)
})
