import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { mkdtempSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
const require=createRequire(import.meta.url)
mkdirSync(resolve('tmp'),{recursive:true})
process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/signature-qa-'))
delete process.env.DATABASE_URL
delete process.env.VERCEL
const book={id:'11111111-1111-4111-8111-111111111111',booking_reference:'BTM-SIGNATURE-QA',status:'confirmed',pickup_at:'2026-11-01T10:00:00Z',return_at:'2026-11-05T10:00:00Z',pickup_location:'Agence Casablanca',return_location:'Agence Casablanca',daily_rate_locked:300,total_amount:1200,updated_at:'2026-10-02T10:00:00Z',customer:{full_name:'عمر Omar Łukasz',phone:'0600000000',email:'test@example.test'},vehicle:{brand:'Dacia',model:'Logan',registration_number:'TEST-001',security_deposit:2000,included_km:200,extra_km_rate:1}}
globalThis.signatureQaBooking=book
await build({stdin:{contents:`export * from './lib/contract-store';export * from './lib/signature-store';export * from './lib/agency-signature';export * from './lib/contract-pdf';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/signature-qa.cjs',plugins:[{name:'qa',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'qa'}));b.onResolve({filter:/supabase\/admin$/},()=>({path:'supabase',namespace:'qa'}));b.onResolve({filter:/admin-backend$/},()=>({path:'errors',namespace:'qa'}));b.onLoad({filter:/.*/,namespace:'qa'},args=>({contents:args.path==='empty'?'':args.path==='errors'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}`:`export function createAdminClient(){return {async rpc(){globalThis.signatureQaFreezes=(globalThis.signatureQaFreezes??0)+1;return {data:true,error:null}},from(){let authorized=true;return {select(){return this},eq(key,value){if(key==='public_token'&&value!=='signature-test-token')authorized=false;return this},async maybeSingle(){return {data:authorized?structuredClone(globalThis.signatureQaBooking):null,error:null}}}}}}`}))}}]})
const api=require(resolve('tmp/signature-qa.cjs'))
const {PDFDocument}=require('pdf-lib')
const UPNG=require('@pdf-lib/upng').default
const pixels=new Uint8Array(400*120*4)
for(let x=20;x<380;x++){const y=Math.floor(60+25*Math.sin(x/17));for(let t=0;t<3;t++){let i=((y+t)*400+x)*4;pixels[i]=20;pixels[i+1]=30;pixels[i+2]=45;pixels[i+3]=255}}
const image='data:image/png;base64,'+Buffer.from(UPNG.encode([pixels.buffer],400,120,0)).toString('base64')
const terms='Le véhicule est remis après contrôle des documents et un état des lieux contradictoire. La caution, les limites de kilométrage, les modalités de restitution et les garanties figurent dans ce contrat. Toute anomalie doit être signalée à l’agence avant la signature.\n'+Array(25).fill('Conditions de test : carburant, assurance, retards, accidents et restitution à vérifier avec le locataire.').join('\n')
const input=await api.validateSignature({name:'Gérant Test',role:'Gérant',image,reason:'Test',revision:0,enabled:true,authorized:true,contractEnabled:true,contractTerms:terms,termsApproved:true})
await api.saveSignature(input,'test-owner')
await assert.rejects(api.saveSignature(input,'other-owner'),/modifiée/)
const receipt=await api.receiptSignature('test-document')
await api.saveSignature({...input,name:'Nouveau Gérant',revision:1},'test-owner')
assert.equal((await api.receiptSignature('test-document')).name,receipt.name)
await assert.rejects(api.getContract(book.id,'wrong-token-value',true),/introuvable/)
book.status='pending';await assert.rejects(api.getContract(book.id,'signature-test-token',true),/confirmation/);book.status='confirmed'
await assert.rejects(api.saveContractDetails(book.id,{insuranceExcess:'-1'}),/positifs/)
await assert.rejects(api.saveContractDetails(book.id,{partnerAgency:'Partenaire'}),/Précisez/)
const obsolete=await api.getContract(book.id,'signature-test-token',true)
assert.equal(obsolete.minimumLicenseYears,2)
const policyDb=new DatabaseSync(resolve(process.env.CMS_DATA_DIR,'btm-content.sqlite'))
const legacyDraft={...obsolete};delete legacyDraft.minimumLicenseYears
policyDb.prepare('UPDATE rental_contracts SET data=? WHERE id=?').run(JSON.stringify(legacyDraft),obsolete.id)
await assert.rejects(api.getContract(book.id,'signature-test-token'),/préparer/)
const updatedPolicyDraft=await api.getContract(book.id,'signature-test-token',true)
assert.notEqual(updatedPolicyDraft.id,obsolete.id,'Unsigned legacy draft must be regenerated before signing')
assert.equal(updatedPolicyDraft.minimumLicenseYears,2)
await assert.rejects(api.signContract(book.id,'signature-test-token',{id:obsolete.id,hash:api.signatureDigest(JSON.stringify(legacyDraft)),consent:true}),/changé/)
assert.equal((await api.contractPreparationState(book.id)).signedContract,null)
await api.saveContractDetails(book.id,{vehicleName:'Renault Clio',registration:'PARTNER-123',insuranceExcess:'5000',partnerAgency:'Agence partenaire test',partnerContact:'CONTACT-INTERNE',partnerAuthorization:'AUT-123',driverIdentity:'CIN-TEST',driverLicense:'PERMIS-TEST',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2030-10-02',fuel:'3/4',insurance:true,departureKm:'12000'})
await assert.rejects(api.signContract(book.id,'signature-test-token',{id:obsolete.id,hash:api.signatureDigest(JSON.stringify(obsolete)),name:book.customer.full_name,image,consent:true}),/préparer|changé/)
book.actual_vehicle={vehicleName:'Renault Clio',registration:'PARTNER-123',insuranceExcess:5000}
const savedPartner=await api.preparedContractDetails(book.id)
await api.saveContractDetails(book.id,{...savedPartner,vehicleName:'Ancien véhicule saisi',registration:'OLD-CAR'})
let draft=await api.getContract(book.id,'signature-test-token',true)
assert.equal(draft.vehicle.registration,'PARTNER-123')
assert.equal(draft.details.insuranceExcess,'5000')
assert.ok(!draft.terms.includes('agence partenaire'))
assert.equal(draft.vehicle.name,'Renault Clio')
for(const key of ['partnerAgency','partnerContact','partnerAuthorization'])assert.equal(draft.details[key],undefined)
assert.equal((await api.preparedContractDetails(book.id)).partnerAgency,'Agence partenaire test')
assert.ok(!JSON.stringify(draft).includes('CONTACT-INTERNE'))
assert.ok(!JSON.stringify(draft).includes('AUT-123'))
book.actual_vehicle={vehicleName:'Dacia Logan',registration:'TEST-001',insuranceExcess:5000}
const restoredDraft=await api.getContract(book.id,'signature-test-token',true)
assert.equal(restoredDraft.vehicle.name,'Dacia Logan')
assert.equal(restoredDraft.vehicle.registration,'TEST-001')
book.actual_vehicle={vehicleName:'Renault Clio',registration:'PARTNER-123',insuranceExcess:5000}
draft=await api.getContract(book.id,'signature-test-token',true)
// A forged request cannot override the stored driver's licence policy.
const preparedForPolicy=await api.preparedContractDetails(book.id)
await api.saveContractDetails(book.id,{...preparedForPolicy,driverLicenseDate:'2026-01-01'})
let policyDraft=await api.getContract(book.id,'signature-test-token',true)
await assert.rejects(api.signContract(book.id,'signature-test-token',{id:policyDraft.id,hash:api.signatureDigest(JSON.stringify(policyDraft)),name:book.customer.full_name,image,consent:true,driverLicenseDate:'2000-01-01'}),/2 ans/)
await api.saveContractDetails(book.id,{...preparedForPolicy,driverLicenseExpiry:'2026-11-03'})
policyDraft=await api.getContract(book.id,'signature-test-token',true)
await assert.rejects(api.signContract(book.id,'signature-test-token',{id:policyDraft.id,hash:api.signatureDigest(JSON.stringify(policyDraft)),name:book.customer.full_name,image,consent:true,driverLicenseExpiry:'2040-01-01'}),/date de retour/)
await api.saveContractDetails(book.id,preparedForPolicy)
draft=await api.getContract(book.id,'signature-test-token',true)
const body={id:draft.id,hash:api.signatureDigest(JSON.stringify(draft)),name:book.customer.full_name,image,consent:true}
await assert.rejects(api.signContract(book.id,'signature-test-token',{...body,consent:false}),/consentement/)
await assert.rejects(api.signContract(book.id,'signature-test-token',{...body,name:'Autre personne'}),/nom complet/)
book.total_amount=1300;await assert.rejects(api.signContract(book.id,'signature-test-token',body));book.total_amount=1200
const results=await Promise.allSettled([api.signContract(book.id,'signature-test-token',body),api.signContract(book.id,'signature-test-token',body)])
assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
const signed=await api.getContract(book.id,'signature-test-token')
const lockedPreparation=await api.contractPreparationState(book.id)
assert.equal(lockedPreparation.signedContract.id,signed.id)
assert.equal(lockedPreparation.signedContract.signedAt,signed.clientSignature.signedAt)
assert.equal(lockedPreparation.details.driverIdentity,signed.details.driverIdentity)
assert.ok(globalThis.signatureQaFreezes>0,'contract preparation uses the shared booking guard')
await assert.rejects(api.signContract(book.id,'signature-test-token',body),/déjà signé/)
assert.equal((await api.contractArchive()).length,1)
await assert.rejects(api.saveContractDetails(book.id,{insuranceExcess:'100'}),/déjà signé/)
assert.deepEqual(await api.contractPreparationState(book.id),lockedPreparation)
await api.saveSignature({...input,revision:2,contractEnabled:false},'test-owner')
assert.deepEqual(await api.getContract(book.id,'signature-test-token'),signed)
const fs=require('node:fs');fs.mkdirSync('tmp/pdfs',{recursive:true});const pdfBytes=await api.contractPdf(signed);fs.writeFileSync('tmp/pdfs/contract-signature-qa.pdf',pdfBytes)
const document=await PDFDocument.load(pdfBytes);assert.ok(document.getPageCount()>=3)
for(const page of document.getPages()){const{width,height}=page.getSize();assert.ok(Math.abs(width-595.28)<0.1);assert.ok(Math.abs(height-841.89)<0.1)}
await assert.rejects(api.contractPdf({...signed,total:signed.total+1}),/integrity/)
const legacySigned={...signed};delete legacySigned.minimumLicenseYears
legacySigned.clientSignature={...signed.clientSignature,documentHash:api.signatureDigest(JSON.stringify({...legacySigned,clientSignature:null}))}
policyDb.prepare('UPDATE rental_contracts SET data=? WHERE id=?').run(JSON.stringify(legacySigned),signed.id)
assert.deepEqual(await api.getContract(book.id,'signature-test-token'),legacySigned,'Already-signed legacy snapshot must not be regenerated')
await api.contractPdf(legacySigned)
policyDb.prepare('UPDATE rental_contracts SET data=? WHERE id=?').run(JSON.stringify(signed),signed.id)
policyDb.close()
fs.writeFileSync('tmp/signature-qa-fixture.json',JSON.stringify({contract:signed,hash:api.signatureDigest(JSON.stringify(signed)),signature:await api.signatureRecord(),history:await api.signatureHistory()}))
console.log('PASS: private versions, conflicts, frozen snapshots, invalid tokens, confirmation, consent, name, changed booking, concurrent signature, immutable signed archive; PDF generated.')
