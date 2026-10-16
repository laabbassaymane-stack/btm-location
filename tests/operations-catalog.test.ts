import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'

test('operations catalog retains old bookings and all receipt movements under smaller server caps',async()=>{
 const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
 const bookings=Array.from({length:1005},(_,n)=>({id:id(n+1),booking_reference:'TEST-'+n,customer_id:id(n+1),vehicle_id:id(n+1),pickup_at:new Date(Date.UTC(2026,0,1,0,n)).toISOString(),payments:[{amount:10,status:'completed',direction:'payment',provider:'manual'}]}))
 const payments=Array.from({length:205},(_,n)=>({id:id(n+2000),reservation_id:id(1),amount:1,status:'completed',direction:n===204?'refund':'payment',provider:n===203?'demo':'manual',received_at:'2026-10-15T10:00:00Z'}))
 const state={failure:false}
 const db={from(table:string){let after='',take=1000;const q={select(){return q},order(){return q},limit(n:number){take=n;return q},gt(_k:string,value:string){after=value;return q},then(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown){const rows=table==='reservations'?bookings:table==='payments'?payments:bookings.map(b=>({id:b.id,brand:'TEST',full_name:'TEST '+b.id}));return Promise.resolve(state.failure&&after?{data:null,error:{message:'offline'}}:{data:rows.filter(r=>r.id>after).slice(0,Math.min(take,100)),error:null}).then(resolve,reject)}};return q}}
 const bundle=await build({stdin:{contents:"export {operationsCatalog} from './lib/operations-store'",resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'cjs',packages:'external',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^server-only$|supabase\/(server|admin)$|cms-store$|admin-backend$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='server-only'?'':path.endsWith('admin-backend')?'export class BackendError extends Error{}':path.endsWith('cms-store')?'export async function query(){return []};export async function queryTransaction(){return []};export async function contentRecord(){return {}}':'export function createAdminClient(){return fixtureDb};export function createClient(){return fixtureDb}'}))
 }}]})
 const module={exports:{} as {operationsCatalog:()=>Promise<{reservations:{id:string;paid:number;simulated:number;payments:unknown[]}[];customers:unknown[];vehicles:unknown[]}>}}
 new Function('module','exports','fixtureDb','require',bundle.outputFiles[0].text)(module,module.exports,db,createRequire(import.meta.url))
 const catalog=await module.exports.operationsCatalog()
 assert.equal(catalog.reservations.length,1005);assert.equal(catalog.customers.length,1005);assert.equal(catalog.vehicles.length,1005)
 const oldest=catalog.reservations.find(r=>r.id===id(1))!
 assert.equal(oldest.payments.length,205,'Nested response limits must not truncate receipt movements')
 assert.equal(oldest.paid,202);assert.equal(oldest.simulated,1)
 state.failure=true;await assert.rejects(module.exports.operationsCatalog(),/database_history_unavailable/)
})
