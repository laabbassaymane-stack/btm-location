import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseManualPayment } from '../lib/manual-payment'
const input={reservationId:'43000000-0000-4000-8000-000000000001',requestKey:'53000000-0000-4000-8000-000000000001',amountDh:100,method:'cash',confirmed:true}
test('manual collections reject online, fractional cents and missing attempt identity',()=>{
  assert.throws(()=>parseManualPayment({...input,method:'online'}))
  assert.throws(()=>parseManualPayment({...input,amountDh:1.001}))
  assert.throws(()=>parseManualPayment({...input,requestKey:undefined}))
  assert.throws(()=>parseManualPayment({...input,amountDh:'100'}))
})
test('transfers and terminal collections require references; cash does not',()=>{
  for(const confirmed of [undefined,false,'true',1])assert.throws(()=>parseManualPayment({...input,confirmed}),/Confirmez/)
  assert.equal(parseManualPayment(input).reference,'')
  assert.throws(()=>parseManualPayment({...input,method:'transfer'}))
  assert.throws(()=>parseManualPayment({...input,method:'terminal'}))
  assert.equal(parseManualPayment({...input,method:'transfer',reference:' BANK-123 '}).reference,'BANK-123')
})
