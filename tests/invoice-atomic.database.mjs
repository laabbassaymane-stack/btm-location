import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
const require=createRequire(import.meta.url)
const {PGlite}=require(require.resolve('@electric-sql/pglite',{paths:[process.cwd(),process.env.PGLITE_TEST_ROOT||resolve('tmp/partner-db-review')]}))
const db=new PGlite()
globalThis.invoiceTestPg=db
// Execute the production PostgreSQL statements locally, without a remote URL.
process.env.DATABASE_URL='postgres://isolated-invoice-fixture'
mkdirSync('tmp',{recursive:true})
await build({stdin:{contents:"export * from './lib/operations-store';export * from './lib/cms-store';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/invoice-pg.cjs',plugins:[{name:'isolated-postgres',setup(b){
 b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'fixture'}))
 b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'supabase',namespace:'fixture'}))
 b.onResolve({filter:/^@neondatabase\/serverless$/},()=>({path:'neon',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({resolveDir:process.cwd(),contents:a.path==='empty'?'':a.path==='supabase'?"export function createClient(){throw new Error('Remote access forbidden')}export const createAdminClient=createClient;":`export function neon(){return {query(sql,parameters){return {sql,parameters,then(resolve,reject){return globalThis.invoiceTestPg.query(sql,parameters).then(result=>resolve(result.rows),reject)}}},async transaction(statements){return globalThis.invoiceTestPg.transaction(async tx=>{const rows=[];for(const s of statements)rows.push((await tx.query(s.sql,s.parameters)).rows);return rows})}}}`}))
}}]})
const api=require(resolve('tmp/invoice-pg.cjs')),owner={id:randomUUID(),role:'owner',name:'Test owner'},rid=randomUUID(),rid2=randomUUID()
const catalog={vehicles:[],customers:[],reservations:[rid,rid2].map(id=>({id,booking_reference:id,status:'completed',customerName:'TEST',vehicleName:'TEST CAR',registration:'TEST',paid:1470,simulated:0,total_amount:1470,daily_rate_locked:490,pickup_at:'2026-10-10T10:00:00Z',return_at:'2026-10-13T10:00:00Z'}))}
const data=id=>({reservationId:id,date:'2026-10-10',billingName:'Test',billingAddress:'Casablanca',taxRate:'0'})
try{
 await api.operationRecords()
 const first=await api.saveOperation(owner,'invoice',{id:randomUUID(),data:data(rid)},catalog)
 assert.equal(first.data.number,'BTM-2026-000001')
 await db.exec("CREATE FUNCTION reject_test_invoice() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.kind='invoice' AND NEW.data LIKE '%REJECT-AUDIT%' THEN RAISE EXCEPTION 'injected invoice failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER invoice_fail BEFORE INSERT ON agency_operations FOR EACH ROW EXECUTE FUNCTION reject_test_invoice();")
 await assert.rejects(api.saveOperation(owner,'invoice',{id:randomUUID(),data:{...data(rid2),billingName:'REJECT-AUDIT'}},catalog),/injected invoice failure/)
 assert.equal((await db.query("SELECT value FROM agency_invoice_counters WHERE year='2026'")).rows[0].value,1)
 const thirdId=randomUUID();catalog.reservations.push({...catalog.reservations[0],id:thirdId});
 await assert.rejects(api.saveOperation(owner,'invoice',{id:randomUUID(),data:{...data(thirdId),date:'2027-10-10',billingName:'REJECT-AUDIT'}},catalog),/injected invoice failure/);
 assert.equal((await db.query("SELECT value FROM agency_invoice_counters WHERE year='2027'")).rows.length,0);
 const next=await api.saveOperation(owner,'invoice',{id:randomUUID(),data:data(rid2)},catalog)
 assert.equal(next.data.number,'BTM-2026-000002')
 assert.equal((await api.invoiceDraft(rid2,catalog)).record.id,next.id)
 assert.equal(JSON.stringify(next).includes('INVOICE-NUMBER-'),false)
 console.log('PASS PostgreSQL: failed invoice rolls back annual counter; retry is 000002; existing invoice reopens.')
}finally{delete process.env.DATABASE_URL;await db.close()}
