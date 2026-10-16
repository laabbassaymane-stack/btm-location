import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePaymentAdjustment } from '../lib/payment-adjustment'

const request=()=>({action:'request',requestKey:'10000000-0000-4000-8000-000000000001',paymentId:'20000000-0000-4000-8000-000000000001',kind:'refund',amountDh:25,reason:'TEST remboursement demandé',evidence:'TEST-REFUND-001'})
test('payment adjustment requests distinguish refunds from accounting corrections',()=>{
  const refund=parsePaymentAdjustment(request()),correction=parsePaymentAdjustment({...request(),kind:'correction',refundMethod:'',reference:''})
  assert.equal(refund.action,'request');if(refund.action==='request')assert.equal(refund.kind,'refund')
  assert.equal(correction.action,'request');if(correction.action==='request')assert.equal(correction.kind,'correction')
  assert.throws(()=>parsePaymentAdjustment({...request(),kind:'correction',refundMethod:'cash'}),/correction comptable/)
  assert.throws(()=>parsePaymentAdjustment({...request(),refundMethod:'transfer',reference:'BANK-REFUND-001'}),/autorisation/)
  assert.throws(()=>parsePaymentAdjustment({...request(),amountDh:25.001}),/montant/)
})
test('refund execution is separately and explicitly confirmed with a real method/reference',()=>{
 const input={action:'execute',id:'30000000-0000-4000-8000-000000000001',reason:'TEST bank execution proof',confirmed:true,refundMethod:'transfer',reference:'TEST-BANK-001'}
 assert.equal(parsePaymentAdjustment(input).action,'execute')
 for(const confirmed of [undefined,false,'true',1])assert.throws(()=>parsePaymentAdjustment({...input,confirmed}),/Confirmez/)
 assert.throws(()=>parsePaymentAdjustment({...input,reference:''}),/référence/)
 assert.throws(()=>parsePaymentAdjustment({...input,refundMethod:'online'}),/Mode/)
})
test('only an explicitly confirmed owner decision can approve',()=>{
  const decision={action:'approve',id:'30000000-0000-4000-8000-000000000001',reason:'TEST vérification propriétaire',confirmed:true}
  assert.equal(parsePaymentAdjustment(decision).action,'approve')
  assert.throws(()=>parsePaymentAdjustment({...decision,confirmed:false}),/Confirmez/)
  assert.equal(parsePaymentAdjustment({...decision,action:'reject',confirmed:false}).action,'reject')
})
