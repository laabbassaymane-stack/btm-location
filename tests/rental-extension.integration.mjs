import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFileSync,readdirSync,mkdirSync,mkdtempSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url),paths=[process.cwd(),resolve('tmp/partner-db-review')]
const {PGlite}=require(require.resolve('@electric-sql/pglite',{paths})),{btree_gist}=require(require.resolve('@electric-sql/pglite/contrib/btree_gist',{paths}))
const db=new PGlite({extensions:{btree_gist}})
await db.exec(`create schema extensions;create schema auth;create role anon;create role authenticated;create role service_role bypassrls;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema public,auth to anon,authenticated,service_role;`)
for(const f of readdirSync('supabase/migrations').filter(x=>x.endsWith('.sql')).sort())await db.exec(readFileSync('supabase/migrations/'+f,'utf8'))
const owner=randomUUID(),staff=randomUUID(),customer=randomUUID()
await db.query('insert into auth.users(id) values($1),($2)',[owner,staff])
await db.query("insert into public.profiles(id,full_name,role,is_active) values($1,'TEST OWNER','owner',true),($2,'TEST RECEPTION','receptionist',true)",[owner,staff])
await db.query("insert into public.customers(id,full_name,phone) values($1,'TEST EXTENSION','0600000000')",[customer])
const originals=new Map(),{PDFDocument}=require('pdf-lib'),UPNG=require('@pdf-lib/upng').default
const pixels=new Uint8Array(400*120*4);for(let x=20;x<380;x++){const i=(60*400+x)*4;pixels[i+3]=255}
const image='data:image/png;base64,'+Buffer.from(UPNG.encode([pixels.buffer],400,120,0)).toString('base64')
globalThis.extensionFixture={actor:{id:owner,name:'TEST OWNER',role:'owner'},image,originals,validatedReturn:false,enabled:true}
async function booking(options=[],status='confirmed'){
 const car=randomUUID(),id=randomUUID()
 await db.query("insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values($1,$2,'TEST','EXTENSION',$3,'SUV','manual','diesel',5,100,1000,'active')",[car,car,car])
 await db.query("insert into public.reservations(id,customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status,contract_prepared_at,selected_options) values($1,$2,$3,now()+interval '10 days',now()+interval '13 days','agency','agency',100,300,'confirmed',now(),$4)",[id,customer,car,JSON.stringify(options)])
 if(status==='in_progress'){
  await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role','authenticated',false)",[staff])
  await db.query('select public.collect_staff_payment($1)',[JSON.stringify({reservationId:id,requestKey:randomUUID(),amountDh:300,method:'cash',confirmed:true})])
  await db.query('select public.manage_franchise_assurance($1)',[JSON.stringify({reservationId:id,requestKey:randomUUID(),action:'collect',amountDh:1000,method:'cash',reason:'TEST isolated return coordination',confirmed:true})])
  await db.query("select set_config('request.jwt.claim.role','service_role',false)")
  await db.query("select public.server_update_rental_status($1,$2,'in_progress','TEST isolated return coordination')",[staff,id])
 }
 const b=(await db.query('select to_jsonb(r) data from public.reservations r where id=$1',[id])).rows[0].data
 originals.set(id,{id:randomUUID(),reservationId:id,reference:b.booking_reference,pickupAt:b.pickup_at,returnAt:b.return_at,customer:{name:'TEST EXTENSION'},vehicle:{name:'TEST EXTENSION',registration:car},agency:{name:'TEST AGENCY'},details:{driverIdentity:'TEST-CIN',driverLicense:'TEST-LICENCE',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2035-01-01',insuranceExcess:'1000'},clientSignature:{name:'TEST EXTENSION',image,signedAt:'2026-10-01T10:00:00Z'}})
 return b
}
globalThis.extensionTestDb={from(table){let id;assert.equal(table,'reservations');return{select(){return this},eq(key,v){assert.equal(key,'id');id=v;return this},async single(){const r=await db.query('select to_jsonb(r) data from public.reservations r where id=$1',[id]);return {data:r.rows[0]?.data,error:null}}}},async rpc(name,args){assert.equal(name,'manage_signed_extension');try{await db.query("select set_config('request.jwt.claim.role','service_role',false)");const r=await db.query('select public.manage_signed_extension($1,$2,$3,$4) data',[args.p_actor,args.p_action,JSON.stringify(args.p_request),JSON.stringify(args.p_document)]);return{data:r.rows[0].data,error:null}}catch(e){if(!['P0001','P0002','42501','22023'].includes(e.code))console.error('Unexpected fixture SQL failure:',e.code,e.message);return{data:null,error:{code:e.code,message:e.message}}}}}
mkdirSync('tmp',{recursive:true});const file=resolve('tmp/extension-'+randomUUID()+'.cjs')
await build({stdin:{contents:`export * from './lib/rental-extension-store';export * from './lib/rental-extension';export {GET as staffGET,POST as staffPOST} from './app/api/gestion/extensions/route';export {GET as clientGET,POST as clientPOST} from './app/api/reservations/extension/route';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:file,plugins:[{name:'extension-boundaries',setup(b){
 b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'fixture'}))
 b.onResolve({filter:/supabase\/admin$/},()=>({path:'db',namespace:'fixture'}))
 b.onResolve({filter:/contract-store$/},()=>({path:'original',namespace:'fixture'}))
 b.onResolve({filter:/operations-store$/},()=>({path:'operations',namespace:'fixture'}))
 b.onResolve({filter:/signature-store$/},()=>({path:'agency',namespace:'fixture'}))
 b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'fixture'}))
 b.onResolve({filter:/content\/route$/},()=>({path:'response',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='empty'?'':path==='db'?`export function createAdminClient(){return globalThis.extensionTestDb}`:path==='original'?`export async function getContract(id){return structuredClone(globalThis.extensionFixture.originals.get(id))}`:path==='operations'?`export async function operationsActor(){if(!globalThis.extensionFixture.actor)throw Object.assign(new Error('Denied'),{status:401});return globalThis.extensionFixture.actor};export async function operationRecords(){return globalThis.extensionFixture.validatedReturn?[{data:{reservationId:globalThis.extensionFixture.returnReservation,phase:'Retour',status:'Validé'}}]:[]}`:path==='agency'?`export async function signatureRecord(){return {contractEnabled:globalThis.extensionFixture.enabled,image:globalThis.extensionFixture.image,name:'TEST OWNER'}}`:path==='error'?`export class BackendError extends Error{constructor(m,status=500){super(m);this.status=status}};export function validOrigin(r){return r.headers.get('origin')===new URL(r.url).origin}`:`export function cmsError(e){return Response.json({message:e.message},{status:e.status||503})}`}))
}}]})
const api=require(file),b=await booking([{id:'child',unit:'day',unitPriceDh:20},{id:'once',unit:'rental',unitPriceDh:90}]),request={id:randomUUID(),reservationId:b.id,days:2,reason:'TEST client requested extension',reviewed:true}
const create=async(actor,r)=>{const preview=await api.createExtension(actor,{...r,preview:true});return api.createExtension(actor,{...r,reviewHash:preview.document.reviewHash})}
const preview=await api.createExtension(owner,{...request,preview:true})
assert.equal((await db.query('select count(*)::int n from public.signed_rental_extensions')).rows[0].n,0,'price preview creates no proposal or hold')
request.reviewHash=preview.document.reviewHash
await assert.rejects(api.createExtension(staff,request),/propriétaire/)
await assert.rejects(api.createExtension(owner,{...request,reviewed:false}),/Vérifiez/)
await assert.rejects(api.createExtension(owner,{...request,days:0}),/1 et 30/)
const originalBytes=JSON.stringify(originals.get(b.id)),e=await api.createExtension(owner,request)
assert.equal(e.document.extraAmount,240);assert.equal(e.document.total,540)
assert.equal(e.status,'awaiting_signature');assert.equal(Number((await db.query('select total_amount from public.reservations where id=$1',[b.id])).rows[0].total_amount),300)
assert.equal((await api.createExtension(owner,request)).id,e.id)
await assert.rejects(api.createExtension(owner,{...request,id:randomUUID()}),/attend déjà/)
await assert.rejects(api.extensionGet(null,e.id,randomUUID()),/traiter|introuvable/i)
const publicRecord=api.publicExtension(await api.extensionGet(null,e.id,e.token));assert.equal(publicRecord.token,undefined);assert.equal(publicRecord.baseline,undefined);assert.equal(publicRecord.request,undefined)
// Proposed days are held even though the booking dates remain unchanged.
assert.equal((await db.query('select count(*)::int n from public.reservation_holds where id=$1 and released_at is null',[e.hold_id])).rows[0].n,1)
await assert.rejects(api.acceptExtension(null,e.id,e.token,{documentHash:e.document.documentHash,name:'TEST EXTENSION',image,consent:false}),/Consentement/)
await assert.rejects(api.acceptExtension(null,e.id,e.token,{documentHash:'stale',name:'TEST EXTENSION',image,consent:true}),/changé/)
await assert.rejects(api.acceptExtension(null,e.id,e.token,{documentHash:e.document.documentHash,name:'OTHER CLIENT',image,consent:true}),/nom du locataire/)
const signed=await api.acceptExtension(null,e.id,e.token,{documentHash:e.document.documentHash,name:'TEST EXTENSION',image,consent:true})
assert.equal(signed.status,'signed');assert.equal(signed.signature.method,'digital');assert.equal(signed.signature.recordedBy,null)
assert.equal(Number((await db.query('select total_amount from public.reservations where id=$1',[b.id])).rows[0].total_amount),540)
await api.acceptExtension(null,e.id,e.token,{})
assert.equal((await db.query("select count(*)::int n from public.audit_logs where record_id=$1 and action='EXTENSION_SIGNED'",[b.id])).rows[0].n,1)
assert.equal(JSON.stringify(originals.get(b.id)),originalBytes,'original signed snapshot unchanged')
assert.equal((await db.query('select count(*)::int n from public.payments where reservation_id=$1',[b.id])).rows[0].n,0,'signature never invents a payment')
await assert.rejects(api.cancelExtension(owner,e.id),/signé/)
const second=await create(owner,{...request,id:randomUUID(),days:1})
assert.equal(second.document.oldTotal,540);assert.equal(second.document.total,660,'repeat extensions add once from current total')
const pdf=await PDFDocument.create();pdf.addPage().drawText('TEST fictional extension signed on paper');const bytes=await pdf.save(),copy=new File([bytes],'test.pdf',{type:'application/pdf'}),reception={id:staff,name:'TEST RECEPTION',role:'receptionist'}
await assert.rejects(api.acceptExtension(reception,second.id,undefined,{documentHash:second.document.documentHash,confirmed:false},copy),/confirmez/)
await assert.rejects(api.acceptExtension(reception,second.id,undefined,{documentHash:second.document.documentHash,confirmed:true},new File(['BAD'],'fake.pdf')),/Format/)
const paper=await api.acceptExtension(reception,second.id,undefined,{documentHash:second.document.documentHash,confirmed:true},copy)
assert.equal(paper.signature.method,'paper');assert.equal(paper.signature.image,undefined);assert.equal(paper.signature.recordedBy,staff)
const archived=await api.extensionGet(staff,second.id);assert.deepEqual(new Uint8Array(Buffer.from(archived.paper_content,'base64')),bytes)
globalThis.extensionFixture.actor=reception
let response=await api.staffGET(new Request(`https://test.local/api/gestion/extensions?id=${second.id}&copy=1`));assert.equal(response.status,200)
assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes)
response=await api.clientGET(new Request(`https://test.local/api/reservations/extension?id=${second.id}&token=${second.token}`));assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/paper_content|reason|baseline|recordedByName|token/)
assert.equal((await api.staffPOST(new Request('https://test.local/api/gestion/extensions',{method:'POST',headers:{origin:'https://evil.test'},body:'{}'}))).status,403)
assert.equal((await api.staffPOST(new Request('https://test.local/api/gestion/extensions',{method:'POST',headers:{origin:'https://test.local'},body:JSON.stringify(request)}))).status,403)
// Cancellation and expiry never move a rental or leave its temporary hold active.
const other=await booking(),offer=await create(owner,{...request,id:randomUUID(),reservationId:other.id})
await api.cancelExtension(owner,offer.id);assert.equal(Number((await db.query('select total_amount from public.reservations where id=$1',[other.id])).rows[0].total_amount),300)
assert.ok((await db.query('select released_at from public.reservation_holds where id=$1',[offer.hold_id])).rows[0].released_at)
const stale=await create(owner,{...request,id:randomUUID(),reservationId:other.id})
await db.query('update public.reservations set total_amount=total_amount+1 where id=$1',[other.id])
await assert.rejects(api.acceptExtension(null,stale.id,stale.token,{documentHash:stale.document.documentHash,name:'TEST EXTENSION',image,consent:true}),/changé/)
await api.cancelExtension(owner,stale.id)
const expired=await create(owner,{...request,id:randomUUID(),reservationId:other.id})
await db.query("update public.signed_rental_extensions set expires_at=now()-interval '1 second' where id=$1",[expired.id])
await assert.rejects(api.acceptExtension(null,expired.id,expired.token,{documentHash:expired.document.documentHash,name:'TEST EXTENSION',image,consent:true}),/expirée/)
const current=await create(owner,{...request,id:randomUUID(),reservationId:other.id})
assert.equal((await db.query('select status from public.signed_rental_extensions where id=$1',[expired.id])).rows[0].status,'expired')
await api.cancelExtension(owner,expired.id)
assert.equal((await db.query('select released_at from public.reservation_holds where id=$1',[current.hold_id])).rows[0].released_at,null,'cancelling an old expired offer cannot release the current reused hold')
await db.query('update public.profiles set is_active=false where id=$1',[owner])
await assert.rejects(api.acceptExtension(null,current.id,current.token,{documentHash:current.document.documentHash,name:'TEST EXTENSION',image,consent:true}),/propriétaire/)
await db.query('update public.profiles set is_active=true where id=$1',[owner])
globalThis.extensionFixture.validatedReturn=true;globalThis.extensionFixture.returnReservation=other.id
await assert.rejects(api.acceptExtension(null,current.id,current.token,{documentHash:current.document.documentHash,name:'TEST EXTENSION',image,consent:true}),/retour est déjà/)
globalThis.extensionFixture.validatedReturn=false
await api.cancelExtension(owner,current.id)
const conflict=await booking()
await db.query("insert into public.reservations(customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status) values($1,$2,$3::timestamptz,$3::timestamptz+interval '3 days','agency','agency',100,300,'confirmed')",[customer,conflict.vehicle_id,conflict.return_at])
await assert.rejects(create(owner,{...request,id:randomUUID(),reservationId:conflict.id}),/disponible/)
assert.equal((await db.query('select count(*)::int n from public.signed_rental_extensions where reservation_id=$1',[conflict.id])).rows[0].n,0)
const licence=await booking();originals.get(licence.id).details.driverLicenseExpiry=licence.return_at.slice(0,10)
await assert.rejects(create(owner,{...request,id:randomUUID(),reservationId:licence.id}),/couvrir la prolongation/)
const reviewedBooking=await booking(),reviewRequest={...request,id:randomUUID(),reservationId:reviewedBooking.id,preview:true}
const reviewed=await api.createExtension(owner,reviewRequest)
await db.query('update public.reservations set total_amount=total_amount+1 where id=$1',[reviewedBooking.id])
await assert.rejects(api.createExtension(owner,{...reviewRequest,preview:false,reviewHash:reviewed.document.reviewHash}),/Recalculez/)
for(const role of ['anon','authenticated'])assert.equal((await db.query("select has_function_privilege($1,'public.manage_signed_extension(uuid,text,jsonb,jsonb)','EXECUTE') allowed",[role])).rows[0].allowed,false)
// Durable guard regressions: actual migrated PostgreSQL plus application route.
const fenced=await booking([],'in_progress'),inspection=randomUUID()
const expected=x=>({vehicleId:x.vehicle_id,pickupAt:x.pickup_at,returnAt:x.return_at,totalAmount:x.total_amount})
const reserve=(actor,b,id=inspection,baseline=expected(b),action='reserve')=>db.query('select public.reserve_rental_return($1,$2,$3,$4,$5) data',[actor,b.id,id,JSON.stringify(baseline),action])
await reserve(staff,fenced)
await reserve(owner,fenced) // same source retry, one durable intent/audit
assert.equal((await db.query('select count(*)::int n from public.rental_return_fences where reservation_id=$1',[fenced.id])).rows[0].n,1)
assert.equal((await db.query("select count(*)::int n from public.audit_logs where record_id=$1 and action='RETURN_VALIDATION_STARTED'",[fenced.id])).rows[0].n,1)
await assert.rejects(reserve(staff,fenced,randomUUID()),/return_reserved/)
await assert.rejects(reserve(staff,fenced,inspection,null,'check_delete'),/return_reserved/)
await assert.rejects(create(owner,{...request,id:randomUUID(),reservationId:fenced.id}),/retour est engagée/)
await assert.rejects(db.query('update public.reservations set return_at=return_at+interval \'1 day\' where id=$1',[fenced.id]),/extension_return_started/)
const racing=await booking([],'in_progress'),racingOffer=await create(owner,{...request,id:randomUUID(),reservationId:racing.id})
await assert.rejects(reserve(staff,racing,randomUUID()),/return_extension_pending/)
assert.equal((await db.query('select count(*)::int n from public.rental_return_fences where reservation_id=$1',[racing.id])).rows[0].n,0)
await api.acceptExtension(null,racingOffer.id,racingOffer.token,{documentHash:racingOffer.document.documentHash,name:'TEST EXTENSION',image,consent:true})
await assert.rejects(reserve(staff,racing,randomUUID()),/return_reservation_changed/)
const refreshed=(await db.query('select to_jsonb(r) data from public.reservations r where id=$1',[racing.id])).rows[0].data
await reserve(staff,refreshed,randomUUID())
assert.equal((await api.acceptExtension(null,racingOffer.id,racingOffer.token,{})).status,'signed','Archived retry remains unchanged after return intent')
// SQL trigger guards legacy callers too. No original extension RPC rewrite.
const staleOffer=await booking([],'in_progress'),staleOfferDoc=await create(owner,{...request,id:randomUUID(),reservationId:staleOffer.id})
await api.cancelExtension(owner,staleOfferDoc.id)
await reserve(staff,staleOffer,randomUUID())
await assert.rejects(db.query("update public.signed_rental_extensions set status='awaiting_signature' where id=$1",[staleOfferDoc.id]),/extension_return_started/)
for(const role of ['anon','authenticated']){
 assert.equal((await db.query("select has_function_privilege($1,'public.reserve_rental_return(uuid,uuid,uuid,jsonb,text)','EXECUTE') allowed",[role])).rows[0].allowed,false)
 assert.equal((await db.query("select has_table_privilege($1,'public.rental_return_fences','SELECT') allowed",[role])).rows[0].allowed,false)
}
await db.query('update public.profiles set is_active=false where id=$1',[staff])
await assert.rejects(reserve(staff,fenced),/staff_required/)
await db.query('update public.profiles set is_active=true where id=$1',[staff])
console.log('PASS durable return coordination: pending offer blocks return, extension-first rejects stale return, return-first blocks new extension and rental edits, idempotent retry/audit, immutable signed replay and service-only permissions.')
// Actual private-store save + actual Supabase SQL coordination, isolated stores.
process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/return-coordination-'));delete process.env.DATABASE_URL;delete process.env.VERCEL
const privatePostgres=process.argv.includes('--private-postgres')
if(privatePostgres){globalThis.returnPrivatePg=new PGlite();process.env.DATABASE_URL='postgres://isolated-return-docs'}
const opsFile=resolve(process.env.CMS_DATA_DIR,'operations.cjs')
await build({stdin:{contents:`export * from './lib/operations-store';export * from './lib/cms-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:opsFile,plugins:[{name:'two-store',setup(b){
 if(privatePostgres){
  b.onResolve({filter:/^@neondatabase\/serverless$/},()=>({path:'neon',namespace:'private-pg'}))
  b.onLoad({filter:/.*/,namespace:'private-pg'},()=>({contents:`export function neon(){return {query(sql,parameters){return {sql,parameters,then(resolve,reject){return globalThis.returnPrivatePg.query(sql,parameters).then(r=>resolve(r.rows),reject)}}},async transaction(statements){return globalThis.returnPrivatePg.transaction(async tx=>{const results=[];for(const s of statements)results.push((await tx.query(s.sql,s.parameters)).rows);return results})}}}`}))
 }
 b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'return-fixture'}))
 b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'db',namespace:'return-fixture'}))
 b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'return-fixture'}))
 b.onLoad({filter:/.*/,namespace:'return-fixture'},({path})=>({contents:path==='empty'?'':path==='error'?`export class BackendError extends Error{constructor(m,status=500){super(m);this.status=status}}`:`export function createAdminClient(){return globalThis.returnCoordinationDb};export function createClient(){return globalThis.returnCoordinationDb}`}))
}}]})
let failCoordination=false,loseCoordinationResponse=false
globalThis.returnCoordinationDb={async rpc(name,args){
 assert.equal(name,'reserve_rental_return')
 if(failCoordination)return {error:{code:'PGRST202',message:'missing'}}
 try{
  await db.query("select set_config('request.jwt.claim.role','service_role',false)")
  const r=await db.query('select public.reserve_rental_return($1,$2,$3,$4,$5) data',[args.p_actor,args.p_reservation,args.p_inspection,JSON.stringify(args.p_expected),args.p_action])
  if(loseCoordinationResponse){loseCoordinationResponse=false;return {error:{message:'response lost'}}}
  return {data:r.rows[0].data,error:null}
 }catch(e){return {error:{code:e.code,message:e.message}}}
}}
const ops=require(opsFile),active=await booking([],'in_progress')
const catalog={vehicles:[{id:active.vehicle_id,brand:'TEST',model:'EXTENSION',registration_number:active.vehicle_id}],customers:[{id:customer,full_name:'TEST EXTENSION',phone:'0600000000'}],reservations:[{...active,customerName:'TEST EXTENSION',vehicleName:'TEST EXTENSION',registration:active.vehicle_id,paid:300,simulated:0,payments:[]}]}
const observations={reservationId:active.id,date:'2030-01-01T10:00',mileage:'100',fuel:'4/4',damages:'TEST ONLY',clientName:'TEST EXTENSION',status:'Brouillon'}
let dep=await ops.saveOperation(reception,'inspection',{id:randomUUID(),data:{...observations,phase:'Départ'}},catalog)
const imageBytes=Buffer.from(image.split(',')[1],'base64')
await ops.uploadOperationFile(reception,dep,new File([imageBytes],'test-car.png'));dep=await ops.operationById(dep.id)
dep=await ops.saveOperation(reception,'inspection',{id:dep.id,revision:dep.revision,data:{...dep.data,status:'Validé',clientApproved:true},signature:image},catalog)
let ret=await ops.saveOperation(reception,'inspection',{id:randomUUID(),data:{...observations,phase:'Retour',date:'2030-01-02T10:00',mileage:'150'}},catalog)
await ops.uploadOperationFile(reception,ret,new File([imageBytes],'test-return.png'));ret=await ops.operationById(ret.id)
const validateReturn=()=>ops.saveOperation(reception,'inspection',{id:ret.id,revision:ret.revision,data:{...ret.data,status:'Validé',clientApproved:true},signature:image},catalog)
failCoordination=true
await assert.rejects(validateReturn(),/Coordination du retour indisponible/)
assert.equal((await ops.operationById(ret.id)).data.status,'Brouillon','No false validation when migration/access unavailable')
assert.equal((await db.query('select count(*)::int n from public.rental_return_fences where reservation_id=$1',[active.id])).rows[0].n,0)
await assert.rejects(ops.removeOperation({id:owner,role:'owner',name:'TEST OWNER'},ret.id,ret.revision),/changé|validé/,'Pending source cannot disappear during remote reservation')
await assert.rejects(ops.uploadOperationFile(reception,ret,new File([imageBytes],'another.png')),/changé|validé|Conflit/)
failCoordination=false;loseCoordinationResponse=true
await assert.rejects(validateReturn(),/Coordination du retour indisponible/)
assert.equal((await ops.operationById(ret.id)).data.status,'Brouillon')
assert.equal((await db.query('select count(*)::int n from public.rental_return_fences where reservation_id=$1',[active.id])).rows[0].n,1,'Lost response retains intent, never unlocks by elapsed time')
if(privatePostgres){
 await ops.query(`CREATE FUNCTION fail_return_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${ret.id}' AND NEW.immutable=1 THEN RAISE EXCEPTION 'TEST private store unavailable'; END IF; RETURN NEW; END $$`)
 await ops.query('CREATE TRIGGER fail_return_write BEFORE UPDATE ON agency_operations FOR EACH ROW EXECUTE FUNCTION fail_return_write()')
}else await ops.query(`CREATE TRIGGER fail_return_write BEFORE UPDATE ON agency_operations WHEN NEW.id='${ret.id}' AND NEW.immutable=1 BEGIN SELECT RAISE(ABORT,'TEST private store unavailable'); END`)
await assert.rejects(validateReturn(),/TEST private store unavailable/)
assert.equal((await ops.operationById(ret.id)).data.status,'Brouillon')
await ops.query(privatePostgres?'DROP TRIGGER fail_return_write ON agency_operations':'DROP TRIGGER fail_return_write')
const attempts=await Promise.allSettled([validateReturn(),validateReturn()])
assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1)
assert.equal((await ops.operationById(ret.id)).data.status,'Validé')
assert.equal((await db.query("select count(*)::int n from public.audit_logs where record_id=$1 and action='RETURN_VALIDATION_STARTED'",[active.id])).rows[0].n,1)
await assert.rejects(create(owner,{...request,id:randomUUID(),reservationId:active.id}),/retour est engagée/)
console.log('PASS two isolated stores: actual return save, missing coordination fail-closed, protected retry source, committed intent/lost response, private-write rollback, same-source retry, one concurrent winner and extension denial.')
if(privatePostgres){await globalThis.returnPrivatePg.close();delete process.env.DATABASE_URL;console.log('Private-store SQL branch: PostgreSQL (separate PGlite database; not independent concurrent PostgreSQL sessions).')}
await db.close()
console.log('PASS extension: real PostgreSQL transaction, owner approval, frozen prices/daily options, availability hold, digital and paper acceptance, original immutability, separate money ledger, replay, stale/expired/cancelled proposals and private route projections.')
