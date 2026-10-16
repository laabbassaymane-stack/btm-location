import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('staff booking and client lists retain old rows and full balances under response caps',async()=>{
 const id=(n:number)=>String(n).padStart(8,'0')
 const state={active:true,authenticated:true,failure:false,reads:0}
 const rows=Array.from({length:1005},(_,n)=>({id:id(n+1),created_at:new Date(Date.UTC(2026,0,1,0,n)).toISOString(),booking_reference:'TEST-'+n,full_name:'TEST '+n,phone:'0699990000',email:null,reservations:[{count:2}],pickup_at:'2026-11-01T10:00:00Z',return_at:'2026-11-04T10:00:00Z',pickup_location:'agency',return_location:'agency',status:'confirmed',total_amount:900,customer:{full_name:'TEST',phone:'0699990000'},vehicle:{brand:'TEST',model:'Car'},payments:[{amount:1,status:'completed',direction:'payment'}]}))
 const payments=Array.from({length:205},(_,n)=>({id:id(2000+n),reservation_id:id(1),amount:1,status:'completed',direction:n===204?'refund':'payment',receipt_snapshot:null}))
 const db={auth:{async getClaims(){return {data:{claims:{sub:state.authenticated?'staff':null}},error:null}}},from(table:string){let after='',take=1000;const q={select(){return q},eq(){return q},gt(_k:string,v:string){after=v;return q},order(){return q},limit(n:number){take=n;return q},async single(){return {data:{role:'receptionist',is_active:state.active},error:null}},then(resolve:(v:unknown)=>unknown,reject:(e:unknown)=>unknown){state.reads++;return Promise.resolve(state.failure&&after?{data:null,error:{message:'offline'}}:{data:(table==='payments'?payments:rows).filter(r=>r.id>after).slice(0,Math.min(take,100)),error:null}).then(resolve,reject)}};return q}}
 const bundle=await build({entryPoints:['app/api/gestion/data/[...segments]/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
  b.onResolve({filter:/^@\//},a=>/\/(database-pages|admin-directory|payment-movement|reservation-readiness)$/.test(a.path)?undefined:{path:a.path,namespace:'fixture'})
  b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path.endsWith('supabase/server')?'export function createClient(){return fixtureDb}':path.endsWith('supabase/admin')?'export function createAdminClient(){return fixtureDb}':path.endsWith('partner-vehicle')?'export function partnerPublicVehicle(){return null}':path.endsWith('reservation-time-display')?'export function reservationTimeDisplay(){return {}}':path.endsWith('reservation-readiness-store')?'export function requireReservationReadiness(){}':path.endsWith('payments/route')?'export function POST(){}':'export function backendEndpoint(){};export function backendFetch(){};export function backendJson(){};export function currentStaff(){};export function publicError(){return Response.json({message:"Unavailable"},{status:503})};export function unwrapList(){};export function validOrigin(){return true}'}))
 }}]})
 const module={exports:{} as {GET:(r:Request,c:{params:Promise<{segments:string[]}>})=>Promise<Response>}}
 new Function('module','exports','fixtureDb','process',bundle.outputFiles[0].text)(module,module.exports,db,{env:{NEXT_PUBLIC_SUPABASE_URL:'https://test.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'TEST'}})
 const get=(resource:string)=>module.exports.GET(new Request('https://test.local/api/gestion/data/'+resource),{params:Promise.resolve({segments:[resource]})})
 const bookings=await get('reservations');assert.equal(bookings.status,200);const list=await bookings.json()
 assert.equal(list.length,1005);assert.equal(list.at(-1).id,id(1));assert.equal(list.at(-1).paidDh,203)
 const clients=await get('clients');assert.equal(clients.status,200);const customers=await clients.json();assert.equal(customers.length,1005);assert.ok(customers.every((c:{reservationCount:number})=>c.reservationCount===2))
 state.failure=true;assert.equal((await get('reservations')).status,503);assert.equal((await get('clients')).status,503)
 state.active=false;const reads=state.reads;assert.equal((await get('reservations')).status,403);assert.equal((await get('clients')).status,403);assert.equal(state.reads,reads)
 state.authenticated=false;assert.equal((await get('reservations')).status,401);assert.equal((await get('clients')).status,401)
})
