import test from 'node:test'
import assert from 'node:assert/strict'
import {paymentReceiptNotice,receiptVehicleLabel} from '../lib/receipt-document'

test('receipt prefers the frozen assigned partner vehicle',()=>{
  const current={actual_vehicle:{vehicleName:'Renault Clio TEST',registration:'TEST-PART-001'},vehicle:{brand:'Dacia',model:'Logan'}}
  const snapshot={vehicle:{brand:'Dacia',model:'Logan'},actual_vehicle:{vehicleName:'Renault Clio TEST',registration:'TEST-PART-001'}}
  assert.equal(receiptVehicleLabel(snapshot,current),'Renault Clio TEST')
})

test('legacy receipt uses the current assigned vehicle before the original fleet vehicle',()=>{
  assert.equal(receiptVehicleLabel({vehicle:{brand:'Dacia',model:'Logan'}},{actual_vehicle:{vehicleName:'Renault Clio TEST',registration:'TEST-PART-001'}}),'Renault Clio TEST')
})

test('receipt status message reflects the real workflow state',()=>{
  assert.deepEqual(paymentReceiptNotice('completed'),['Ce document confirme le paiement.','La location est terminée.'])
  assert.deepEqual(paymentReceiptNotice('confirmed'),['Ce document confirme le paiement.','La réservation est confirmée.'])
  assert.match(paymentReceiptNotice('pending')[1],/soumise à la confirmation/)
})
