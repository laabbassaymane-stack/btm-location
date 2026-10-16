import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAuditFilters, projectAuditEvent } from '../lib/audit-history'

test('owner audit filters are bounded and use inclusive Casablanca dates',()=>{
  const filters=parseAuditFilters(new URLSearchParams({category:'payments',actor:'10000000-0000-4000-8000-000000000001',reference:'btm-test1',from:'2026-10-03',to:'2026-10-03',cursor:'42'}))
  assert.equal(filters.reference,'BTM-TEST1')
  assert.equal(filters.fromIso,'2026-10-03T00:00:00.000Z')
  assert.equal(filters.toIso,'2026-10-04T00:00:00.000Z')
  assert.equal(filters.cursor,42)
  assert.throws(()=>parseAuditFilters(new URLSearchParams({category:'profiles'})),/Catégorie/)
  assert.throws(()=>parseAuditFilters(new URLSearchParams({reference:'TEST'})),/référence complète/)
  assert.throws(()=>parseAuditFilters(new URLSearchParams({from:'2026-10-04',to:'2026-10-03'})),/date de fin/)
})

test('owner audit projection exposes useful fields but no private snapshots',()=>{
  const event=projectAuditEvent({id:7,table_name:'reservations',action:'STAFF_AMEND',changed_at:'2026-10-03T15:00:00Z',
    old_data:{status:'confirmed',total_amount:300,public_token:'PRIVATE',checkout_payment_key:'PRIVATE',pickup_at:'2026-10-10T13:00:00Z'},
    new_data:{status:'confirmed',total_amount:330,public_token:'PRIVATE2',staff_creation_request:{private:true},pickup_at:'2026-10-10T14:00:00Z',amendmentReason:'TEST client asked for one hour later'}},'TEST Receptionist','BTM-TEST')
  assert.equal(event.action,'Réservation modifiée')
  assert.equal(event.reason,'TEST client asked for one hour later')
  assert.ok(event.changes.some(change=>change.label==='Total location'&&change.before==='300 DH'&&change.after==='330 DH'))
  assert.ok(event.changes.some(change=>change.label==='Départ'))
  const serialized=JSON.stringify(event)
  assert.doesNotMatch(serialized,/PRIVATE|checkout|staff_creation_request|public_token/)
  const returned=projectAuditEvent({id:8,table_name:'guarantee_entries',action:'INSERT',changed_at:'2026-10-03T15:00:00Z',old_data:null,new_data:{kind:'return',status:'completed',amount:2300,reason:'TEST restitution'}},'TEST Receptionist','BTM-TEST')
  assert.equal(returned.changes.find(change=>change.label==='Statut')?.after,'Effectuée')
})

test('owner audit distinguishes refund request, authorization, execution and cancelled authorization',()=>{
  const event=(status:string,oldStatus?:string,extra:Record<string,unknown>={})=>projectAuditEvent({id:9,table_name:'payment_adjustments',action:oldStatus?'UPDATE':'INSERT',changed_at:'2026-10-15T01:39:00Z',old_data:oldStatus?{kind:'refund',status:oldStatus}:null,new_data:{kind:'refund',workflow_version:2,status,reason:'TEST request',decision_reason:'TEST owner authorization',...extra}},'TEST Omar','BTM-TEST')
  assert.equal(event('pending').action,'Remboursement demandé')
  const authorized=event('authorized','pending')
  assert.equal(authorized.action,'Remboursement autorisé — à exécuter')
  assert.equal(authorized.changes.find(change=>change.label==='Statut')?.after,'Autorisé — à exécuter')
  assert.equal(authorized.reason,'TEST owner authorization')
  const executed=event('approved','authorized',{executed_at:'2026-10-15T01:39:00Z',execution_reason:'TEST actual repayment proof',refund_method:'bank_transfer',external_reference:'TEST EXECUTION',public_token:'SECRET',checkout_payment_key:'SECRET',request_key:'SECRET'})
  assert.equal(executed.action,'Remboursement enregistré')
  assert.equal(executed.actor,'TEST Omar')
  assert.equal(executed.reason,'TEST actual repayment proof')
  assert.deepEqual(executed.changes.find(change=>change.label==='Statut'),{label:'Statut',before:'Autorisé — à exécuter',after:'Remboursement enregistré'})
  assert.ok(executed.changes.some(change=>change.label==='Restitution enregistrée le'&&change.after!=='—'))
  assert.equal(executed.changes.find(change=>change.label==='Mode de restitution')?.after,'Virement bancaire')
  assert.equal(executed.changes.find(change=>change.label==='Preuve / motif de restitution')?.after,'TEST actual repayment proof')
  assert.doesNotMatch(JSON.stringify(executed),/SECRET|public_token|request_key|checkout_payment_key/)
  assert.equal(event('rejected','authorized').action,'Autorisation de remboursement annulée')
  assert.equal(event('rejected','pending').action,'Remboursement refusé')
  assert.equal(event('approved','pending',{workflow_version:1}).action,'Remboursement enregistré — ancien circuit')
})

test('owner audit keeps accounting corrections distinct from refunds and uses legacy reason fallback',()=>{
  for(const [status,label] of [['pending','Correction comptable demandée'],['approved','Correction comptable approuvée'],['rejected','Correction comptable refusée']]){
    const projected=projectAuditEvent({id:10,table_name:'payment_adjustments',action:'UPDATE',changed_at:'2026-10-15T01:39:00Z',old_data:{kind:'correction',status:'pending'},new_data:{kind:'correction',status,decision_reason:'TEST accounting only'}},'TEST owner','BTM-TEST')
    assert.equal(projected.action,label)
    assert.equal(projected.reason,'TEST accounting only')
  }
  const legacy=projectAuditEvent({id:11,table_name:'payment_adjustments',action:'UPDATE',changed_at:'2026-10-15T01:39:00Z',old_data:{status:'pending'},new_data:{kind:'refund',status:'approved',reason:'TEST legacy reason'}},'TEST owner','BTM-TEST')
  assert.equal(legacy.reason,'TEST legacy reason')
  const correctionPayment=projectAuditEvent({id:12,table_name:'payments',action:'INSERT',changed_at:'2026-10-15T01:39:00Z',old_data:null,new_data:{direction:'refund',status:'completed',amount:10,metadata:{adjustmentKind:'correction',private:'SECRET'}}},'TEST owner','BTM-TEST')
  assert.equal(correctionPayment.action,'Correction comptable enregistrée — sans sortie d’argent')
  assert.equal(correctionPayment.changes.find(change=>change.label==='Sens du paiement')?.after,'Correction comptable — sans sortie d’argent')
  assert.equal(correctionPayment.changes.find(change=>change.label==='Statut')?.after,'Correction enregistrée')
  assert.doesNotMatch(JSON.stringify(correctionPayment),/SECRET|metadata/)
  const refundPayment=projectAuditEvent({id:13,table_name:'payments',action:'INSERT',changed_at:'2026-10-15T01:39:00Z',old_data:null,new_data:{direction:'refund',status:'completed',metadata:{adjustmentKind:'refund'}}},'TEST Omar','BTM-TEST')
  assert.equal(refundPayment.action,'Remboursement de location enregistré')
  assert.equal(refundPayment.changes.find(change=>change.label==='Statut')?.after,'Restitution enregistrée')
})
