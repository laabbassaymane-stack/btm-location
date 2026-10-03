import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAuditFilters, projectAuditEvent } from '../lib/audit-history'

test('owner audit filters are bounded and use inclusive Casablanca dates',()=>{
  const filters=parseAuditFilters(new URLSearchParams({category:'payments',actor:'10000000-0000-4000-8000-000000000001',reference:'btm-test1',from:'2026-10-03',to:'2026-10-03',cursor:'42'}))
  assert.equal(filters.reference,'BTM-TEST1')
  assert.equal(filters.fromIso,'2026-10-02T23:00:00.000Z')
  assert.equal(filters.toIso,'2026-10-03T23:00:00.000Z')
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
