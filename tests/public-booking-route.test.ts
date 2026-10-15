import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from 'esbuild'
import {createRequire} from 'node:module'

async function fixture(){
 const state={contentReads:0,writes:0,args:null as unknown,saved:null as null|Record<string,unknown>,hash:'',migrated:true}
 const bundle=await build({entryPoints:['app/api/reservations/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'public-booking-fixture',setup(b){
  b.onResolve({filter:/^@\/(lib\/cms-store|lib\/supabase\/admin)$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('cms-store')?`export async function publicContent(){state.contentReads++;return {agency:{payment:{allowedModes:['deposit','full'],depositPercent:30}},pickupLocations:[{id:'agency',fee:0}],rentalOptions:[],discountTiers:[]}}`:`export function createAdminClient(){return {from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:{id:'vehicle',daily_rate:300,security_deposit:2000,status:'active'},error:null}}}},async rpc(name,args){if(name!=='create_public_reservation_once')throw Error('unsafe legacy creation');if(!state.migrated)return {data:null,error:{code:'PGRST202',message:'missing'}};if(state.saved){if(state.hash!==args.p_request_hash)return {data:null,error:{code:'P0001',message:'booking_retry_changed'}};return {data:[state.saved],error:null}};if(!args.p_request)return {data:[],error:null};state.writes++;state.args=args.p_request;state.hash=args.p_request_hash;state.saved={reservation_id:'booking',public_token:'personal-token',booking_reference:'TEST-BOOKING',hold_expires_at:'future',payment_amount:args.p_request.p_required_advance,payment_mode:args.p_request.p_payment_mode,checkout_method:'pay_later'};return {data:[state.saved],error:null}}}}`}))
 }}]})
 const module={exports:{} as {POST:(request:Request)=>Promise<Response>}}
 new Function('module','exports','state','require',bundle.outputFiles[0].text)(module,module.exports,state,createRequire(import.meta.url))
 const start=Date.now()+10*86400000
 const valid={requestKey:'10000000-0000-4000-8000-000000000001',vehicleSlug:'test-car',pickupAt:new Date(start).toISOString(),returnAt:new Date(start+3*86400000).toISOString(),pickupLocation:'agency',returnLocation:'agency',locale:'fr',optionIds:[],paymentMode:'full',checkoutMethod:'pay_later',termsAccepted:true,customer:{name:'TEST Client',phone:'0600000000',email:'',message:''}}
 const send=(body:unknown,headers:HeadersInit={})=>module.exports.POST(new Request('https://test.local/api/reservations',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}))
 return {state,valid,send,post:module.exports.POST}
}

test('public booking rejects malformed and foreign origins before reading configuration or writing',async()=>{
 const f=await fixture()
 for(const origin of ['null','not a URL','https://foreign.local'])assert.equal((await f.send(f.valid,{origin})).status,403)
 assert.equal(f.state.contentReads,0);assert.equal(f.state.writes,0)
})

test('public booking bounds actual request bytes even with missing or false Content-Length',async()=>{
 const f=await fixture(),body={...f.valid,padding:'x'.repeat(21000)}
 const headerCases:HeadersInit[]=[{},{'content-length':'1'}]
 for(const headers of headerCases)assert.equal((await f.send(body,headers)).status,413)
 assert.equal(f.state.contentReads,0);assert.equal(f.state.writes,0)
 const unicode={...f.valid,padding:'é'.repeat(11000)}
 assert.equal((await f.send(unicode)).status,413)
 const malformed=new Request('https://test.local/api/reservations',{method:'POST',body:'{broken'})
 assert.equal((await f.post(malformed)).status,400)
})

test('public booking keeps valid pay-later flow and server-owned price, and rejects forged checkout',async()=>{
 const f=await fixture()
 assert.equal((await f.send({...f.valid,totalAmount:1,dailyRate:1},{origin:'https://test.local'})).status,201)
 assert.equal(f.state.writes,1)
 assert.equal((f.state.args as {p_total_amount:number}).p_total_amount,900)
 const unavailable=await fixture()
 assert.equal((await unavailable.send({...unavailable.valid,checkoutMethod:'online'})).status,503)
 assert.equal((await unavailable.send({...unavailable.valid,termsAccepted:false})).status,400)
 assert.equal(f.state.writes,1)
})

test('unchanged public retry recovers the saved reference before repricing, while changed retries and missing schema fail closed',async()=>{
 const f=await fixture(),created=await f.send(f.valid),original=await created.json()
 assert.equal(created.status,201)
 const replay=await f.send({...f.valid,locale:'en'})
 assert.equal(replay.status,200);assert.deepEqual(await replay.json(),original)
 assert.equal(f.state.writes,1);assert.equal(f.state.contentReads,1)
 assert.equal((await f.send({...f.valid,customer:{...f.valid.customer,name:'Changed'}})).status,409)
 assert.equal((await f.send({...f.valid,requestKey:undefined})).status,400)
 const missing=await fixture();missing.state.migrated=false
 assert.equal((await missing.send(missing.valid)).status,503);assert.equal(missing.state.writes,0)
})
