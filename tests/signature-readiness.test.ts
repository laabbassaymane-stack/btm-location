import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

test('owner sharing endpoint requires a confirmed, complete, unsigned contract and enabled agency signature',async()=>{
  const fixture={owner:true,status:'confirmed',details:{driverIdentity:'TEST-ID',driverLicense:'TEST-LICENCE',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2035-01-01',insuranceExcess:'3000'},signed:false,enabled:true}
  const result=await build({entryPoints:['app/api/gestion/contracts/route.ts'],bundle:true,write:false,platform:'node',format:'cjs',plugins:[{name:'readiness-fixture',setup(b){
    b.onResolve({filter:/^@\//},args=>args.path.endsWith('contract-details')?undefined:{path:args.path,namespace:'fixture'})
    b.onLoad({filter:/.*/,namespace:'fixture'},args=>{
      const contents=args.path.endsWith('contract-prefill-store')?'export async function previousDriverPrefill(){return {details:{},reference:""}}':args.path.endsWith('admin-backend')?'export const validOrigin=()=>true;':args.path.endsWith('cms-auth')?'export async function cmsOwner(){if(!fixture.owner)throw new Error("owner only")}':args.path.endsWith('contract-store')?'export async function archivedContract(){};export async function contractArchive(){return []};export async function saveContractDetails(){};export async function contractPreparationState(){return {details:fixture.details,signedContract:fixture.signed?{}:null}}':args.path.endsWith('signature-store')?'export async function signatureRecord(){return {contractEnabled:fixture.enabled,image:"TEST",contractTerms:"TEST ONLY"}}':args.path.endsWith('contract-pdf')?'export async function contractPdf(){return new Uint8Array()}':args.path.endsWith('partner-vehicle')?'export function partnerPublicVehicle(){return null}':args.path.endsWith('supabase/admin')?'export function createAdminClient(){const q={select(){return q},eq(){return q},async maybeSingle(){return {data:{id:"test",booking_reference:"TEST-REF",public_token:"fake-token",status:fixture.status,pickup_at:"2030-01-01T10:00:00Z",return_at:"2030-01-04T10:00:00Z",franchise_assurance_amount:3000,vehicle:{brand:"TEST",model:"CAR",registration_number:"TEST"}}}}};return {from(){return q}}}':'export function cmsError(error){return Response.json({message:error.message},{status:403})}'
      return {contents,loader:'js'}
    })
    b.onResolve({filter:/\.\.\/content\/route$/},()=>({path:'cms-error',namespace:'fixture'}))
  }}]})
  const module={exports:{} as {GET:(request:Request)=>Promise<Response>}}
  new Function('module','exports','fixture',result.outputFiles[0].text)(module,module.exports,fixture)
  const check=()=>module.exports.GET(new Request('https://example.test/api/gestion/contracts?reservation=test&ready=1'))
  let response=await check();assert.equal(response.status,200)
  const data=await response.json();assert.equal(data.reference,'TEST-REF');assert.match(data.url,/\/reservation\/contrat\?reservation=test&token=fake-token$/)
  fixture.status='requested';assert.equal((await check()).status,409);fixture.status='confirmed'
  const complete=fixture.details;fixture.details={} as typeof complete;response=await check();assert.equal(response.status,409);assert.equal((await response.json()).url,undefined);fixture.details=complete
  fixture.signed=true;assert.equal((await check()).status,409);fixture.signed=false
  fixture.enabled=false;assert.equal((await check()).status,409);fixture.enabled=true
  fixture.owner=false;assert.equal((await check()).status,403)
})
