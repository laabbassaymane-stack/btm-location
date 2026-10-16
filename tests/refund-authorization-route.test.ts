import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
test('refund API keeps owner decisions separate from staff execution and fails closed without v2 migration',async()=>{
 const f={role:'receptionist',active:true,origin:true,calls:0,migrated:true}
 const bundle=await build({entryPoints:['app/api/gestion/payment-adjustments/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@\//},a=>/\/(payment-adjustment|database-pages)$/.test(a.path)?undefined:{path:a.path,namespace:'fixture'})
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('supabase/server')?`export async function createClient(){return {auth:{async getUser(){return {data:{user:{id:'TEST'}},error:null}}},from(){return {select(){return this},eq(){return this},async single(){return {data:{role:f.role,is_active:f.active},error:null}}}},async rpc(name,input){if(name!=='manage_payment_adjustment_v2')throw Error('unsafe legacy RPC');f.calls++;return f.migrated?{data:'TEST',error:null}:{data:null,error:{code:'PGRST202',message:'missing'}}}}}`:path.endsWith('admin-backend')?`export function validOrigin(){return f.origin}`:path.endsWith('admin-types')?`export function dateTime(v){return v}`:''}))
 }}]})
 const module={exports:{} as {POST:(r:Request)=>Promise<Response>}};new Function('module','exports','f',bundle.outputFiles[0].text)(module,module.exports,f)
 const id='30000000-0000-4000-8000-000000000001',send=(body:unknown)=>module.exports.POST(new Request('https://test.local/api/gestion/payment-adjustments',{method:'POST',body:JSON.stringify(body)}))
 const decision={action:'approve',id,reason:'TEST owner decision',confirmed:true}
 assert.equal((await send(decision)).status,403);assert.equal(f.calls,0)
 const execution={action:'execute',id,reason:'TEST actual execution proof',confirmed:true,refundMethod:'cash',reference:''}
 assert.equal((await send({...execution,confirmed:false})).status,400);assert.equal(f.calls,0)
 assert.equal((await send(execution)).status,200);assert.equal(f.calls,1)
 f.active=false;assert.equal((await send(execution)).status,403);f.active=true
 f.origin=false;assert.equal((await send(execution)).status,403);f.origin=true
 f.role='owner';assert.equal((await send(decision)).status,200)
 f.migrated=false;assert.equal((await send(decision)).status,503)
})
