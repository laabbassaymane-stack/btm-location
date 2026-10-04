import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
mkdirSync('tmp',{recursive:true});process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/partner-assignment-test-'));delete process.env.DATABASE_URL;delete process.env.VERCEL
await build({stdin:{contents:`export * from './lib/operations-store';export * from './lib/partner-assignment-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/partner-assignment-test.cjs',plugins:[{name:'test',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'test'}));b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'supabase',namespace:'test'}));b.onResolve({filter:/contract-store$/},()=>({path:'contracts',namespace:'test'}));b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:a.path==='empty'?'':a.path==='contracts'?`export async function hasPreparedContract(){return globalThis.partnerTestPrepared??false}`:a.path==='error'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}`:`export function createClient(){return globalThis.partnerTestDb}export function createAdminClient(){return globalThis.partnerTestDb}`}))}}]})
const api=require(resolve('tmp/partner-assignment-test.cjs')),owner={id:randomUUID(),name:'Owner',role:'owner'},staff={id:randomUUID(),name:'Staff',role:'receptionist'},rid=randomUUID(),vid=randomUUID(),cid=randomUUID()
const catalog={vehicles:[{id:vid,brand:'Dacia',model:'Logan',registration_number:'OWN-1'}],customers:[{id:cid,full_name:'Client Test',phone:'0600000000'}],reservations:[{id:rid,booking_reference:'TEST-PARTNER',vehicle_id:vid,customer_id:cid,status:'confirmed',updated_at:'2027-01-01T10:00:00Z',pickup_at:'2027-10-02T09:00:00Z',return_at:'2027-10-05T09:00:00Z',total_amount:900,daily_rate_locked:300,customerName:'Client Test',vehicleName:'Dacia Logan',registration:'OWN-1',paid:0,simulated:0}]}
const data={partnerAgency:'Private Supplier',partnerContact:'0600000001',reservationId:rid,vehicleName:'Renault Clio',registration:'PART-1',partnerAuthorization:'AUTH-1',insuranceReference:'POLICY-1',insuranceExpiry:'2028-10-02',insuranceExcess:'5000',startAt:'2027-10-02T10:00',endAt:'2027-10-05T10:00',amount:'300',status:'Confirmé'}
const create=(plate)=>api.saveOperation(owner,'partner',{id:randomUUID(),data:{...data,registration:plate}},catalog)
let record=await create('PART-1'),rpcCalls=0,rpcMode='success'
globalThis.partnerTestDb={async rpc(name,args){rpcCalls++;assert.ok(['assign_partner_vehicle','release_partner_vehicle'].includes(name));assert.equal(args.p_actor,owner.id);if(name==='assign_partner_vehicle'){assert.equal(args.p_vehicle.partnerAgency,undefined);assert.equal(args.p_vehicle.startsAt,'2027-10-02T09:00:00.000Z')}return rpcMode==='success'?{data:{assigned:true},error:null}:rpcMode==='unknown'?{error:{message:'network response lost'}}:{error:{code:'P0001',message:rpcMode}}}}
await assert.rejects(api.assignPartnerVehicle(staff,record.id,record.revision,catalog),/propriétaire/);assert.equal(rpcCalls,0)
await assert.rejects(api.assignPartnerVehicle(owner,record.id,0,catalog),/changé/);assert.equal(rpcCalls,0)
globalThis.partnerTestPrepared=true;await assert.rejects(api.assignPartnerVehicle(owner,record.id,record.revision,catalog),/avenant/);globalThis.partnerTestPrepared=false
record=(await api.assignPartnerVehicle(owner,record.id,record.revision,catalog)).record;assert.equal(record.assignmentLocked,true)
await assert.rejects(api.saveOperation(owner,'partner',{id:record.id,revision:record.revision,data:{...record.data,registration:'FORGED'}},catalog),/figés/)
await assert.rejects(api.removeOperation(owner,record.id,record.revision),/changé|validé/)
record=await api.saveOperation(owner,'partner',{id:record.id,revision:record.revision,data:{...record.data,paidAmount:'100'}},catalog);assert.equal(record.assignmentLocked,true);assert.equal(record.data.paidAmount,'100')
await api.assignPartnerVehicle(owner,record.id,record.revision,catalog)
rpcMode='original_vehicle_unavailable';await assert.rejects(api.releasePartnerVehicle(owner,record.id,record.revision),/réservée|immobilisée/);assert.equal((await api.operationById(record.id)).data.status,'Confirmé')
rpcMode='success';record=(await api.releasePartnerVehicle(owner,record.id,record.revision)).record;assert.equal(record.data.status,'Annulé');assert.equal(record.assignmentLocked,true)
let pending=await create('PART-2');rpcMode='unknown';await assert.rejects(api.assignPartnerVehicle(owner,pending.id,pending.revision,catalog),/non confirmée/);pending=await api.operationById(pending.id);assert.equal(pending.assignmentLocked,true)
rpcMode='partner_period_invalid';await assert.rejects(api.assignPartnerVehicle(owner,pending.id,pending.revision,catalog),/couvrir/);pending=await api.operationById(pending.id);assert.equal(pending.assignmentLocked,false)
console.log('PASS affectation API : droits, versions, contrats préparés, identité figée, coûts modifiables, reprise sûre et réponse réseau incertaine sans déverrouillage risqué.')
