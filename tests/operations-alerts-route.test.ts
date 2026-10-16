import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'

test('actual receptionist alerts count private fee settlements without exposing private dossiers',async()=>{
 const state={role:'receptionist',fail:false,method:'Retenue sur franchise assurance',amount:200,direction:'Encaissement',status:'completed'}
 const fixture=`
 export class BackendError extends Error{constructor(message,status){super(message);this.status=status}}
 export function cmsError(e){return Response.json({message:e.message},{status:e.status??503})}
 export async function operationsActor(){return {id:'TEST-staff',role:state.role}}
 export function requireOperationAccess(actor,kind){if(actor.role!=='owner'&&['document','partner','extraPayment','invoice','expense'].includes(kind))throw new BackendError('Owner only',403)}
 export async function operationsCatalog(){return {vehicles:[],customers:[],reservations:[{id:'booking',booking_reference:'BTM-TEST',customerName:'TEST',vehicleName:'QA car',status:'completed',pickup_at:'2026-10-01T09:00:00Z',return_at:'2026-10-05T09:00:00Z',total_amount:1170,paid:1170}]}}
 export async function operationRecords(){if(state.fail)throw new BackendError('Read failed',503);return [
 {id:'settlement',kind:'extraPayment',data:{reservationId:'booking',amount:state.amount,direction:state.direction,method:state.method,reference:'PRIVATE_PAYMENT_REFERENCE'}},
 {id:'document',kind:'document',data:{retentionDate:'2000-01-01',category:'PRIVATE_DOC_SECRET',title:'PRIVATE_DOC_SECRET'}},
 {id:'partner',kind:'partner',data:{status:'Confirmé',insuranceExpiry:'2000-01-01',partnerAgency:'PRIVATE_PARTNER_SECRET',registration:'PRIVATE_PARTNER_SECRET'}}]}
 export async function signedReservationIds(){return []}
 export async function workflowActions(){return [{id:'workflow',sourceId:'inspection',reservationId:'booking',amountDh:200,status:state.status}]}
 export const operationById=async()=>({kind:'document'});
 export const validOrigin=()=>true;
 export const operationFiles=async()=>[];
 export const saveOperation=()=>{},removeOperation=()=>{},invoiceSettings=()=>{},saveInvoiceSettings=()=>{},invoiceDraft=()=>{},workflowForSource=()=>{},decideWorkflowAction=()=>{},collectWorkflowAction=()=>{},saveContractDetails=()=>{},preparedContractDetails=()=>{},createAdminClient=()=>{},casablancaTimeToIso=()=>{},assignPartnerVehicle=()=>{},releasePartnerVehicle=()=>{},ensureInspectionDrafts=()=>{},guaranteeFeeOptions=()=>{},settleReturnFeesFromGuarantee=()=>{};
 `
 const bundle=await build({entryPoints:['app/api/gestion/operations/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'alert-route-fixture',setup(b){
  b.onResolve({filter:/^@\/lib\/|content\/route$/},a=>a.path==='@/lib/operations'?null:({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:fixture}))
 }}]})
 const module={exports:{} as {GET:(request:Request)=>Promise<Response>}}
 new Function('module','exports','state','require',bundle.outputFiles[0].text)(module,module.exports,state,createRequire(`${process.cwd()}/package.json`))
 const read=()=>module.exports.GET(new Request('https://qa.test/api/gestion/operations'))
 for(const method of ['Retenue sur franchise assurance','Espèces']){
  state.method=method
  const response=await read(),body=await response.json()
  assert.equal(response.status,200)
  assert.equal(response.headers.get('Cache-Control'),'private, no-store')
  assert.equal(body.alerts.some((a:{title:string})=>a.title==='Frais de retour à encaisser'),false,'A settled fee must not reappear for receptionist')
  assert.doesNotMatch(JSON.stringify(body),/PRIVATE_|"records"|"items"|Facture prête/)
 }
 state.status='approved';state.amount=75
 let body=await (await read()).json()
 assert.match(body.alerts.find((a:{title:string})=>a.title==='Frais de retour à encaisser').detail,/125\.00 DH/)
 assert.match(body.alerts[0].href,/dossier=inspection/)
 state.direction='Remboursement';state.amount=25
 body=await (await read()).json()
 assert.match(body.alerts.find((a:{title:string})=>a.title==='Frais de retour à encaisser').detail,/225\.00 DH/)
 assert.equal((await module.exports.GET(new Request('https://qa.test/api/gestion/operations?kind=document'))).status,403)
 state.fail=true
 assert.equal((await read()).status,503,'Unreadable settlement ledger must not fabricate unpaid balance')
})
