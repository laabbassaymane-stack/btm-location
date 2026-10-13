import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkReservationReadiness} from '../lib/reservation-readiness'
import type {Operation} from '../lib/operations'

const id='11111111-1111-4111-8111-111111111111'
const inspection=(phase='Départ',status='Validé'):Operation=>({
  id:'inspection',kind:'inspection',revision:2,createdAt:'',updatedAt:'',createdBy:'staff',
  data:{reservationId:id,phase,status,clientApproved:true},signature:'verified-test-signature',
})
test('handover requires a signed contract as well as a validated departure',()=>{
  assert.throws(()=>checkReservationReadiness(id,'confirmed','in_progress',[inspection()],[]),/contrat/)
  assert.throws(()=>checkReservationReadiness(id,'confirmed','in_progress',[],[id]),/départ/)
  assert.throws(()=>checkReservationReadiness(id,'confirmed','in_progress',[inspection('Départ','Brouillon')],[id]),/départ/)
  assert.doesNotThrow(()=>checkReservationReadiness(id,'confirmed','in_progress',[inspection()],[id]))
})
test('another booking, a return, absent consent or absent signature cannot satisfy departure readiness',()=>{
  for(const record of [inspection('Retour'),{...inspection(),data:{...inspection().data,reservationId:'other'}},
    {...inspection(),data:{...inspection().data,clientApproved:false}},{...inspection(),signature:undefined}]) {
    assert.throws(()=>checkReservationReadiness(id,'confirmed','in_progress',[record],[id]),/départ/)
  }
})
test('completion requires a validated return, not merely a departure or return draft',()=>{
  for(const records of [[],[inspection()],[inspection('Retour','Brouillon')]]) {
    assert.throws(()=>checkReservationReadiness(id,'in_progress','completed',records,[]),/retour/)
  }
  assert.doesNotThrow(()=>checkReservationReadiness(id,'in_progress','completed',[inspection('Retour')],[]))
})
test('confirmation, cancellation, notes and idempotent status updates preserve existing behavior',()=>{
  for(const [current,target] of [['pending','confirmed'],['confirmed','cancelled'],['in_progress','in_progress'],['completed','completed']]) {
    assert.doesNotThrow(()=>checkReservationReadiness(id,current,target,[],[]))
  }
})
