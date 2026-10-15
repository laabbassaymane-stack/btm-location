import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFileSync,readdirSync,mkdirSync} from 'node:fs'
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
async function booking(options=[]){
 const car=randomUUID(),id=randomUUID()
 await db.query("insert into public.vehicles(id,slug,brand,model,registration_number,category,transmission,fuel,seats,daily_rate,security_deposit,status) values($1,$2,'TEST','EXTENSION',$3,'SUV','manual','diesel',5,100,1000,'active')",[car,car,car])
 await db.query("insert into public.reservations(id,customer_id,vehicle_id,pickup_at,return_at,pickup_location,return_location,daily_rate_locked,total_amount,status,contract_prepared_at,selected_options) values($1,$2,$3,now()+interval '10 days',now()+interval '13 days','agency','agency',100,300,'confirmed',now(),$4)",[id,customer,car,JSON.stringify(options)])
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
await db.close()
console.log('PASS extension: real PostgreSQL transaction, owner approval, frozen prices/daily options, availability hold, digital and paper acceptance, original immutability, separate money ledger, replay, stale/expired/cancelled proposals and private route projections.')
