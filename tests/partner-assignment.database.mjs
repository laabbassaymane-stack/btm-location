import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(import.meta.url),paths=[process.cwd(),resolve('tmp/partner-db-review')];
const {PGlite}=require(require.resolve('@electric-sql/pglite',{paths}));
const {btree_gist}=require(require.resolve('@electric-sql/pglite/contrib/btree_gist',{paths}));
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {mkdirSync} from 'node:fs';
const db=new PGlite({extensions:{btree_gist}});
await db.exec(`create schema extensions; create schema auth; create role anon; create role authenticated; create role service_role bypassrls;
create table auth.users(id uuid primary key,email text); create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema public,auth to anon,authenticated,service_role;`);
for(const name of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort()){
 try{await db.exec(readFileSync('supabase/migrations/'+name,'utf8'))}catch(e){console.error('Migration failure:',name,e.message);process.exit(1)}
}
console.log('All migrations applied on isolated PostgreSQL.');
const owner=randomUUID(),staff=randomUUID(),customer=randomUUID();
await db.query('insert into auth.users(id) values($1),($2)',[owner,staff]);
await db.query("insert into public.profiles(id,full_name,role) values($1,'Owner','owner'),($2,'Staff','receptionist')",[owner,staff]);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
await db.query("insert into public.customers(id,full_name,phone) values($1,'TEST Partner','0600000000')",[customer]);
async function car(){const id=randomUUID();await db.query("insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values($1,$2,'TEST','Original',$3,'SUV','manual','diesel',5,100,5000,'active')",[id,'test-'+id,'CAR-'+id]);return id}
async function reservation(vehicle,status='confirmed'){return(await db.query("insert into public.reservations(customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status,pricing_snapshot) values($1,$2,now()+interval '10 days',now()+interval '13 days','agency','agency',100,300,$3,'{\"checkoutMethod\":\"pay_later\"}') returning *",[customer,vehicle,status])).rows[0]}
// Confirmation must aggregate actual payments without confusing the RPC output
// parameter reservation_id with the payments table column of the same name.
const advanceBooking=await reservation(await car(),'pending');
await db.query("update public.reservations set status='pending',required_advance=90,pricing_snapshot='{\"checkoutMethod\":\"deposit\"}' where id=$1",[advanceBooking.id]);
await db.query("insert into public.payments(reservation_id,direction,status,method,amount,recorded_by) values($1,'payment','pending','bank_transfer',90,$2)",[advanceBooking.id,owner]);
await assert.rejects(db.query("select public.staff_update_reservation($1,'confirmed',null)",[advanceBooking.id]),/advance_required/,'an unverified transfer does not satisfy the advance');
assert.equal((await db.query('select status from public.reservations where id=$1',[advanceBooking.id])).rows[0].status,'pending');
assert.equal((await db.query('select count(*)::int as n from public.reservation_sms_notifications where reservation_id=$1',[advanceBooking.id])).rows[0].n,0,'a failed confirmation does not enqueue a SMS');
await db.query("insert into public.payments(reservation_id,direction,status,method,amount,recorded_by) values($1,'payment','completed','cash',90,$2)",[advanceBooking.id,owner]);
const confirmedAdvance=await db.query("select * from public.staff_update_reservation($1,'confirmed','TEST confirmation with advance')",[advanceBooking.id]);
assert.equal(confirmedAdvance.rows[0].reservation_id,advanceBooking.id);
assert.equal((await db.query('select status from public.reservations where id=$1',[advanceBooking.id])).rows[0].status,'confirmed');
const original=await car(),b1=await reservation(original),b2=await reservation(await car()),b3=await reservation(await car());
const vehicle={vehicleName:'Renault Clio',registration:'999-A-6',insuranceExcess:'5000',insuranceExpiry:'2099-12-31',startsAt:new Date(b1.pickup_at).toISOString(),endsAt:new Date(new Date(b1.return_at).getTime()+60000).toISOString(),partnerAgency:'SECRET-AGENCY'};
const op=randomUUID();
// Run the real administrative route against rows read from the isolated SQL database.
mkdirSync('tmp',{recursive:true});
const routeBundle=resolve('tmp/partner-vehicle-list-'+randomUUID()+'.cjs');
await build({entryPoints:['app/api/gestion/data/[...segments]/route.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',outfile:routeBundle,plugins:[{name:'vehicle-list-db',setup(b){
 b.onResolve({filter:/confirmation-sms-store$/},()=>({path:'sms',namespace:'vehicle-list-test'}));
 b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'db',namespace:'vehicle-list-test'}));
 b.onResolve({filter:/admin-backend$/},()=>({path:'backend',namespace:'vehicle-list-test'}));
 b.onResolve({filter:/gestion\/payments\/route$/},()=>({path:'payments',namespace:'vehicle-list-test'}));
 b.onLoad({filter:/.*/,namespace:'vehicle-list-test'},a=>({contents:a.path==='sms'?`export async function processConfirmationSms(){return {enabled:false,processed:0}}`:a.path==='db'?`export function createClient(){return globalThis.partnerVehicleListDb}export function createAdminClient(){return globalThis.partnerVehicleListDb}`:a.path==='payments'?`export function POST(){throw new Error('unexpected payment')}`:`export const backendEndpoint=()=>null;export const backendFetch=()=>{};export const backendJson=()=>{};export const currentStaff=()=>{};export const publicError=()=>{};export const unwrapList=()=>{};export const validOrigin=()=>true;` }));
}}]});
globalThis.partnerVehicleListDb={auth:{async getClaims(){return {data:{claims:{sub:owner}},error:null}}},from(table){
 assert.ok(['profiles','vehicles','reservations'].includes(table));
 let columns='*',single=false;const filters=[],parameters=[];
 const query={select(value){columns=value;return query},eq(key,value){parameters.push(value);filters.push(`${key}=$${parameters.length}`);return query},in(key,values){const slots=values.map(value=>{parameters.push(value);return `$${parameters.length}`});filters.push(`${key} IN (${slots.join(',')})`);return query},order(){return query},single(){single=true;return query},async then(fulfilled,rejected){try{const result=await db.query(`SELECT ${columns} FROM public.${table}${filters.length?' WHERE '+filters.join(' AND '):''}`,parameters);return fulfilled({data:single?result.rows[0]:result.rows,error:null})}catch(error){return rejected(error)}}};return query;
}};
const vehicleListApi=require(routeBundle);
async function originalVehicleStatus(){const response=await vehicleListApi.GET(new Request('http://localhost/api/gestion/data/vehicles'),{params:Promise.resolve({segments:['vehicles']})});assert.equal(response.status,200);return (await response.json()).find(car=>car.id===original).status}
assert.equal(await originalVehicleStatus(),'reserved');
const assign=(b,o,v=vehicle,actor=owner)=>db.query('select public.assign_partner_vehicle($1,$2,$3,$4,$5::jsonb) as result',[actor,o,b.id,b.updated_at,JSON.stringify(v)]);
await assert.rejects(assign(b1,op,vehicle,staff),/owner_required/);
await assert.rejects(assign(b1,op,{...vehicle,insuranceExcess:'4999'}),/partner_franchise_mismatch/);
await assert.rejects(assign(b1,op,{...vehicle,endsAt:vehicle.startsAt}),/partner_invalid/);
await assert.rejects(assign({...b1,updated_at:'2000-01-01'},op),/reservation_changed/);
await db.query("insert into public.reservation_holds(reservation_id,vehicle_id,starts_at,ends_at,expires_at) values($1,$2,$3,$4,now()+interval '10 minutes')",[b1.id,original,b1.pickup_at,b1.return_at]);
await assign(b1,op);
let stored=(await db.query('select * from public.reservations where id=$1',[b1.id])).rows[0];
assert.equal(stored.vehicle_id,original);assert.equal(stored.fleet_vehicle_id,null);assert.equal(stored.total_amount,b1.total_amount);assert.equal(stored.franchise_assurance_amount,b1.franchise_assurance_amount);assert.equal(stored.actual_vehicle.vehicleName,'Renault Clio');assert.equal(stored.actual_vehicle.partnerAgency,undefined);
assert.equal(await originalVehicleStatus(),'available','administrative vehicle list releases the original while SQL retains historical vehicle_id');
assert.ok((await db.query('select released_at from public.reservation_holds where reservation_id=$1',[b1.id])).rows[0].released_at);
assert.equal((await assign(b1,op)).rows[0].result.replayed,true);
await assert.rejects(assign(b2,randomUUID(),{...vehicle,registration:'999 a /6'}),/conflicting key/);
await assert.rejects(db.query("update public.reservations set return_at=return_at+interval '1 day' where id=$1",[b1.id]),/partner_assignment_frozen/);
await assert.rejects(db.query("update public.reservations set actual_vehicle='{}' where id=$1",[b1.id]),/partner_assignment_invalid/);
// Actual booking RPC can reserve the released original; no CMS approximation.
const checkout=await db.query("select * from public.create_public_reservation($1,$2,$3,'agency','agency',null,null,'fr','deposit','TEST New','0600000001',null,null,100,0,300,90,'[]','{\"checkoutMethod\":\"pay_later\"}',now()+interval '10 minutes')",[original,b1.pickup_at,b1.return_at]);
assert.equal(checkout.rows.length,1);
await db.query("update public.reservation_holds set released_at=now() where reservation_id=$1",[checkout.rows[0].reservation_id]);
await db.query("update public.reservations set status='cancelled' where id=$1",[checkout.rows[0].reservation_id]);
const replacementBooking=await reservation(original);
await assert.rejects(db.query('select public.release_partner_vehicle($1,$2)',[owner,op]),/original_vehicle_unavailable/);
assert.equal((await db.query('select partner_operation_id from public.reservations where id=$1',[b1.id])).rows[0].partner_operation_id,op);
await db.query("update public.reservations set status='cancelled' where id=$1",[replacementBooking.id]);
await db.query('select public.release_partner_vehicle($1,$2)',[owner,op]);
assert.equal((await db.query('select fleet_vehicle_id from public.reservations where id=$1',[b1.id])).rows[0].fleet_vehicle_id,original);
assert.equal(await originalVehicleStatus(),'reserved','administrative vehicle list reserves the original again after restoration');
await assert.rejects(assign(b1,op),/partner_request_changed/);
const outcomes=await Promise.allSettled([assign(b2,randomUUID(),{...vehicle,registration:'EXT-2'}),assign(b3,randomUUID(),{...vehicle,registration:' ext /2 '})]);
assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1,'only one competing assignment commits');
const b4=await reservation(await car()),op4=randomUUID();
await db.query('update public.reservations set contract_prepared_at=now() where id=$1',[b4.id]);
await assert.rejects(assign(b4,op4,{...vehicle,registration:'EXT-4'}),/reservation_changed|partner_assignment_blocked/);
await db.query('update public.reservations set contract_prepared_at=null where id=$1',[b4.id]);
const fresh4=(await db.query('select * from public.reservations where id=$1',[b4.id])).rows[0];
await assign(fresh4,op4,{...vehicle,registration:'EXT-4'});
await db.query('select public.freeze_reservation_contract($1,$2)',[b4.id,b4.public_token]);
await assert.rejects(db.query('select public.release_partner_vehicle($1,$2)',[owner,op4]),/partner_assignment_blocked/);
// The freed original can be immobilized; handover still checks real rental/guarantee funds.
await db.query("insert into public.vehicle_blocks(vehicle_id,starts_at,ends_at,reason,created_by) values($1,$2,$3,'TEST maintenance',$4)",[b4.vehicle_id,b4.pickup_at,b4.return_at,owner]);
await assert.rejects(db.query("select public.staff_update_reservation($1,'in_progress',null)",[b4.id]),/rental_balance_required|franchise_assurance_required/);
await db.query("insert into public.payments(reservation_id,direction,status,method,amount,recorded_by) values($1,'payment','completed','cash',300,$2)",[b4.id,owner]);
await db.query("insert into public.guarantee_entries(reservation_id,request_key,request,kind,status,amount,method,reason,recorded_by,verified_at) values($1,$2,'{}','collection','completed',5000,'cash','TEST received',$3,now())",[b4.id,randomUUID(),owner]);
await db.query("select public.staff_update_reservation($1,'in_progress',null)",[b4.id]);
await db.query("select public.staff_update_reservation($1,'completed',null)",[b4.id]);
assert.equal((await db.query('select active from public.partner_vehicle_assignments where operation_id=$1',[op4])).rows[0].active,false);
await db.query("update public.reservations set internal_notes='TEST after completion' where id=$1",[b4.id]);
assert.equal((await db.query("select has_function_privilege('authenticated','public.assign_partner_vehicle(uuid,uuid,uuid,timestamptz,jsonb)','EXECUTE') as allowed")).rows[0].allowed,false);
await db.exec('set role authenticated');
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[staff]);
assert.equal((await db.query('select * from public.partner_vehicle_assignments')).rows.length,0);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
assert.ok((await db.query('select * from public.partner_vehicle_assignments')).rows.length>0);
await db.exec('reset role');
console.log('PASS PostgreSQL : libération/réutilisation réelle, immatriculations normalisées, conflits, restauration sûre, périodes figées, contrats, clôture, RLS et contrôles de remise conservés.');
// SMS outbox: status transition is atomic, one event per reservation, no duplicate claims.
assert.equal((await db.query('select count(*)::int as n from public.reservation_sms_notifications where reservation_id=$1',[advanceBooking.id])).rows[0].n,1);
await db.query("select public.staff_update_reservation($1,'confirmed',null)",[advanceBooking.id]);
assert.equal((await db.query('select count(*)::int as n from public.reservation_sms_notifications where reservation_id=$1',[advanceBooking.id])).rows[0].n,1);
await db.query("update public.reservation_sms_notifications set status='skipped' where reservation_id<>$1",[advanceBooking.id]);
const firstClaim=await db.query('select * from public.claim_reservation_confirmation_sms(1)');
assert.equal(firstClaim.rows.length,1);assert.equal(firstClaim.rows[0].reservation_id,advanceBooking.id);
assert.equal((await db.query('select * from public.claim_reservation_confirmation_sms(1)')).rows.length,0);
assert.deepEqual(Object.keys(firstClaim.rows[0].payload).sort(),['pickupAt','reference','returnAt']);
await db.query("update public.reservation_sms_notifications set claimed_at=now()-interval '6 minutes' where reservation_id=$1",[advanceBooking.id]);
assert.equal((await db.query('select * from public.claim_reservation_confirmation_sms(1)')).rows.length,0);
assert.equal((await db.query('select status from public.reservation_sms_notifications where reservation_id=$1',[advanceBooking.id])).rows[0].status,'unknown');
assert.equal((await db.query("select has_function_privilege('authenticated','public.claim_reservation_confirmation_sms(integer)','EXECUTE') as allowed")).rows[0].allowed,false);
await db.exec('set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[staff]);
assert.equal((await db.query('select * from public.reservation_sms_notifications')).rows.length,0);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
assert.ok((await db.query('select * from public.reservation_sms_notifications')).rows.length>0);
await db.exec('reset role');
console.log('PASS SMS outbox: atomic event, unique confirmation, exclusive claim, ambiguous sends never retried, owner-only access.');
await db.close();
