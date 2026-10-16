import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'

mkdirSync('tmp',{recursive:true})
const directory=mkdtempSync(resolve('tmp/guarantee-fees-'))
process.env.CMS_DATA_DIR=directory;delete process.env.DATABASE_URL;delete process.env.VERCEL
const postgres=process.argv.includes('--postgres')
if(postgres){const {PGlite}=createRequire(import.meta.url)('@electric-sql/pglite');globalThis.guaranteeFeePg=new PGlite();process.env.DATABASE_URL='postgres://isolated-guarantee-fees'}
const actor=randomUUID(),vehicle=randomUUID(),customer=randomUUID()
const state={active:true,authenticated:true,role:'receptionist',failure:false,deductions:[],entries:[]}
globalThis.guaranteeFeeDb={auth:{async getClaims(){return {data:{claims:{sub:state.authenticated?actor:null}},error:null}}},from(table){let after='',take=1000,filters=[];const q={select(){return q},eq(k,v){filters.push([k,v]);return q},gt(k,v){after=v;return q},order(){return q},limit(n){take=n;return q},async single(){return {data:{role:state.role,is_active:state.active,full_name:'TEST Staff'},error:null}},then(done,fail){const data=(table==='guarantee_deductions'?state.deductions:table==='guarantee_entries'?state.entries:[]).filter(r=>r.id>after&&filters.every(([k,v])=>r[k]===v)).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,Math.min(take,1));return Promise.resolve({data:state.failure?null:data,error:state.failure?{message:'offline'}:null}).then(done,fail)}};return q}}
await build({stdin:{contents:`export * from './app/api/gestion/operations/route';export {query} from './lib/cms-store';export {operationRecords,workflowActions,invoiceDraft,saveInvoiceSettings} from './lib/operations-store';export {financeReport,agencyAlerts} from './lib/operations';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:resolve(directory,'test.cjs'),plugins:[{name:'fixture',setup(b){
 if(postgres){b.onResolve({filter:/^@neondatabase\/serverless$/},()=>({path:'neon',namespace:'pg-fixture'}));b.onLoad({filter:/.*/,namespace:'pg-fixture'},()=>({contents:`export function neon(){return {query(sql,parameters){return {sql,parameters,then(resolve,reject){return globalThis.guaranteeFeePg.query(sql,parameters).then(r=>resolve(r.rows),reject)}}},async transaction(statements){return globalThis.guaranteeFeePg.transaction(async tx=>{const results=[];for(const s of statements)results.push((await tx.query(s.sql,s.parameters)).rows);return results})}}}`}))}
 b.onResolve({filter:/^server-only$|supabase\/(server|admin)$|admin-backend$|content\/route$/},a=>({path:a.path,namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='server-only'?'':path.endsWith('admin-backend')?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}};export function validOrigin(r){return !r.headers.get('origin')||r.headers.get('origin')===new URL(r.url).origin}`:path.endsWith('content/route')?`export function cmsError(e){return Response.json({message:e.message},{status:e.status??500})}`:`export function createClient(){return globalThis.guaranteeFeeDb};export function createAdminClient(){return globalThis.guaranteeFeeDb}`}))
}}]})
const api=createRequire(import.meta.url)(resolve(directory,'test.cjs'))
const put=(workflowId,deductionId,confirmed=true)=>api.PUT(new Request('https://test.local/api/gestion/operations',{method:'PUT',headers:{origin:'https://test.local'},body:JSON.stringify({kind:'inspection',action:'settleReturnFeesFromGuarantee',workflowId,deductionId,confirmed})}))
const cash=workflowId=>api.PUT(new Request('https://test.local/api/gestion/operations',{method:'PUT',headers:{origin:'https://test.local'},body:JSON.stringify({kind:'inspection',action:'collectReturnFees',workflowId,method:'Espèces',confirmed:true})}))
const options=id=>api.GET(new Request('https://test.local/api/gestion/operations?mode=guaranteeFeeOptions&workflow='+id))
await api.workflowActions() // initialize the real isolated document schema
async function scenario(fee=200,retained=200,status='approved'){
 const reservationId=randomUUID(),sourceId=randomUUID(),workflowId=randomUUID(),deductionId=randomUUID(),now=new Date().toISOString()
 const source={reservationId,phase:'Retour',status:'Validé',clientApproved:true,damageFee:String(fee),actualVehicle:'TEST Car'}
 await api.query('INSERT INTO agency_operations(id,kind,data,revision,created_at,updated_at,created_by,immutable) VALUES($1,$2,$3,1,$4,$5,$6,1)',[sourceId,'inspection',JSON.stringify({data:source}),now,now,actor])
 await api.query('INSERT INTO agency_workflow_actions(id,source_id,kind,reservation_id,status,amount,created_at,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[workflowId,sourceId,'return_fees',reservationId,'approved',fee*100,now,actor])
 state.deductions.push({id:deductionId,reservation_id:reservationId,amount:retained,status,reason:'TEST Retenue pour les frais de retour'})
 state.entries.push({id:randomUUID(),reservation_id:reservationId,amount:retained,kind:'deduction',status:'completed',reference:deductionId})
 return {reservationId,sourceId,workflowId,deductionId}
}
const full=await scenario()
const originalLedger=JSON.stringify(state)
let response=await options(full.workflowId);assert.equal(response.status,200);assert.equal((await response.json()).options.length,1)
assert.equal((await put(full.workflowId,full.deductionId,false)).status,400)
state.failure=true;assert.equal((await put(full.workflowId,full.deductionId)).status,503);state.failure=false
assert.equal((await api.operationRecords('extraPayment')).length,0)
response=await put(full.workflowId,full.deductionId);assert.equal(response.status,200)
let result=await response.json();assert.equal(result.action.status,'completed');assert.equal(result.action.remainingDh,0);assert.equal(result.payment.data.amount,'200.00');assert.equal(result.payment.data.guaranteeDeductionId,full.deductionId)
assert.equal(JSON.stringify(state),originalLedger,'Linking must not alter any guarantee entry or deduction')
const repeat=await (await put(full.workflowId,full.deductionId)).json();assert.equal(repeat.payment.id,result.payment.id)
assert.equal((await cash(full.workflowId)).status,409,'Settled fees must not be collected again')
assert.equal((await (await options(full.workflowId)).json()).options.length,0)

const partial=await scenario(200,75)
result=await (await put(partial.workflowId,partial.deductionId)).json();assert.equal(result.action.status,'approved');assert.equal(result.action.settledDh,75);assert.equal(result.action.remainingDh,125)
result=await (await cash(partial.workflowId)).json();assert.equal(result.action.status,'completed');assert.equal(result.payment.data.amount,'125.00')
const paid=(await api.operationRecords('extraPayment')).filter(r=>r.data.reservationId===partial.reservationId).reduce((n,r)=>n+Number(r.data.amount),0);assert.equal(paid,200)

const invalid=await scenario(200,200,'pending')
assert.equal((await put(invalid.workflowId,invalid.deductionId)).status,409)
state.deductions.find(d=>d.id===invalid.deductionId).status='rejected';assert.equal((await put(invalid.workflowId,invalid.deductionId)).status,409)
state.deductions.find(d=>d.id===invalid.deductionId).status='approved';state.entries=state.entries.filter(e=>e.reference!==invalid.deductionId)
assert.equal((await put(invalid.workflowId,invalid.deductionId)).status,409,'Approval without its matching ledger movement is not usable')
assert.equal((await put(invalid.workflowId,full.deductionId)).status,409,'A retention cannot be linked across bookings')
assert.equal((await put(invalid.workflowId,'forged')).status,400)

const interrupted=await scenario()
if(postgres){await api.query("CREATE FUNCTION reject_qa_settlement() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='extraPayment' THEN RAISE EXCEPTION 'test write failure'; END IF; RETURN NEW; END $$");await api.query('CREATE TRIGGER qa_fail_settlement BEFORE INSERT ON agency_operations FOR EACH ROW EXECUTE FUNCTION reject_qa_settlement()')}
else await api.query("CREATE TRIGGER qa_fail_settlement BEFORE INSERT ON agency_operations WHEN NEW.kind='extraPayment' BEGIN SELECT RAISE(ABORT,'test write failure'); END")
assert.equal((await put(interrupted.workflowId,interrupted.deductionId)).status,500)
assert.equal((await api.query('SELECT * FROM agency_extra_balances WHERE reservation_id=$1',[interrupted.reservationId])).length,0,'Failure rolls back the balance and slot, not merely the visible movement')
await api.query(postgres?'DROP TRIGGER qa_fail_settlement ON agency_operations':'DROP TRIGGER qa_fail_settlement')
assert.equal((await put(interrupted.workflowId,interrupted.deductionId)).status,200)

const concurrent=await scenario()
const attempts=await Promise.all([put(concurrent.workflowId,concurrent.deductionId),put(concurrent.workflowId,concurrent.deductionId)])
assert.ok(attempts.every(r=>r.status===200));const linked=await Promise.all(attempts.map(r=>r.json()));assert.equal(linked[0].payment.id,linked[1].payment.id)
assert.equal((await api.operationRecords('extraPayment')).filter(r=>r.data.reservationId===concurrent.reservationId).length,1)
const racing=await scenario()
const race=await Promise.all([put(racing.workflowId,racing.deductionId),cash(racing.workflowId)])
assert.equal(race.filter(r=>r.status===200).length,1)
assert.equal((await api.operationRecords('extraPayment')).filter(r=>r.data.reservationId===racing.reservationId).reduce((n,r)=>n+Number(r.data.amount),0),200)

const excess=await scenario(100,300)
result=await (await put(excess.workflowId,excess.deductionId)).json();assert.equal(result.payment.data.amount,'100.00');assert.equal(result.payment.data.guaranteeRetainedDh,'300.00')
const booking={id:full.reservationId,vehicle_id:vehicle,customer_id:customer,status:'completed',booking_reference:'TEST-FEE-LINK',customerName:'TEST Client',vehicleName:'TEST Car',registration:'TEST',pickup_at:'2026-11-01T10:00:00Z',return_at:'2026-11-04T10:00:00Z',total_amount:900,paid:900,payments:[{amount:900,status:'completed',provider:'manual',direction:'payment',received_at:new Date().toISOString()}]}
const catalog={vehicles:[{id:vehicle,brand:'TEST',model:'Car',registration_number:'TEST'}],customers:[],reservations:[booking]}
const draft=await api.invoiceDraft(full.reservationId,catalog);assert.equal(draft.summary.total,1100);assert.equal(draft.summary.paid,1100);assert.equal(draft.summary.balance,0)
const records=await api.operationRecords(),finance=api.financeReport(catalog,records);assert.equal(finance[0].revenue,1100,'The guarantee receipt itself is not additional rental revenue')
assert.ok(!api.agencyAlerts(catalog,records,[],new Date(),await api.workflowActions(),true).some(a=>a.id===full.reservationId+'-extra-balance'))
state.role='owner'
const exported=await api.GET(new Request('https://test.local/api/gestion/operations?mode=export&scope=extraPayment'))
assert.equal(exported.status,200);const csv=await exported.text();assert.ok(csv.includes(full.deductionId));assert.ok(csv.includes('Retenue sur franchise assurance'))
state.role='receptionist'
assert.equal((await api.GET(new Request('https://test.local/api/gestion/operations?mode=export&scope=extraPayment'))).status,403)
state.active=false;assert.equal((await put(full.workflowId,full.deductionId)).status,403);assert.equal((await options(full.workflowId)).status,403)
state.authenticated=false;assert.equal((await put(full.workflowId,full.deductionId)).status,401)
console.log(`PASS guarantee/fee reconciliation: actual API + isolated ${postgres?'PostgreSQL (single PGlite connection)':'SQLite'} transaction; full/partial/excess retention, matching approved ledger only, immutable original, retries/concurrency, cash race, rollback/recovery, invoice/finance/alerts and role guards. No Supabase writes or money movement.`)
if(postgres)await globalThis.guaranteeFeePg.close()
if(process.argv.includes('--preview')){
 if(postgres)throw new Error('Browser fixture uses isolated SQLite only')
 state.active=true;state.authenticated=true;state.role='receptionist'
 const preview=await scenario(200,75)
 const extraDeduction=randomUUID()
 state.deductions.push({id:extraDeduction,reservation_id:preview.reservationId,amount:125,status:'approved',reason:'TEST Seconde retenue pour les mêmes frais'})
 state.entries.push({id:randomUUID(),reservation_id:preview.reservationId,amount:125,kind:'deduction',status:'completed',reference:extraDeduction})
 const initial=(await api.workflowActions()).find(w=>w.id===preview.workflowId)
 const bundle=await build({stdin:{contents:`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {GuaranteeFeeSettlement} from './components/guarantee-fee-settlement';function Preview(){const [workflow,setWorkflow]=useState(${JSON.stringify(initial)}),[busy,setBusy]=useState(false);return <><h1>LOCAL TEST — retained guarantee settles fees</h1><p>No hosted database, real client or money movement.</p><p role="status">Fee status: {workflow.status}; remaining: {workflow.remainingDh} DH</p><GuaranteeFeeSettlement workflow={workflow} busy={busy} onBusy={setBusy} onSettled={async action=>setWorkflow(action)}/></>};createRoot(document.getElementById('root')).render(<Preview/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic'})
 const {createServer}=await import('node:http')
 const server=createServer(async(req,res)=>{
  if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);return}
  if(req.url.startsWith('/api/gestion/operations')){
   let body='';for await(const chunk of req)body+=chunk
   const request=new Request('http://127.0.0.1:3176'+req.url,{method:req.method,headers:{'Content-Type':'application/json',...(req.headers.origin?{origin:req.headers.origin}:{})},...(body?{body}:{})})
   const response=await(req.method==='GET'?api.GET(request):api.PUT(request));res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return
  }
  if(req.url==='/qa-status'){const records=(await api.operationRecords('extraPayment')).filter(r=>r.data.reservationId===preview.reservationId);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({movements:records.length,settled:records.reduce((n,r)=>n+Number(r.data.amount),0),guaranteeEntries:state.entries.length}));return}
  res.setHeader('Content-Type','text/html');res.end('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:18px Arial;padding:30px;max-width:900px;margin:auto}label,button,select{display:block;margin:15px 0}select,button{font:inherit;padding:10px}input{width:22px;height:22px}button:disabled{opacity:.5}</style><main id="root"></main><button onclick="fetch(\'/qa-status\').then(r=>r.json()).then(v=>document.getElementById(\'qa\').textContent=JSON.stringify(v))">TEST refresh ledger status</button><p id="qa"></p><script src="/bundle.js"></script></html>')
 })
 server.listen(3176,'127.0.0.1',()=>console.log('Guarantee fee browser fixture http://127.0.0.1:3176 — actual API and isolated document store, fictional guarantee reads only.'))
}
