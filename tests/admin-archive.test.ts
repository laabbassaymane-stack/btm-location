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

test('nested reservation pricing and options use explicit scalar allowlists everywhere',()=>{
  const nested={
    selected_options:[{id:'gps',unit:'day',unitPriceDh:20,quantity:3,totalDh:60,public_token:'secret',client:{cin:'secret'}},{id:{passport:'secret'},unit:'once'}],
    pricing_snapshot:{currency:'MAD',days:3,totalAmountDh:960,public_token:'secret',customer:{cin:'secret'},options:[{id:'gps',unit:'day',unitPriceDh:20,quantity:3,totalDh:60,request_key:'secret'}]},
  }
  const projected=projectAdministrativeRow('reservations',nested)
  assert.deepEqual(projected,{
    selected_options:[{id:'gps',unit:'day',unitPriceDh:20,quantity:3,totalDh:60},{unit:'once'}],
    pricing_snapshot:{currency:'MAD',days:3,totalAmountDh:960,options:[{id:'gps',unit:'day',unitPriceDh:20,quantity:3,totalDh:60}]},
  })
  const audit=projectAdministrativeAudit({id:5,table_name:'reservations',record_id:'r1',action:'UPDATE',changed_at:'2026-10-03T10:00:00Z',changed_by:'owner',old_data:nested,new_data:nested})
  assert.deepEqual(audit.old_data,projected)
  assert.deepEqual(audit.new_data,projected)
  assert.doesNotMatch(JSON.stringify(audit),/"(public_token|request_key|cin|passport|secret)"\s*:/i)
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
  const rows=await readAdministrativeBatches((from,to)=>{calls.push([from,to]);return Promise.resolve({data:source.slice(from,Math.min(to+1,from+200)),error:null})},{batchSize:500,maxRows:2000})
  assert.equal(rows.length,1201)
  assert.equal(new Set(rows.map(row=>row.id)).size,1201)
  assert.deepEqual(rows.map(row=>row.id),source.map(row=>row.id))
  assert.deepEqual(calls.map(([from])=>from),[0,200,400,600,800,1000,1200,1201])
})

test('refund archive preserves separate owner authorization and staff execution without private request data',()=>{
  const row={id:'refund',workflow_version:2,decided_by:'owner',decided_at:'2026-10-15T01:00:00Z',decision_reason:'Approved',executed_by:'staff',executed_at:'2026-10-15T02:00:00Z',execution_reason:'Transfer checked',request_key:'secret',request:{customer:'private'},signature:'secret'}
  const expected={id:'refund',decided_by:'owner',decided_at:row.decided_at,decision_reason:'Approved',workflow_version:2,executed_by:'staff',executed_at:row.executed_at,execution_reason:'Transfer checked'}
  assert.deepEqual(projectAdministrativeRow('payment_adjustments',row),expected)
  assert.deepEqual(projectAdministrativeAudit({table_name:'payment_adjustments',new_data:row}).new_data,expected)
})
