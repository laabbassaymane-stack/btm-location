import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFileSync,readdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url),paths=[process.cwd(),resolve('tmp/partner-db-review')]
const {PGlite}=require(require.resolve('@electric-sql/pglite',{paths}))
const {btree_gist}=require(require.resolve('@electric-sql/pglite/contrib/btree_gist',{paths}))
const db=new PGlite({extensions:{btree_gist}})
await db.exec(`create schema extensions;create schema auth;create role anon;create role authenticated;create role service_role bypassrls;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema public,auth to anon,authenticated,service_role;`)
for(const file of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+file,'utf8'))
const staff=randomUUID(),owner=randomUUID(),vehicle=randomUUID(),client=randomUUID(),booking=randomUUID()
await db.query('insert into auth.users(id) values($1),($2)',[staff,owner])
await db.query("insert into public.profiles(id,full_name,role,is_active) values($1,'TEST Staff','receptionist',true),($2,'TEST Owner','owner',true)",[staff,owner])
await db.query("insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values($1,$2,'TEST','Hardening',$3,'SUV','manual','diesel',5,100,1000,'active')",[vehicle,'hardening-'+vehicle,vehicle])
await db.query("insert into public.customers(id,full_name,phone) values($1,'TEST Hardening','0600000000')",[client])
await db.query("insert into public.reservations(id,customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status,pricing_snapshot) values($1,$2,$3,now()+interval '10 days',now()+interval '13 days','agency','agency',100,300,'confirmed','{\"checkoutMethod\":\"pay_later\"}')",[booking,client,vehicle])
for(const role of ['anon','authenticated','service_role'])assert.equal((await db.query("select has_function_privilege($1,'public.finalize_demo_payment(uuid,uuid,text,text)','EXECUTE') allowed",[role])).rows[0].allowed,false)
for(const fn of ['collect_staff_payment_internal(jsonb)','manage_franchise_assurance_internal(jsonb)','server_update_rental_status(uuid,uuid,public.reservation_status,text)'])assert.equal((await db.query('select has_function_privilege($1,$2,\'EXECUTE\') allowed',['authenticated','public.'+fn])).rows[0].allowed,false)
await db.exec('set role authenticated')
await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[staff])
const payment={reservationId:booking,requestKey:randomUUID(),amountDh:300,method:'cash'}
for(const confirmed of [undefined,false,'true',1])await assert.rejects(db.query('select public.collect_staff_payment($1)',[JSON.stringify({...payment,confirmed})]),/receipt_confirmation_required/)
const paid=(await db.query('select public.collect_staff_payment($1) id',[JSON.stringify({...payment,confirmed:true})])).rows[0].id
assert.equal((await db.query('select public.collect_staff_payment($1) id',[JSON.stringify({...payment,confirmed:true})])).rows[0].id,paid)
const guarantee={reservationId:booking,requestKey:randomUUID(),action:'collect',amountDh:1000,method:'cash',reason:'TEST receipt verified'}
await assert.rejects(db.query('select public.manage_franchise_assurance($1)',[JSON.stringify(guarantee)]),/receipt_confirmation_required/)
const received=(await db.query('select public.manage_franchise_assurance($1) id',[JSON.stringify({...guarantee,confirmed:true})])).rows[0].id
assert.equal((await db.query('select public.manage_franchise_assurance($1) id',[JSON.stringify({...guarantee,confirmed:true})])).rows[0].id,received)
await assert.rejects(db.query("select public.staff_update_reservation($1,'in_progress',null)",[booking]),/server_readiness_required/)
await assert.rejects(db.query("select public.server_update_rental_status($1,$2,'in_progress',null)",[staff,booking]),/permission denied/)
await db.exec('reset role;set role service_role')
await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','service_role',false)",[owner])
await db.query("select public.server_update_rental_status($1,$2,'in_progress','TEST verified immutable documents')",[staff,booking])
assert.equal((await db.query('select auth.uid() id')).rows[0].id,owner,'trusted call restores its caller claims')
await db.exec('reset role')
assert.equal((await db.query('select updated_by from public.reservations where id=$1',[booking])).rows[0].updated_by,staff)
assert.equal((await db.query("select count(*)::int n from public.audit_logs where record_id=$1 and action='HANDOVER' and changed_by=$2",[booking,staff])).rows[0].n,1)
await db.exec('set role authenticated')
await db.query("select set_config('request.jwt.claim.role','authenticated',false),set_config('request.jwt.claim.sub',$1,false)",[staff])
await assert.rejects(db.query("select public.staff_update_reservation($1,'completed',null)",[booking]),/server_readiness_required/)
await db.exec('reset role')
await db.query('update public.profiles set is_active=false where id=$1',[staff])
await db.exec('set role service_role')
await db.query("select set_config('request.jwt.claim.role','service_role',false)")
await assert.rejects(db.query("select public.server_update_rental_status($1,$2,'completed',null)",[staff,booking]),/staff_required/)
await db.close()
console.log('PASS fresh PostgreSQL: direct handover/closure blocked, server-only actor validation, audit attribution, receipt attestations, immutable retry keys and demo grant revocation.')
