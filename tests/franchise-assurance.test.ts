import test from 'node:test'
import assert from 'node:assert/strict'
import { parseGuaranteeInput, guaranteeTotals } from '../lib/franchise-assurance'
const base={reservationId:'20000000-0000-4000-8000-000000000001',requestKey:'10000000-0000-4000-8000-000000000001',action:'collect',amountDh:100,method:'cash',reason:'TEST received',reference:'',evidence:'',confirmed:true}
test('franchise assurance accepts only bounded, explicit operations',()=>{
  for(const confirmed of [undefined,false,'true',1])assert.throws(()=>parseGuaranteeInput({...base,confirmed}),/Confirmez/)
  assert.equal(parseGuaranteeInput(base).amountDh,100)
  for(const patch of [{amountDh:0},{amountDh:-1},{amountDh:1.001},{amountDh:Infinity},{action:'delete'},{reason:' '},{method:'online'},{method:'transfer',reference:''},{action:'return',method:'terminal'}])assert.throws(()=>parseGuaranteeInput({...base,...patch}))
  assert.throws(()=>parseGuaranteeInput({...base,action:'request_deduction'}),/constat/)
  assert.throws(()=>parseGuaranteeInput({...base,action:'verify'}),/cible/)
  const input=parseGuaranteeInput({...base,franchiseAmount:1,status:'completed'})
  assert.equal('franchiseAmount' in input,false)
  assert.equal('status' in input,false)
})
test('pending, refused and returned guarantee funds never count toward held funds',()=>{
  const rows=[{kind:'collection' as const,status:'completed' as const,amount:100},{kind:'collection' as const,status:'pending' as const,amount:200},{kind:'collection' as const,status:'failed' as const,amount:50}]
  assert.equal(guaranteeTotals(300,rows,[]).heldDh,100)
  assert.equal(guaranteeTotals(300,rows,[]).pendingDh,200)
  const totals=guaranteeTotals(100,[...rows,{kind:'deduction',status:'completed',amount:20},{kind:'return',status:'completed',amount:80}],[])
  assert.equal(totals.heldDh,0)
  assert.equal(totals.status,'Clôturée avec retenue')
  assert.equal(guaranteeTotals(0,[],[]).status,'Montant à configurer')
})
