import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('paper inspection authenticates, bounds upload, checks revision and never trusts JSON attestations',async()=>{
 const f={active:true,origin:true,writes:0,kind:'inspection',revision:2}
 const bundle=await build({entryPoints:['app/api/gestion/operations/paper/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@\//},a=>a.path.endsWith('limited-form-data')?undefined:{path:a.path,namespace:'fixture'})
  b.onResolve({filter:/content\/route$/},()=>({path:'error',namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('operations-store')?`export async function operationsActor(){if(!f.active)throw Object.assign(new Error('Denied'),{status:403});return {id:'staff',role:'receptionist'}};export async function operationById(){return {id:'test',kind:f.kind,revision:f.revision,data:{status:'Brouillon',mileage:'10'}}};export async function operationsCatalog(){return {}};export async function operationFiles(){return []};export async function saveOperation(actor,kind,body){if(body.data.status!=='Validé'||body.data.clientApproved!==true||body.paperConfirmed!==true||!(body.paperFile instanceof File))throw Error('bad request');f.writes++;return {id:'test',kind,data:body.data}}`:path.endsWith('admin-backend')?`export function validOrigin(){return f.origin};export class BackendError extends Error{constructor(m,status){super(m);this.status=status}}`:`export function cmsError(e){return Response.json({message:e.message},{status:e.status||503})}`}))
 }}]})
 const module={exports:{} as {POST:(r:Request)=>Promise<Response>}}
 new Function('module','exports','f',bundle.outputFiles[0].text)(module,module.exports,f)
 const url='https://test.local/api/gestion/operations/paper'
 const request=(revision=2,confirmed='true')=>{const form=new FormData();form.set('id','test');form.set('revision',String(revision));form.set('confirmed',confirmed);form.set('file',new File(['test'],'test.pdf'));return new Request(url,{method:'POST',body:form})}
 f.origin=false;assert.equal((await module.exports.POST(request())).status,403);f.origin=true
 f.active=false;assert.equal((await module.exports.POST(request())).status,403);f.active=true
 assert.equal((await module.exports.POST(new Request(url,{method:'POST',headers:{'Content-Length':'1'},body:'x'.repeat(4*1024*1024+1)}))).status,413)
 assert.equal((await module.exports.POST(request(1))).status,409)
 assert.equal((await module.exports.POST(request(2,'false'))).status,400)
 f.kind='expense';assert.equal((await module.exports.POST(request())).status,400);f.kind='inspection'
 assert.equal(f.writes,0)
 assert.equal((await module.exports.POST(request())).status,200);assert.equal(f.writes,1)
})
