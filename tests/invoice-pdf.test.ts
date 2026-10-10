import assert from 'node:assert/strict'
import test from 'node:test'
import {PDFDocument} from 'pdf-lib'
import {invoicePdf} from '../lib/invoice-pdf'
import type {Operation} from '../lib/operations'

test('issued invoices download as a valid named PDF document',async()=>{
 const record:Operation={id:'11111111-1111-4111-8111-111111111111',kind:'invoice',revision:1,createdAt:'2026-10-10T15:28:00Z',updatedAt:'2026-10-10T15:28:00Z',createdBy:'owner',data:{number:'BTM-2026-000002',date:'2026-10-10',agencyName:'BTM DRIVE',agencyAddress:'Casablanca, Maroc',agencyPhone:'06 90 92 02 02',agencyEmail:'',billingName:'TEST WEDN',billingAddress:'123 lot, Casablanca',reference:'BTM-20762D141E',vehicleName:'Volkswagen Golf',registration:'DEMO-006',pickupAt:'2026-10-10T12:18:00Z',returnAt:'2026-10-13T12:18:00Z',rentalTotal:'1470',extraTotal:'100',net:'1570',taxRate:'0',tax:'0',total:'1570',paid:'1570',balance:'0',agencyInvoiceTerms:'TEST RECETTE UNIQUEMENT — DOCUMENT SANS VALEUR COMMERCIALE'}}
 const bytes=await invoicePdf(record),pdf=await PDFDocument.load(bytes)
 assert.equal(pdf.getPageCount(),1)
 assert.equal(pdf.getTitle(),'Facture BTM-2026-000002')
})
