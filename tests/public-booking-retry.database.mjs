import {createRequire} from 'node:module'
import {readFileSync,readdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url),{PGlite}=require('@electric-sql/pglite'),{btree_gist}=require('@electric-sql/pglite/contrib/btree_gist')
const db=new PGlite({extensions:{btree_gist}})
await db.exec(`create schema extensions;create schema auth;create role anon;create role authenticated;create role service_role bypassrls;
create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema public,auth to anon,authenticated,service_role;`)
for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+file,'utf8'))
const vehicle=randomUUID(),key=randomUUID(),hash='a'.repeat(64)
await db.query("insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values($1,$2,'TEST','Retry',$3,'SUV','manual','diesel',5,300,2000,'active')",[vehicle,'retry-'+vehicle,vehicle])
const pickup=new Date(Date.now()+10*86400000).toISOString(),returned=new Date(Date.now()+13*86400000).toISOString()
const request={p_vehicle_id:vehicle,p_pickup_at:pickup,p_return_at:returned,p_pickup_location:'agency',p_return_location:'agency',p_delivery_address:'',p_flight_number:'',p_locale:'fr',p_payment_mode:'full',p_customer_name:'TEST Retry',p_customer_phone:'0600000000',p_customer_email:'',p_customer_message:'TEST ONLY',p_daily_rate:300,p_delivery_fee:0,p_total_amount:900,p_required_advance:900,p_selected_options:[],p_pricing_snapshot:{checkoutMethod:'pay_later'},p_hold_expires_at:new Date(Date.now()+15*60000).toISOString()}
const call=async(k,h,p)=>(await db.query('select * from public.create_public_reservation_once($1,$2,$3)',[k,h,p===null?null:JSON.stringify(p)])).rows
assert.deepEqual(await call(key,hash,null),[],'Probe must not create a record')
await db.exec('set role service_role')
const first=(await call(key,hash,request))[0]
assert.equal(Number(first.payment_amount),900);assert.equal(first.checkout_method,'pay_later')
const replay=(await call(key,hash,{...request,p_total_amount:999,p_required_advance:999}))[0]
assert.deepEqual(replay,first,'Replay must return original booked price, not a recomputed price')
assert.deepEqual((await call(key,hash,null))[0],first)
await assert.rejects(call(key,'b'.repeat(64),request),/booking_retry_changed/)
const parallel=await Promise.all([call(key,hash,request),call(key,hash,request)])
assert.deepEqual(parallel[0],parallel[1])
await db.exec('reset role')
for(const table of ['customers','reservations','reservation_holds','public_booking_requests'])assert.equal(Number((await db.query(`select count(*) n from public.${table}`)).rows[0].n),1)
assert.equal(Number((await db.query('select count(*) n from public.reservation_holds where released_at is null')).rows[0].n),0,'Pay-later creation must release hold in the same transaction')
assert.equal(Number((await db.query('select count(*) n from public.payments')).rows[0].n),0)
for(const role of ['anon','authenticated']){
 assert.equal((await db.query("select has_function_privilege($1,'public.create_public_reservation_once(uuid,text,jsonb)','execute') allowed",[role])).rows[0].allowed,false)
 assert.equal((await db.query("select has_table_privilege($1,'public.public_booking_requests','select') allowed",[role])).rows[0].allowed,false)
}
await db.exec(`create function public.test_reject_booking_identity() returns trigger language plpgsql as $$begin raise exception 'TEST identity write failed';end$$;
create trigger test_reject_booking_identity before insert on public.public_booking_requests for each row execute function public.test_reject_booking_identity();`)
const secondKey=randomUUID()
await assert.rejects(call(secondKey,hash,request),/TEST identity write failed/)
assert.equal(Number((await db.query('select count(*) n from public.reservations')).rows[0].n),1,'Failure after creation must roll back the new booking and client')
assert.equal(Number((await db.query('select count(*) n from public.customers')).rows[0].n),1)
await db.exec('drop trigger test_reject_booking_identity on public.public_booking_requests')
assert.equal((await call(secondKey,hash,request)).length,1)
assert.equal(Number((await db.query('select count(*) n from public.reservations')).rows[0].n),2)
await db.close()
console.log('PASS public retry PostgreSQL: read-only recovery, one unchanged request/price, changed retry rejection, atomic hold release, zero payments, private grants and full rollback/retry after injected identity-write failure. Parallel calls use one PGlite connection; not a multi-connection race proof.')
