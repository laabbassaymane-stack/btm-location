import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
if(!process.argv.includes('--local-docker'))throw Error('Only --local-docker is supported; no hosted connection')
const container='supabase_db_casa-drive-rental-agency-prototype'
const sourceIndex=process.argv.indexOf('--source-restored-db')
const source=sourceIndex<0?'btm_restore_qa_73f7279d530b4ecab344dbf41ff7248d':process.argv[sourceIndex+1]
if(!/^btm_restore_qa_[a-f0-9]{32}$/.test(source??''))throw Error('Expected a uniquely named local restored backup database')
const activation=readFileSync('../output/return-coordination-activation/activate.sql','utf8'),status=readFileSync('../output/return-coordination-activation/status.sql','utf8')
function create(){const name='btm_return_activation_'+randomUUID().replaceAll('-','');execFileSync('docker',['exec',container,'createdb','-U','postgres','--template='+source,name]);return name}
function run(database,input){
 try{return execFileSync('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d',database],{input,encoding:'utf8',stdio:['pipe','pipe','pipe'],maxBuffer:8*1024*1024})}
 catch(e){throw Error(String(e.stderr??'Local SQL execution failed').split('\n').find(x=>x.startsWith('ERROR:'))??'Local SQL execution failed')}
}
function prerequisite(database){
 if(run(database,"select to_regclass('public.public_booking_requests') is not null;").trim()==='f'){
  const retry=readFileSync('supabase/migrations/20261015090000_public_booking_retries.sql','utf8')
  run(database,retry)
  run(database,`insert into supabase_migrations.schema_migrations(version,name,statements) values('20261015090000','public_booking_retries',ARRAY[$retry$${retry}$retry$]);`)
 }
}
const good=create();prerequisite(good)
const result=run(good,activation);assert.match(result,/applied_and_verified/)
const checks=JSON.parse(run(good,`select row_to_json(s) from (${status.trim().replace(/;$/,'')}) s;`).trim())
assert.ok(Object.values(checks).every(x=>x===true))
assert.throws(()=>run(good,activation),/already_present_do_not_rerun/)
console.log('PASS exact activation, independent SELECT-only checks and duplicate-activation refusal on restored-copy clone: '+good)
console.log(Object.entries(checks).map(([key,value])=>key+': '+(value?'PASS':'FAIL')).join('\n'))
const rollback=create();prerequisite(rollback)
const injected=activation.replace("COMMIT;\nSELECT 'applied_and_verified'", "DO $failure$ BEGIN RAISE EXCEPTION 'TEST activation rollback'; END $failure$;\nCOMMIT;\nSELECT 'applied_and_verified'")
assert.notEqual(injected,activation)
assert.throws(()=>run(rollback,injected),/TEST activation rollback/)
assert.equal(run(rollback,"select to_regclass('public.rental_return_fences') is null and to_regprocedure('public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)') is null and not exists(select 1 from supabase_migrations.schema_migrations where version='20261016090000');").trim(),'t')
console.log('PASS injected activation failure rolls back DDL and migration history together; clone retained: '+rollback)
console.log('No hosted requests, business RPC calls, deployment or changes to the source restored backup.')
