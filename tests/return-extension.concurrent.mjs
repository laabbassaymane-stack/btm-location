// Explicit opt-in: fresh local Docker database, never a hosted URL or existing DB.
import {spawn,execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
if(!process.argv.includes('--local-docker'))throw Error('Use --local-docker for an isolated local test database')
const container='supabase_db_casa-drive-rental-agency-prototype',database='btm_return_race_'+randomUUID().replaceAll('-','')
execFileSync('docker',['exec',container,'createdb','-U','postgres',database],{encoding:'utf8'})
const args=['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database]
const sql=input=>execFileSync('docker',args,{input,encoding:'utf8',maxBuffer:8*1024*1024})
sql(`create schema extensions;create schema auth;create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema public,auth to anon,authenticated,service_role;`)
for(const file of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())sql(readFileSync('supabase/migrations/'+file,'utf8'))
const owner=randomUUID(),staff=randomUUID(),customer=randomUUID()
sql(`insert into auth.users(id) values('${owner}'),('${staff}');insert into public.profiles(id,full_name,role,is_active) values('${owner}','TEST OWNER','owner',true),('${staff}','TEST STAFF','receptionist',true);insert into public.customers(id,full_name,phone) values('${customer}','TEST RACE','0600000000');`)
const claims=`select set_config('request.jwt.claim.role','service_role',false);`
function fixture(){
 const id=randomUUID(),car=randomUUID(),inspection=randomUUID()
 const payment=JSON.stringify({reservationId:id,requestKey:randomUUID(),amountDh:300,method:'cash',confirmed:true})
 sql(`insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values('${car}','${car}','TEST','RACE','${car}','SUV','manual','diesel',5,100,1000,'active');
insert into public.reservations(id,customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status,contract_prepared_at) values('${id}','${customer}','${car}',now()+interval '10 days',now()+interval '13 days','agency','agency',100,300,'confirmed',now());
select set_config('request.jwt.claim.sub','${staff}',false),set_config('request.jwt.claim.role','authenticated',false);
select public.collect_staff_payment('${payment}'::jsonb);`)
 sql(`select set_config('request.jwt.claim.sub','${staff}',false),set_config('request.jwt.claim.role','authenticated',false);select public.manage_franchise_assurance('${JSON.stringify({reservationId:id,requestKey:randomUUID(),action:'collect',amountDh:1000,method:'cash',reason:'TEST isolated local race',confirmed:true})}'::jsonb);${claims}select public.server_update_rental_status('${staff}','${id}','in_progress','TEST local race');`)
 const baseline=JSON.parse(sql(`select jsonb_build_object('vehicleId',vehicle_id,'pickupAt',pickup_at,'returnAt',return_at,'totalAmount',total_amount) from public.reservations where id='${id}';`).trim())
 return {id,car,inspection,baseline}
}
const reserve=b=>`select public.reserve_rental_return('${staff}','${b.id}','${b.inspection}','${JSON.stringify(b.baseline)}'::jsonb);`
const offer=(b,e)=>`select public.manage_signed_extension('${owner}','create','${JSON.stringify({id:e,reservationId:b.id,days:1,reason:'TEST local race only',reviewed:true})}'::jsonb,(select jsonb_build_object('baseline',public.signed_extension_baseline(r),'originalContractId','TEST-ORIGINAL','originalContractHash','TEST-HASH') from public.reservations r where id='${b.id}'));`
function session(input){
 const child=spawn('docker',args,{stdio:['pipe','pipe','pipe']});let output='',errors='',resolveLocked
 const locked=new Promise(resolve=>{resolveLocked=resolve})
 child.stdout.on('data',chunk=>{output+=chunk;if(output.includes('LOCK_ACQUIRED'))resolveLocked()})
 child.stderr.on('data',chunk=>{errors+=chunk})
 const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>resolve({code,output,errors}));child.stdin.on('error',reject)})
 child.stdin.end(input);return {locked:Promise.race([locked.then(()=>true),done.then(()=>output.includes('LOCK_ACQUIRED'))]),done}
}
// Return transaction owns booking lock; independently connected offer must wait
// and then see the committed fence, not its initial absence.
const first=fixture(),firstOffer=randomUUID()
const a=session(`${claims}begin;${reserve(first)}select 'LOCK_ACQUIRED';select pg_sleep(2);commit;`)
assert.equal(await a.locked,true,'Return session must acquire the row lock')
const c=session(`${claims}${offer(first,firstOffer)}`)
assert.equal((await a.done).code,0)
const offerResult=await c.done;assert.notEqual(offerResult.code,0);assert.match(offerResult.errors,/extension_return_started/)
assert.equal(sql(`select count(*) from public.signed_rental_extensions where id='${firstOffer}';`).trim(),'0')
// Signing transaction owns the same lock; stale return must wait and then reject
// the changed rental baseline, leaving no false return intent.
const second=fixture(),secondOffer=randomUUID();sql(claims+offer(second,secondOffer))
const doc=JSON.parse(sql(`select jsonb_build_object('token',token,'hash',document->>'documentHash') from public.signed_rental_extensions where id='${secondOffer}';`).trim())
const signing=session(`${claims}begin;select public.manage_signed_extension(null,'sign','${JSON.stringify({id:secondOffer,token:doc.token,documentHash:doc.hash})}'::jsonb,'${JSON.stringify({signature:{method:'digital',name:'TEST RACE',image:'TEST-SQL-ONLY-NOT-A-REAL-SIGNATURE',consent:true}})}'::jsonb);select 'LOCK_ACQUIRED';select pg_sleep(2);commit;`)
assert.equal(await signing.locked,true,'Sign session must acquire the row lock')
const returning=session(`${claims}${reserve(second)}`)
assert.equal((await signing.done).code,0)
const returnResult=await returning.done;assert.notEqual(returnResult.code,0);assert.match(returnResult.errors,/return_reservation_changed/)
assert.equal(sql(`select count(*) from public.rental_return_fences where reservation_id='${second.id}';`).trim(),'0')
assert.equal(sql(`select status from public.signed_rental_extensions where id='${secondOffer}';`).trim(),'signed')
console.log('PASS two independent PostgreSQL connections: return-first blocks extension creation; extension-sign-first rejects stale return after waiting. Isolated database retained: '+database)
