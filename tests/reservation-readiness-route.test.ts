import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {checkReservationReadiness} from '../lib/reservation-readiness'

test('actual status route rejects missing documents before RPC, fails closed and preserves existing updates',async()=>{
  const f={authenticated:true,active:true,visible:true,lookupError:false,storeError:false,current:'confirmed',
    signed:false,phase:'Départ',validated:false,rpcCalls:0}
  const id='11111111-1111-4111-8111-111111111111'
  const bundle=await build({entryPoints:['app/api/gestion/data/[...segments]/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'fixture',setup(b){
    b.onResolve({filter:/^@\//},a=>a.path.endsWith('/reservation-readiness')||a.path.endsWith('/payment-movement')||a.path.endsWith('/database-pages')?undefined:{path:a.path,namespace:'fixture'})
    b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({resolveDir:process.cwd(),contents:
      path.endsWith('supabase/server')?`export async function createClient(){return {auth:{async getClaims(){return {data:{claims:{sub:f.authenticated?'staff':null}},error:null}}},from(table){return {select(){return this},eq(){return this},async single(){return {data:{role:'receptionist',is_active:f.active},error:null}},async maybeSingle(){return {data:f.visible?{status:f.current}:null,error:f.lookupError?new Error('lookup'):null}}}},async rpc(){f.rpcCalls++;return {data:[{reservation_id:'${id}'}],error:null}}}}`:
      path.endsWith('supabase/admin')?`export function createAdminClient(){return {async rpc(name,args){if(name!=='server_update_rental_status'||args.p_actor!=='staff')throw new Error('invalid trusted actor');f.rpcCalls++;return {data:[{reservation_id:'${id}'}],error:null}}}}`:
      path.endsWith('reservation-readiness-store')?`import {checkReservationReadiness} from '@/lib/reservation-readiness';export async function requireReservationReadiness(id,current,target){if(f.storeError)throw new Error('offline');checkReservationReadiness(id,current,target,f.validated?[{id:'i',kind:'inspection',data:{reservationId:id,phase:f.phase,status:'Validé',clientApproved:true},signature:'test'}]:[],f.signed?[id]:[])}`:
      path.endsWith('partner-vehicle')?`export function partnerPublicVehicle(){return null}`:
      path.endsWith('reservation-time-display')?`export function reservationTimeDisplay(){return {}}`:
      path.endsWith('admin-directory')?`export function toStaffAccounts(){return []};export function toStaffClients(){return []}`:
      path.endsWith('payments/route')?`export function POST(){throw new Error('unexpected payment')}`:
      `export function validOrigin(){return true};export function backendEndpoint(){};export function backendFetch(){};export function backendJson(){};export function currentStaff(){};export function publicError(){};export function unwrapList(){}`
    }))
  }}]})
  const module={exports:{} as {PATCH:(r:Request,c:{params:Promise<{segments:string[]}>})=>Promise<Response>}}
  new Function('module','exports','f','check',bundle.outputFiles[0].text)(module,module.exports,f,checkReservationReadiness)
  const request=(status?:string)=>module.exports.PATCH(new Request(`https://btm.test/api/gestion/data/reservations/${id}`,{
    method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(status?{status}:{notes:'test notes'}),
  }),{params:Promise.resolve({segments:['reservations',id]})})
  assert.equal((await request('active')).status,409);assert.equal(f.rpcCalls,0)
  f.signed=true;assert.equal((await request('active')).status,409);assert.equal(f.rpcCalls,0)
  f.validated=true;assert.equal((await request('active')).status,200);assert.equal(f.rpcCalls,1)
  f.current='in_progress';assert.equal((await request('completed')).status,409);assert.equal(f.rpcCalls,1)
  f.phase='Retour';assert.equal((await request('completed')).status,200);assert.equal(f.rpcCalls,2)
  f.storeError=true;assert.equal((await request('completed')).status,503);assert.equal(f.rpcCalls,2);f.storeError=false
  f.lookupError=true;assert.equal((await request('completed')).status,503);assert.equal(f.rpcCalls,2);f.lookupError=false
  f.visible=false;assert.equal((await request('active')).status,404);assert.equal(f.rpcCalls,2);f.visible=true
  f.authenticated=false;assert.equal((await request('active')).status,401);assert.equal(f.rpcCalls,2);f.authenticated=true
  f.active=false;assert.equal((await request('active')).status,403);assert.equal(f.rpcCalls,2);f.active=true
  f.current='confirmed';f.signed=false;f.validated=false
  assert.equal((await request()).status,200);assert.equal((await request('confirmed')).status,200)
  assert.equal((await request('cancelled')).status,200)
})
