import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
const require=createRequire(import.meta.url)
mkdirSync('tmp',{recursive:true});process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/paper-contract-'));delete process.env.DATABASE_URL;delete process.env.VERCEL
const {PDFDocument}=require('pdf-lib'),UPNG=require('@pdf-lib/upng').default
const pixels=new Uint8Array(400*120*4);for(let x=20;x<380;x++){const i=(60*400+x)*4;pixels[i+3]=255}
globalThis.paperQaSignature='data:image/png;base64,'+Buffer.from(UPNG.encode([pixels.buffer],400,120,0)).toString('base64')
globalThis.paperQaBooking={id:'11111111-1111-4111-8111-111111111111',booking_reference:'TEST-PAPER',status:'confirmed',franchise_assurance_amount:3000,pickup_at:'2030-01-01T10:00:00Z',return_at:'2030-01-04T10:00:00Z',pickup_location:'Agence',return_location:'Agence',daily_rate_locked:390,total_amount:1170,customer:{full_name:'TEST PAPER',phone:'0600000000'},vehicle:{brand:'TEST',model:'CAR',registration_number:'DEMO',included_km:200,extra_km_rate:2}}
await build({stdin:{contents:`export * from './lib/contract-store';export * from './lib/paper-contract-store';export * from './lib/contract-pdf';export * from './lib/agency-signature';export * from './lib/cms-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/paper-contract-test.cjs',plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'fixture'}))
 b.onResolve({filter:/supabase\/admin$/},()=>({path:'db',namespace:'fixture'}))
 b.onResolve({filter:/signature-store$/},()=>({path:'signature',namespace:'fixture'}))
 b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='empty'?'':path==='error'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}`:path==='signature'?`export async function signatureRecord(){return {name:'QA AGENCY',role:'TEST',revision:1,image:globalThis.paperQaSignature,contractEnabled:true,contractTerms:'TEST ONLY'}}`:`export function createAdminClient(){return {async rpc(){return {error:null}},from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:structuredClone(globalThis.paperQaBooking),error:null}}}}}}`}))
}}]})
const api=require(resolve('tmp/paper-contract-test.cjs')),r=globalThis.paperQaBooking.id,token='fake-paper-qa-token',staff={id:'qa-staff',role:'receptionist',name:'QA RECEPTION'}
await api.saveContractDetails(r,{driverIdentity:'TEST-CIN',driverLicense:'TEST-LICENCE',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2035-01-01',insuranceExcess:'3000'})
const draft=await api.getContract(r,token,true),input={id:draft.id,hash:api.signatureDigest(JSON.stringify(draft)),confirmed:true}
const pdf=await PDFDocument.create();pdf.addPage().drawText('TEST ONLY - fictional physically signed copy');const bytes=await pdf.save(),file=new File([bytes],'test-paper.pdf',{type:'application/pdf'})
await assert.rejects(api.registerPaperContract({...staff,role:'client'},r,token,input,file),/personnel/)
await assert.rejects(api.registerPaperContract(staff,r,token,{...input,confirmed:false},file),/Confirmez/)
await assert.rejects(api.registerPaperContract(staff,r,token,{...input,hash:'stale'},file),/changé/)
await assert.rejects(api.registerPaperContract(staff,r,token,input,new File(['not a PDF'],'fake.pdf')),/Format/)
assert.equal((await api.contractPreparationState(r)).signedContract,null)
const attempts=await Promise.allSettled([api.registerPaperContract(staff,r,token,input,file),api.registerPaperContract(staff,r,token,input,file)])
assert.equal(attempts.filter(x=>x.status==='fulfilled').length,1,'Exactly one staff registration wins')
const signed=await api.getContract(r,token)
assert.equal(signed.clientSignature,null,'No fabricated digital signature or electronic consent')
assert.equal(signed.paperSignature.recordedBy,'qa-staff')
assert.equal((await api.contractPreparationState(r)).signedContract.method,'paper')
assert.equal((await api.contractArchive())[0].method,'paper')
assert.deepEqual(new Uint8Array(await api.contractPdf(signed)),bytes,'Download is the uploaded signed copy, not a regenerated unsigned contract')
await assert.rejects(api.signContract(r,token,{}),/déjà signé/)
await assert.rejects(api.saveContractDetails(r,{driverIdentity:'CHANGED'}),/déjà signé/)
await assert.rejects(api.contractPdf({...signed,total:9999}),/integrity/)
assert.equal((await api.query('SELECT * FROM rental_contract_paper_files')).length,1)
console.log('PASS paper registration: receptionist, attestation, file validation, stale draft, concurrency, archive, copy integrity, digital-signature exclusion and edit lock.')
