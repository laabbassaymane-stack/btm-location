import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'

test('staff booking picker pages known customers and active vehicles without changing role or blocked filters',async()=>{
 const state={active:true,authenticated:true,failure:false,role:'receptionist',reads:0}
 const rows=Array.from({length:1005},(_,n)=>({id:String(n).padStart(8,'0'),full_name:'TEST '+n,brand:'TEST',status:n===1004?'blocked':'active'}))
 const db={auth:{async getUser(){return {data:{user:state.authenticated?{id:'staff'}:null},error:null}}},from(table:string){let after='',take=1000,excluded='',included='';const q={select(){return q},eq(k:string,v:string){if(k==='status')included=v;return q},neq(k:string,v:string){if(k==='status')excluded=v;return q},gt(_k:string,v:string){after=v;return q},order(){return q},limit(n:number){take=n;return q},async single(){return {data:{is_active:state.active,role:state.role},error:null}},then(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown){state.reads++;return Promise.resolve(state.failure&&after?{data:null,error:{message:'offline'}}:{data:rows.filter(r=>r.id>after&&r.status!==excluded&&(!included||r.status===included)).slice(0,Math.min(take,100)),error:null}).then(resolve,reject)}};return q}}
 const bundle=await build({entryPoints:['app/api/gestion/reservations/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',packages:'external',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/supabase\/(server|admin)$|cms-store$|admin-backend$|staff-amendment-server$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('cms-store')?'export async function publicContent(){return {agency:{payment:{}},pickupLocations:[],rentalOptions:[]}}':path.endsWith('admin-backend')?'export function validOrigin(){return true}':path.endsWith('staff-amendment-server')?'export async function loadAmendment(){};export async function saveAmendment(){}':'export function createAdminClient(){return fixtureDb};export function createClient(){return fixtureDb}'}))
 }}]})
 const module={exports:{} as {GET:(r:Request)=>Promise<Response>}}
 new Function('module','exports','fixtureDb','require',bundle.outputFiles[0].text)(module,module.exports,db,createRequire(import.meta.url))
 const get=()=>module.exports.GET(new Request('https://test.local/api/gestion/reservations'))
 const response=await get();assert.equal(response.status,200);const body=await response.json()
 assert.equal(body.customers.length,1004);assert.equal(body.vehicles.length,1004)
 assert.ok(body.customers.some((r:{id:string})=>r.id==='00001003'));assert.ok(!body.customers.some((r:{status:string})=>r.status==='blocked'))
 state.failure=true;assert.equal((await get()).status,503)
 state.active=false;const reads=state.reads;assert.equal((await get()).status,403);assert.equal(state.reads,reads)
 state.active=true;state.authenticated=false;assert.equal((await get()).status,401)
})
