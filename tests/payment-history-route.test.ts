import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

for(const route of ['payments','payment-adjustments'])test(`${route} history retains older records and related identities beyond the response cap`,async()=>{
 const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
 const rows=Array.from({length:1005},(_,n)=>({id:id(n+1),reservation_id:id(n+1),amount:10,received_at:new Date(Date.UTC(2026,0,1,0,n)).toISOString(),created_at:new Date(Date.UTC(2026,0,1,0,n)).toISOString(),status:n===0?'pending':'completed',direction:'payment',method:'bank_transfer',requested_by:'staff',recorded_by:'staff',decided_by:'owner',executed_by:null,request:{secret:true},staff_request_key:'private-key',receipt_snapshot:{private:true}}))
 const state={rows,active:true,role:'receptionist',failure:false,reads:0,maxIds:0}
 const fixture=`export async function createClient(){return {auth:{async getUser(){return {data:{user:{id:'staff'}},error:null}}},from(table){let cursor=null,take=1000,ids=null,sort='id',asc=true;const q={select(){return q},eq(){return q},in(field,values){ids=values;state.maxIds=Math.max(state.maxIds,values.length);return q},gt(field,value){cursor=value;return q},order(field,options){sort=field;asc=options?.ascending!==false;return q},limit(value){take=value;return q},async single(){return {data:{role:state.role,is_active:state.active},error:null}},then(resolve,reject){state.reads++;if(state.failure&&cursor)return Promise.resolve({data:null,error:{message:'offline'}}).then(resolve,reject);let data=table==='reservations'?state.rows.map(r=>({id:r.reservation_id,booking_reference:'TEST-'+r.reservation_id})):table==='profiles'?[{id:'owner',full_name:'TEST Owner'},{id:'staff',full_name:'TEST Staff'}]:state.rows;data=data.filter(r=>(!cursor||r.id>cursor)&&(!ids||ids.includes(r.id))).sort((a,b)=>String(a[sort]).localeCompare(String(b[sort]))*(asc?1:-1)).slice(0,Math.min(take,200));return Promise.resolve({data,error:null}).then(resolve,reject)}};return q}}}`
 const bundle=await build({entryPoints:[`app/api/gestion/${route}/route.ts`],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@\/lib\/(supabase\/server|admin-backend|admin-types)$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('supabase/server')?fixture:path.endsWith('admin-backend')?'export function validOrigin(){return true}':'export function dateTime(v){return v}'}))
 }}]})
 const module={exports:{} as {GET:(r:Request)=>Promise<Response>}}
 new Function('module','exports','state',bundle.outputFiles[0].text)(module,module.exports,state)
 const get=()=>module.exports.GET(new Request(`https://test.local/api/gestion/${route}`))
 const response=await get();assert.equal(response.status,200)
 const history=await response.json();assert.equal(history.length,1005)
 assert.equal(history[0].id,id(1005));assert.equal(history.at(-1).id,id(1))
 assert.ok(history.every((r:{reservationReference:string})=>r.reservationReference.startsWith('TEST-')))
 assert.ok(state.maxIds<=100,'Relation fetches must not exceed safe URL batches')
 assert.doesNotMatch(JSON.stringify(history),/private-key|"secret"|"request"|"receipt_snapshot"/)
 state.failure=true;assert.equal((await get()).status,503,'Later read failure must not return partial history')
 state.active=false;const reads=state.reads;assert.equal((await get()).status,403);assert.equal(state.reads,reads)
})
