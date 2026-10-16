import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('actual administrative download fetches refund execution fields, retains private headers and fails closed',async()=>{
 const refund={id:'refund-1',kind:'refund',status:'approved',workflow_version:2,decided_by:'owner',decided_at:'2026-10-15T01:00:00Z',decision_reason:'TEST authorization',executed_by:'staff',executed_at:'2026-10-15T02:00:00Z',execution_reason:'TEST repayment proof',request_key:'SECRET',request:{private:'SECRET'}}
 const state={role:'owner',active:true,guest:false,failLater:false,adminCalls:0,reads:[] as {table:string;fields:string;from:number}[],rows:{payment_adjustments:[refund,{id:'refund-2',kind:'refund',status:'authorized',workflow_version:2,executed_by:null,executed_at:null,execution_reason:null}],audit_logs:[{id:1,table_name:'payment_adjustments',old_data:null,new_data:refund}],reservations:[{id:'booking',public_token:'SECRET'}]} as Record<string,Record<string,unknown>[]>}
 const fixture=`export function client(){return {auth:{async getUser(){return {data:{user:state.guest?null:{id:'owner'}},error:null}}},from(table){let fields='',offset=0;const q={select(value){fields=value;return q},eq(){return q},order(){return q},range(from){offset=from;return q},async single(){return {data:{role:state.role,is_active:state.active,full_name:'TEST Owner'},error:null}},then(resolve,reject){state.reads.push({table,fields,from:offset});if(state.failLater&&table==='payment_adjustments'&&offset>0)return Promise.resolve({data:null,error:{message:'TEST second-page unavailable'}}).then(resolve,reject);const rows=(state.rows[table]??[]).slice(offset,offset+1).map(row=>Object.fromEntries(fields.split(',').filter(key=>Object.hasOwn(row,key)).map(key=>[key,row[key]])));return Promise.resolve({data:rows,error:null}).then(resolve,reject)}};return q}}}export async function createClient(){return client()}export function createAdminClient(){state.adminCalls++;return client()}`
 const bundle=await build({entryPoints:['app/api/gestion/archive-administrative/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'archive-route-fixture',setup(b){
  b.onResolve({filter:/^@\/lib\/supabase\/(server|admin)$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:fixture}))
 }}]})
 const module={exports:{} as {GET:()=>Promise<Response>}}
 new Function('module','exports','state',bundle.outputFiles[0].text)(module,module.exports,state)
 const response=await module.exports.GET()
 assert.equal(response.status,200)
 assert.equal(response.headers.get('Cache-Control'),'private, no-store')
 assert.equal(response.headers.get('X-Content-Type-Options'),'nosniff')
 assert.equal(response.headers.get('Referrer-Policy'),'no-referrer')
 assert.match(response.headers.get('Content-Disposition')??'',/^attachment; filename="BTM-archive-administrative-.*\.json"$/)
 const body=await response.json()
 assert.equal(body.counts.payment_adjustments,2,'Export must continue beyond a server-capped page')
 for(const key of ['workflow_version','executed_by','executed_at','execution_reason'])assert.equal(body.data.payment_adjustments[0][key],refund[key as keyof typeof refund],`Actual download must request ${key}, not just allow it in projection`)
 assert.equal(body.data.payment_adjustments[1].executed_at,null,'Authorization must not invent an execution')
 assert.equal(body.data.audit_logs[0].new_data.executed_by,'staff')
 assert.doesNotMatch(JSON.stringify(body),/SECRET|"request_key"|"public_token"/)
 assert.ok(state.reads.some(read=>read.table==='payment_adjustments'&&read.from===1))
 state.failLater=true
 const failure=await module.exports.GET()
 assert.equal(failure.status,503,'Later-page failure must not return a downloadable partial archive')
 assert.equal(failure.headers.get('Content-Disposition'),null)
 assert.equal(failure.headers.get('Cache-Control'),'private, no-store')
 state.failLater=false
 for(const mode of ['receptionist','inactive','guest']){
  state.role=mode==='receptionist'?'receptionist':'owner';state.active=mode!=='inactive';state.guest=mode==='guest';state.adminCalls=0;state.reads=[]
  assert.equal((await module.exports.GET()).status,mode==='guest'?401:403)
  assert.equal(state.adminCalls,0,'No administrative client before owner authorization')
  assert.equal(state.reads.length,0,'No archive rows read before owner authorization')
 }
})
