import test from 'node:test'
import assert from 'node:assert/strict'
import {PDFDocument} from 'pdf-lib'
import {invoicePdf,invoicePdfSummary} from '../lib/invoice-pdf'
import type {Operation} from '../lib/operations'

const record:Operation={id:'11111111-1111-4111-8111-111111111111',kind:'invoice',revision:1,createdAt:'2026-10-06T10:00:00Z',updatedAt:'2026-10-06T10:00:00Z',createdBy:'owner',data:{number:'BTM-2026-000001',date:'2026-10-06',billingName:'TEST RECETTE PARTENAIRE',billingAddress:'Casablanca',billingTaxId:'',taxRate:'20',notes:'Payée à l’agence',reservationId:'22222222-2222-4222-8222-222222222222',reference:'BTM-1E7ACFD6A9',vehicleName:'Renault Clio TEST',registration:'TEST-PART-001',pickupAt:'2026-10-20T21:00:00Z',returnAt:'2026-10-23T21:00:00Z',rentalTotal:'960.00',extraTotal:'0.00',net:'800.00',tax:'160.00',total:'960.00',paid:'960.00',balance:'0.00',agencyName:'BTM DRIVE',agencyAddress:'Casablanca, Maroc',agencyPhone:'06 90 92 02 02',agencyEmail:'contact@example.test',agencyICE:'',agencyIF:'',agencyRC:'',agencyBank:'',agencyInvoiceTerms:'Facture acquittée.'}}

test('invoice summary uses the frozen actual vehicle and figures',()=>{
  const summary=invoicePdfSummary(record)
  assert.equal(summary.vehicle,'Renault Clio TEST · TEST-PART-001')
  assert.equal(summary.amounts.at(-1)?.[1],'0,00 DH')
})

test('invoice download is a single correctly sized A4 PDF',async()=>{
  const bytes=await invoicePdf(record),pdf=await PDFDocument.load(bytes),page=pdf.getPage(0)
  assert.equal(pdf.getPageCount(),1)
  assert.ok(Math.abs(page.getWidth()-595.28)<.02)
  assert.ok(Math.abs(page.getHeight()-841.89)<.02)
  assert.ok(bytes.length>10_000)
})
