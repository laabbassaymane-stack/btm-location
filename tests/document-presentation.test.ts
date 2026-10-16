import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
const root=resolve(import.meta.dirname,'..'),source=(path:string)=>readFileSync(resolve(root,path),'utf8').replace(/\r\n/g,'\n')
const baseline=JSON.parse(source('tests/fixtures/document-presentation-baseline.json'))

test('document redesign preserves signature request, digest use, drawing and eligibility',()=>{
 const current=source('components/contract-signing.tsx'),start=current.indexOf("fetch(url,{method:'POST'")
 assert.equal(current.slice(start,current.indexOf(';const d=await r.json()',start)),baseline.signaturePost)
 assert.equal(current.slice(current.indexOf('  function point'),current.indexOf('  async function sign')),baseline.point)
 assert.equal(current.match(/  const missing=.*/)?.[0],baseline.missing)
 assert.ok(current.includes('disabled={'+baseline.disabled+'}'))
 assert.ok(current.includes('setHash(d.hash)'))
 assert.ok(current.includes("fetch(url,{cache:'no-store'})"))
})

test('receipt redesign preserves every query, aggregate and Casablanca date formatter',()=>{
 const current=source('app/reservation/recu/page.tsx')
 assert.equal(current.slice(current.indexOf('type ReceiptReservation'),current.indexOf('  return <ReceiptView')),baseline.receiptLogic)
 for(const expression of ['money(payment.amount)','money(Math.max(0, netPaid))','money(booking.total_amount)','money(Math.max(0, booking.total_amount - netPaid))','dateTime(payment.received_at)','dateTime(booking.pickup_at)','dateTime(booking.return_at)','dateTime(new Date().toISOString())'])assert.ok(current.includes(expression))
 const view=source('components/client/receipt-view.tsx')
 assert.doesNotMatch(view,/Math\.|new Date|Intl\.|createAdminClient|\.from\(/)
})

// Protected-file hashes refreshed for paper methods and the approved licence-policy snapshot.
// Keep the electronic signature mutation itself identical, except its shared signed guard.
test('paper-aware document APIs remain pinned and electronic signing mutation is preserved',()=>{
 for(const [path,digest] of Object.entries(baseline.protectedFiles))assert.equal(createHash('sha256').update(readFileSync(resolve(root,path))).digest('hex'),digest,path)
 const store=source('lib/contract-store.ts')
 const signing=store.slice(store.indexOf('export async function signContract('),store.indexOf('export async function contractArchive(')).trim().replace('if(contractSigned(current))','if(current.clientSignature)')
 assert.equal(signing,baseline.digitalSignFunction)
})
