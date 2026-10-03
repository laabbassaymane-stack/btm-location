import test from 'node:test'
import assert from 'node:assert/strict'
import { administrativeArchiveFilename, createAdministrativeArchive, projectAdministrativeAudit, projectAdministrativeRow, readAdministrativeBatches } from '../lib/admin-archive'

test('administrative rows use allowlists and exclude secrets and identity documents',()=>{
  const reservation=projectAdministrativeRow('reservations',{id:'r1',booking_reference:'BTM-1',public_token:'secret',checkout_payment_key:'secret',staff_creation_key:'secret',total_amount:900})
  assert.deepEqual(reservation,{id:'r1',booking_reference:'BTM-1',total_amount:900})
  const customer=projectAdministrativeRow('customers',{id:'c1',full_name:'Client',phone:'0600',national_id_number:'secret-id',driving_license_number:'secret-license'})
  assert.deepEqual(customer,{id:'c1',full_name:'Client',phone:'0600'})
  const payment=projectAdministrativeRow('payments',{id:'p1',reservation_id:'r1',amount:900,idempotency_key:'secret',staff_request_key:'secret',receipt_snapshot:{private:true},metadata:{private:true}})
  assert.deepEqual(payment,{id:'p1',reservation_id:'r1',amount:900})
})

test('audit snapshots are filtered through the corresponding allowlist',()=>{
  const row=projectAdministrativeAudit({id:4,table_name:'reservations',record_id:'r1',action:'UPDATE',changed_at:'2026-10-03T10:00:00Z',changed_by:'owner',old_data:{status:'confirmed',public_token:'old-secret'},new_data:{status:'in_progress',public_token:'new-secret'}})
  assert.deepEqual(row.old_data,{status:'confirmed'})
  assert.deepEqual(row.new_data,{status:'in_progress'})
})

test('archive manifest reports section counts and a safe filename',()=>{
  const generatedAt='2026-10-03T15:21:22.123Z'
  const archive=createAdministrativeArchive(generatedAt,{id:'owner-1',name:'Propriétaire'}, {vehicles:[{id:'v1',brand:'Dacia'}],customers:[],audit_logs:[]})
  assert.equal(archive.schema,'btm-drive-administrative-archive')
  assert.deepEqual(archive.counts,{vehicles:1,customers:0,audit_logs:0})
  assert.equal(administrativeArchiveFilename(generatedAt),'BTM-archive-administrative-2026-10-03T15-21-22-123Z.json')
})

test('archive retrieval continues beyond a single Supabase response limit',async()=>{
  const source=Array.from({length:1201},(_,id)=>({id}))
  const calls:[number,number][]=[]
  const rows=await readAdministrativeBatches((from,to)=>{calls.push([from,to]);return Promise.resolve({data:source.slice(from,to+1),error:null})},{batchSize:500,maxRows:2000})
  assert.equal(rows.length,1201)
  assert.deepEqual(calls,[[0,499],[500,999],[1000,1499]])
})
