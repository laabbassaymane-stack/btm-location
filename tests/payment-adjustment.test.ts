import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePaymentAdjustment } from '../lib/payment-adjustment'

const request=()=>({action:'request',requestKey:'10000000-0000-4000-8000-000000000001',paymentId:'20000000-0000-4000-8000-000000000001',kind:'refund',amountDh:25,reason:'TEST remboursement demandé',evidence:'TEST-REFUND-001',refundMethod:'transfer',reference:'BANK-REFUND-001'})
test('payment adjustment requests distinguish refunds from accounting corrections',()=>{
  const refund=parsePaymentAdjustment(request()),correction=parsePaymentAdjustment({...request(),kind:'correction',refundMethod:'',reference:''})
  assert.equal(refund.action,'request');if(refund.action==='request')assert.equal(refund.kind,'refund')
  assert.equal(correction.action,'request');if(correction.action==='request')assert.equal(correction.kind,'correction')
  assert.throws(()=>parsePaymentAdjustment({...request(),kind:'correction'}),/correction comptable/)
  assert.throws(()=>parsePaymentAdjustment({...request(),refundMethod:'transfer',reference:''}),/référence/)
  assert.throws(()=>parsePaymentAdjustment({...request(),amountDh:25.001}),/montant/)
})
test('only an explicitly confirmed owner decision can approve',()=>{
  const decision={action:'approve',id:'30000000-0000-4000-8000-000000000001',reason:'TEST vérification propriétaire',confirmed:true}
  assert.equal(parsePaymentAdjustment(decision).action,'approve')
  assert.throws(()=>parsePaymentAdjustment({...decision,confirmed:false}),/Confirmez/)
  assert.equal(parsePaymentAdjustment({...decision,action:'reject',confirmed:false}).action,'reject')
})
