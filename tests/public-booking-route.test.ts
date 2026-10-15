import assert from 'node:assert/strict'
import {test} from 'node:test'
import {build} from 'esbuild'

async function fixture(){
 const state={contentReads:0,writes:0,args:null as unknown}
 const bundle=await build({entryPoints:['app/api/reservations/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'public-booking-fixture',setup(b){
  b.onResolve({filter:/^@\/(lib\/cms-store|lib\/supabase\/admin)$/},a=>({path:a.path,namespace:'fixture'}))
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('cms-store')?`export async function publicContent(){state.contentReads++;return {agency:{payment:{allowedModes:['deposit','full'],depositPercent:30}},pickupLocations:[{id:'agency',fee:0}],rentalOptions:[],discountTiers:[]}}`:`export function createAdminClient(){return {from(){return {select(){return this},eq(){return this},is(){return Promise.resolve({error:null})},update(){return this},async maybeSingle(){return {data:{id:'vehicle',daily_rate:300,security_deposit:2000,status:'active'},error:null}}}},async rpc(name,args){state.writes++;state.args=args;return {data:[{reservation_id:'booking',public_token:'personal-token',booking_reference:'TEST-BOOKING',hold_expires_at:'future'}],error:null}}}}`}))
 }}]})
 const module={exports:{} as {POST:(request:Request)=>Promise<Response>}}
 new Function('module','exports','state',bundle.outputFiles[0].text)(module,module.exports,state)
 const start=Date.now()+10*86400000
 const valid={vehicleSlug:'test-car',pickupAt:new Date(start).toISOString(),returnAt:new Date(start+3*86400000).toISOString(),pickupLocation:'agency',returnLocation:'agency',locale:'fr',optionIds:[],paymentMode:'full',checkoutMethod:'pay_later',termsAccepted:true,customer:{name:'TEST Client',phone:'0600000000',email:'',message:''}}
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
 assert.equal((await f.send({...f.valid,checkoutMethod:'online'})).status,503)
 assert.equal((await f.send({...f.valid,termsAccepted:false})).status,400)
 assert.equal(f.state.writes,1)
})
