import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'

mkdirSync('tmp',{recursive:true})
const directory=mkdtempSync(resolve('tmp/operations-recovery-'))
process.env.CMS_DATA_DIR=directory;delete process.env.DATABASE_URL;delete process.env.VERCEL
const vehicle=randomUUID(),customer=randomUUID(),reservation=randomUUID(),actor=randomUUID()
const state={role:'owner',active:true,auth:true,calendarReadFailure:false,calendarWriteFailure:false,calendarDeleteFailure:false,conflict:false,blocks:new Map(),
 vehicles:[{id:vehicle,brand:'TEST',model:'Recovery',registration_number:'TEST-RECOVERY'}],customers:[{id:customer,full_name:'TEST Recovery',phone:'0600000000'}],reservations:[{id:reservation,booking_reference:'TEST-RECOVERY',customer_id:customer,vehicle_id:vehicle,status:'completed',pickup_at:'2026-11-01T10:00:00Z',return_at:'2026-11-04T10:00:00Z',total_amount:900,daily_rate_locked:300,customer:{full_name:'TEST Recovery'},vehicle:{brand:'TEST',model:'Recovery',registration_number:'TEST-RECOVERY'},payments:[]}]}
globalThis.recoveryDb={auth:{async getClaims(){return {data:{claims:state.auth?{sub:actor}:null},error:null}}},from(table){
 let id=null,selection='',deleting=false,after=null,take=1000
 const q={select(s){selection=s;return q},eq(k,v){if(k==='id')id=v;return q},in(){return q},lt(){return q},gt(k,v){if(k==='id')after=v;return q},order(){return q},limit(n){take=n;return q},delete(){deleting=true;return q},async single(){return {data:{role:state.role,is_active:state.active,full_name:'TEST Staff'},error:null}},async maybeSingle(){return {data:state.blocks.get(id)??null,error:state.calendarReadFailure?{message:'offline'}:null}},async upsert(row){if(state.calendarWriteFailure)return {error:{message:'offline'}};state.blocks.set(row.id,row);return {error:null}},then(done,fail){
   if(deleting){if(state.calendarDeleteFailure)return Promise.resolve({error:{message:'offline'}}).then(done,fail);state.blocks.delete(id);return Promise.resolve({error:null}).then(done,fail)}
   const data=table==='vehicles'?state.vehicles:table==='customers'?state.customers:table==='reservations'?(selection==='id'?(state.conflict?[{id:reservation}]:[]):state.reservations):[]
   return Promise.resolve({data:data.filter(r=>!after||r.id>after).slice(0,take),error:null}).then(done,fail)
 }};return q
}}
await build({stdin:{contents:`export * from './app/api/gestion/operations/route';export {query} from './lib/cms-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:resolve(directory,'route.cjs'),plugins:[{name:'recovery',setup(b){
 b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'fixture'}))
 b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'supabase',namespace:'fixture'}))
 b.onResolve({filter:/admin-backend$/},()=>({path:'backend',namespace:'fixture'}))
 b.onResolve({filter:/content\/route$/},()=>({path:'error',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='empty'?'':path==='supabase'?'export function createClient(){return globalThis.recoveryDb} export function createAdminClient(){return globalThis.recoveryDb}':path==='backend'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}export function validOrigin(r){return r.headers.get('origin')==='https://test.local'}`:`export function cmsError(e){return Response.json({message:e.message},{status:e.status??(e instanceof SyntaxError?400:500)})}`}))
}}]})
const api=createRequire(import.meta.url)(resolve(directory,'route.cjs'))
const put=body=>api.PUT(new Request('https://test.local/api/gestion/operations',{method:'PUT',headers:{origin:'https://test.local'},body:JSON.stringify(body)}))
const get=parameters=>api.GET(new Request('https://test.local/api/gestion/operations?'+new URLSearchParams(parameters)))
const maintenanceId=randomUUID(),maintenance={vehicleId:vehicle,category:'Réparation',title:'TEST Recovery',date:'2026-11-10',blockingStart:'2026-11-10T10:00',blockingEnd:'2026-11-11T10:00',status:'Prévu'}
state.calendarReadFailure=true
let response=await put({id:maintenanceId,kind:'maintenance',data:maintenance})
assert.equal(response.status,503);assert.match((await response.json()).message,/Dossier enregistré/)
let saved=(await (await get({id:maintenanceId})).json()).record
assert.equal(saved.id,maintenanceId);assert.equal(saved.revision,1);assert.equal(state.blocks.size,0)
state.calendarReadFailure=false;state.conflict=true
response=await put({id:maintenanceId,kind:'maintenance',revision:saved.revision,data:maintenance})
assert.equal(response.status,409);assert.equal(state.blocks.size,0)
saved=(await (await get({id:maintenanceId})).json()).record
state.conflict=false;state.calendarWriteFailure=true
assert.equal((await put({id:maintenanceId,kind:'maintenance',revision:saved.revision,data:maintenance})).status,409)
saved=(await (await get({id:maintenanceId})).json()).record
state.calendarWriteFailure=false
assert.equal((await put({id:maintenanceId,kind:'maintenance',revision:saved.revision,data:maintenance})).status,200)
assert.equal(state.blocks.size,1)
saved=(await (await get({id:maintenanceId})).json()).record
state.calendarDeleteFailure=true
assert.equal((await put({id:maintenanceId,kind:'maintenance',revision:saved.revision,data:{...maintenance,status:'Terminé'}})).status,503)
assert.equal(state.blocks.size,1,'A failed calendar removal must never be reported as success')
saved=(await (await get({id:maintenanceId})).json()).record
state.calendarDeleteFailure=false
assert.equal((await put({id:maintenanceId,kind:'maintenance',revision:saved.revision,data:saved.data})).status,200)
assert.equal(state.blocks.size,0)
assert.equal((await (await get({kind:'maintenance'})).json()).items.length,1,'Recovery reuses the same dossier')
state.role='receptionist'
assert.equal((await put({id:randomUUID(),kind:'maintenance',data:maintenance})).status,403)
assert.equal((await put({id:randomUUID(),kind:'expense',data:{}})).status,403)
const incidentId=randomUUID(),incident={reservationId:reservation,vehicleId:vehicle,category:'Amende',title:'TEST Incident',date:'2026-11-03',notes:'TEST fictitious incident, no real claim',status:'Ouvert',driverName:'TEST Recovery'}
assert.equal((await put({id:incidentId,kind:'incident',data:incident})).status,200)
saved=(await (await get({id:incidentId})).json()).record
assert.equal((await put({id:incidentId,kind:'incident',revision:0,data:{...incident,status:'Clos'}})).status,409)
assert.equal((await put({id:incidentId,kind:'incident',revision:saved.revision,data:{...incident,vehicleId:randomUUID()}})).status,400)
assert.equal((await put({id:incidentId,kind:'incident',revision:saved.revision,data:{...incident,status:'Clos'}})).status,200)
assert.equal((await (await get({id:incidentId})).json()).record.data.status,'Clos')
state.role='owner'
const documentId=randomUUID()
assert.equal((await put({id:documentId,kind:'document',data:{customerId:customer,category:'CIN',title:'TEST private identifier',retentionDate:'2027-11-01'}})).status,200)
state.role='receptionist'
assert.equal((await get({id:documentId})).status,403)
assert.equal((await get({kind:'document'})).status,403)
assert.equal((await get({mode:'invoiceDraft',reservation})).status,403)
assert.equal((await get({mode:'finance'})).status,403)
assert.equal((await get({mode:'export',scope:'payments'})).status,403)
state.active=false;assert.equal((await get({id:incidentId})).status,403)
state.auth=false;assert.equal((await get({id:incidentId})).status,401)
console.log('PASS remaining operations: actual routes + isolated store, maintenance partial failures/recovery with one dossier, incident lifecycle/stale revisions/linkage, private-document and owner-only finance denial, suspension and logout.')
