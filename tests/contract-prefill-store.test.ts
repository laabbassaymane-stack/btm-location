import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
test('historical driver prefill uses same-customer signed contracts and fails without breaking preparation',async()=>{
 const fixture={fail:false,filters:[] as unknown[],queries:[] as unknown[],rows:[{data:JSON.stringify({reference:'PREVIOUS',details:{driverIdentity:'OLD-ID',driverLicense:'OLD-LICENCE',fuel:'4/4'}})}]}
 const bundle=await build({entryPoints:['lib/contract-prefill-store.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/server-only|cms-store|supabase\/admin$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path==='server-only'?'':a.path.includes('cms-store')?`export async function query(sql,params){fixture.queries.push({sql,params});return fixture.rows}`:`export function createAdminClient(){return {from(){return {select(){return this},eq(k,v){fixture.filters.push([k,v]);return this},neq(k,v){fixture.filters.push([k,v]);return this},then(resolve){resolve({data:[{id:'old-booking'}],error:fixture.fail?{}:null})}}}}}`}))
 }}]})
 const module={exports:{} as {previousDriverPrefill:(id:string|undefined,r:string,saved:object)=>Promise<{details:object;reference:string;warning?:string}>}}
 new Function('module','exports','fixture',bundle.outputFiles[0].text)(module,module.exports,fixture)
 const reuse=await module.exports.previousDriverPrefill('same-customer','current-booking',{driverLicense:'CURRENT'})
 assert.deepEqual(reuse.details,{driverIdentity:'OLD-ID'})
 assert.deepEqual(fixture.filters,[['customer_id','same-customer'],['id','current-booking']])
 assert.match((fixture.queries[0] as {sql:string}).sql,/signed_at IS NOT NULL.*reservation_id IN.*ORDER BY signed_at DESC LIMIT 1/)
 assert.deepEqual((fixture.queries[0] as {params:string[]}).params,['old-booking'])
 fixture.fail=true;const fallback=await module.exports.previousDriverPrefill('same-customer','current-booking',{})
 assert.deepEqual(fallback.details,{});assert.ok(fallback.warning)
 assert.deepEqual(await module.exports.previousDriverPrefill(undefined,'current-booking',{}),{details:{},reference:''})
})
