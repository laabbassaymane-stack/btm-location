import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('reference audit lookup pages relation IDs below the server cap and refuses partial or excessive history',async()=>{
 const id=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
 const state={count:250,failure:false,role:'owner',queries:[] as string[][]}
 const fixture=`export async function createClient(){return {auth:{async getUser(){return {data:{user:{id:'owner'}},error:null}}},from(table){let after=null,take=1000;const q={select(){return q},eq(){return q},order(){return q},limit(n){take=n;return q},gt(k,v){after=v;return q},in(k,v){if(table==='audit_logs'&&k==='record_id')state.queries.push(v);return q},async single(){return {data:{role:state.role,is_active:true},error:null}},async maybeSingle(){return {data:{id:'booking'},error:null}},then(resolve,reject){if(state.failure&&after)return Promise.resolve({data:null,error:{message:'offline'}}).then(resolve,reject);const data=table==='payments'?Array.from({length:state.count},(_,n)=>({id:id(n+1),reservation_id:'booking'})).filter(r=>!after||r.id>after).slice(0,Math.min(take,100)):table==='profiles'?[{id:'owner',full_name:'TEST Owner'}]:[];return Promise.resolve({data,error:null}).then(resolve,reject)}};return q}}}`
 const bundle=await build({entryPoints:['app/api/gestion/history/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'audit-fixture',setup(b){
  b.onResolve({filter:/^@\/lib\/supabase\/server$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:fixture}))
 }}]})
 const module={exports:{} as {GET:(request:Request)=>Promise<Response>}}
 new Function('module','exports','state','id',bundle.outputFiles[0].text)(module,module.exports,state,id)
 const get=()=>module.exports.GET(new Request('https://test.local/api/gestion/history?reference=BTM-1234567890'))
 assert.equal((await get()).status,200)
 assert.equal(state.queries.at(-1)?.length,251)
 assert.ok(state.queries.at(-1)?.includes(id(250)),'Older related payments must remain in the reference filter')
 state.failure=true;assert.equal((await get()).status,503)
 state.failure=false;state.count=1001;assert.equal((await get()).status,503,'Overflow must fail even when the server returns only100 rows at a time')
 state.role='receptionist';assert.equal((await get()).status,403)
})
