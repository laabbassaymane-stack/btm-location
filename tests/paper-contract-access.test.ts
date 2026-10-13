import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
test('paper route checks active staff, session reservation visibility and origin without exposing tokens',async()=>{
 const f={active:true,visible:true,origin:true,writes:0}
 const bundle=await build({entryPoints:['app/api/gestion/contracts/paper/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@\//},a=>a.path.endsWith('contract-types')||a.path.endsWith('contract-details')||a.path.endsWith('limited-form-data')?undefined:{path:a.path,namespace:'fixture'})
  b.onResolve({filter:/\.\.\/\.\.\/content\/route$/},()=>({path:'cmsError',namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('operations-store')?`export async function operationsActor(){if(!f.active)throw Object.assign(new Error('Denied'),{status:403});return {id:'staff',name:'TEST',role:'receptionist'}}`:path.endsWith('supabase/server')?`export async function createClient(){return {from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:f.visible?{id:'test'}:null,error:null}}}}}}`:path.endsWith('supabase/admin')?`export function createAdminClient(){return {from(){return {select(){return this},eq(){return this},async single(){return {data:{public_token:'PRIVATE-TOKEN'},error:null}}}}}}`:path==='@/lib/contract-store'?`export async function getContract(){return {id:'draft',reference:'TEST',clientSignature:null,pickupAt:'2030-01-01T10:00:00Z',returnAt:'2030-01-04T10:00:00Z',details:{}}}`:path.endsWith('paper-contract-store')?`export async function registerPaperContract(){f.writes++;return {clientSignature:null,paperSignature:{signedAt:'2030-01-01T10:00:00Z'}}}`:path.endsWith('contract-pdf')?`export async function contractPdf(){return new TextEncoder().encode('%PDF-TEST')}`:path.endsWith('agency-signature')?`export function signatureDigest(){return 'HASH'}`:path.endsWith('admin-backend')?`export function validOrigin(){return f.origin};export class BackendError extends Error{constructor(m,status){super(m);this.status=status}}`:`export function cmsError(e){return Response.json({message:e.message},{status:e.status||503})}`}))
 }}]})
 const module={exports:{} as {GET:(r:Request)=>Promise<Response>;POST:(r:Request)=>Promise<Response>}}
 new Function('module','exports','f',bundle.outputFiles[0].text)(module,module.exports,f)
 const url='https://test.local/api/gestion/contracts/paper?reservation=11111111-1111-4111-8111-111111111111'
 let response=await module.exports.GET(new Request(url));assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/PRIVATE-TOKEN/)
 f.active=false;assert.equal((await module.exports.GET(new Request(url))).status,403);f.active=true
 f.visible=false;assert.equal((await module.exports.GET(new Request(url))).status,404);f.visible=true
 f.origin=false;assert.equal((await module.exports.POST(new Request(url,{method:'POST'}))).status,403);assert.equal(f.writes,0);f.origin=true
 f.active=false;assert.equal((await module.exports.POST(new Request(url,{method:'POST',body:'invalid multipart'}))).status,403);assert.equal(f.writes,0)
})
