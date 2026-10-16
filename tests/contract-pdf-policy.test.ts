import test from 'node:test'
import assert from 'node:assert/strict'
import {PDFArray,PDFDocument,PDFRawStream,StandardFonts,decodePDFRawStream} from 'pdf-lib'
import {writeFile} from 'node:fs/promises'
import {originalContractPdf} from '../lib/contract-original-pdf'
import type {Contract} from '../lib/contract-types'
import {MIN_LICENSE_YEARS} from '../lib/contract-details'

test('new contract snapshots print two-year licence seniority without rewriting legacy PDF wording',async()=>{
 const contract:Contract={templateVersion:2,id:'TEST-POLICY',reservationId:'TEST',reference:'BTM-TEST-POLICY',createdAt:'2026-10-15T10:00:00Z',expiresAt:'2026-10-22T10:00:00Z',bookingHash:'TEST',agency:{name:'TEST QA',address:'TEST ONLY',phone:'0600000000',email:''},customer:{name:'TEST CLIENT',phone:'0600000000',email:''},vehicle:{name:'TEST CAR',registration:'TEST-001',deposit:3000,includedKm:200,extraKm:2},pickupAt:'2026-11-10T10:00:00Z',returnAt:'2026-11-13T10:00:00Z',pickupLocation:'agency',returnLocation:'agency',dailyRate:390,total:1170,terms:'TEST ONLY - NO COMMERCIAL VALUE',details:{insuranceExcess:'3000',driverIdentity:'TEST-CIN',driverLicense:'TEST-LICENCE',driverLicenseDate:'2020-01-01',driverLicenseExpiry:'2030-01-01'},agencySignature:{name:'TEST ONLY',role:'QA',image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==',revision:1},clientSignature:null}
 const oldBytes=await originalContractPdf(contract)
 const newBytes=await originalContractPdf({...contract,minimumLicenseYears:MIN_LICENSE_YEARS})
 const oldPdf=await PDFDocument.load(oldBytes),newPdf=await PDFDocument.load(newBytes)
 const content=(pdf:PDFDocument)=>{
  const contents=pdf.getPages()[1].node.Contents()
  const streams=contents instanceof PDFArray?contents.asArray().map(ref=>pdf.context.lookup(ref)): [contents]
  return streams.map(stream=>stream instanceof PDFRawStream?Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1'):'').join('\n')
 }
 const font=await newPdf.embedFont(StandardFonts.TimesRoman)
 const wording=font.encodeText('(permis délivré depuis au moins 2 ans).').toString()
 assert.ok(content(newPdf).includes(wording),'New snapshot must print the explicit two-year rule')
 assert.ok(!content(oldPdf).includes(wording),'Legacy snapshots must not receive a new legal condition')
 assert.equal(newPdf.getPageCount(),oldPdf.getPageCount())
 assert.equal(newPdf.getPageCount(),3)
 assert.equal(newPdf.getTitle(),'Contrat BTM DRIVE BTM-TEST-POLICY')
 assert.equal(contract.minimumLicenseYears,undefined,'Do not mutate archived input snapshots')
 if(process.env.PDF_LICENSE_QA_OUTPUT)await writeFile(process.env.PDF_LICENSE_QA_OUTPUT,newBytes)
})
