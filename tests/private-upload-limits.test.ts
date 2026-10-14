import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

async function uploadRoute(entry:string,f:{active:boolean;origin:boolean;writes:number}){
 const bundle=await build({entryPoints:[entry],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'bounded-upload',setup(b){
  b.onResolve({filter:/^@\//},a=>a.path.endsWith('limited-form-data')?undefined:{path:a.path,namespace:'fixture'})
  b.onResolve({filter:/content\/route$/},()=>({path:'error',namespace:'fixture'}))
  b.onResolve({filter:/^@vercel\/blob$/},()=>({path:'blob',namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('cms-auth')?`export async function cmsOwner(){if(!f.active)throw Object.assign(new Error('denied'),{status:403})}`:path.endsWith('operations-store')?`export async function operationsActor(){if(!f.active)throw Object.assign(new Error('denied'),{status:403});return {role:'receptionist'}};export async function operationById(){return {kind:'inspection'}};export async function uploadOperationFile(){f.writes++;return {id:'test'}};export const requireOperationAccess=()=>{};export const privateFile=()=>{};export const removePrivateFile=()=>{}`:path.endsWith('admin-backend')?`export function validOrigin(){return f.origin};export class BackendError extends Error{constructor(m,status){super(m);this.status=status}}`:path==='blob'?`export async function put(){f.writes++;return {url:'https://test.local/image'}}`:`export function cmsError(e){return Response.json({message:e.message},{status:e.status||503})}`}))
 }}]})
 const module={exports:{} as {POST:(r:Request)=>Promise<Response>}}
 const {createRequire}=await import('node:module')
 new Function('module','exports','require','f',bundle.outputFiles[0].text)(module,module.exports,createRequire(import.meta.url),f)
 return module.exports.POST
}

for(const [entry,maximum] of [['app/api/gestion/operations/files/route.ts',6*1024*1024],['app/api/gestion/media/route.ts',4_100_000]] as const){
 test(`${entry} authenticates before parsing and bounds absent/false content length`,async()=>{
  const f={active:true,origin:true,writes:0},post=await uploadRoute(entry,f)
  const url='https://test.local/upload'
  f.active=false
  assert.equal((await post(new Request(url,{method:'POST',body:'malformed'}))).status,403)
  f.active=true;f.origin=false
  assert.equal((await post(new Request(url,{method:'POST',body:'malformed'}))).status,403)
  f.origin=true
  for(const headers of [new Headers(),new Headers({'Content-Length':'1'})]){
   assert.equal((await post(new Request(url,{method:'POST',headers,body:'x'.repeat(maximum+1)}))).status,413)
  }
  assert.equal((await post(new Request(url,{method:'POST',body:'malformed'}))).status,413)
  assert.equal(f.writes,0)
 })
}
