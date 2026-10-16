import assert from 'node:assert/strict'
import {test} from 'node:test'
import {canEnterSigning,contractDateInput,signatureWhatsAppUrl} from '../lib/signature-workflow'
import {boundedJsonRequest} from '../lib/bounded-request'

test('entry to signature requires consent, complete details and an idle request',()=>{
  assert.equal(canEnterSigning(false,0,false),false)
  assert.equal(canEnterSigning(true,1,false),false)
  assert.equal(canEnterSigning(true,0,true),false)
  assert.equal(canEnterSigning(true,0,false),true)
})
test('licence date controls support existing French dates and ISO but expose malformed values',()=>{
  assert.equal(contractDateInput('01/01/2020'),'2020-01-01')
  assert.equal(contractDateInput('01.01.2030'),'2030-01-01')
  assert.equal(contractDateInput('2030-01-01'),'2030-01-01')
  for(const value of ['1 January 2020','2026-02-30','bad',undefined])assert.equal(contractDateInput(value),'')
})
test('WhatsApp prepares only a personal-link message, without assuming a client phone number',()=>{
  const signing='https://example.test/reservation/contrat?reservation=test&token=fake-token'
  const link=new URL(signatureWhatsAppUrl(signing,'TEST-ONLY'))
  assert.equal(link.origin,'https://wa.me')
  assert.equal(link.pathname,'/')
  assert.match(link.searchParams.get('text')!,/TEST-ONLY/)
  assert.ok(link.searchParams.get('text')!.includes(signing))
  assert.throws(()=>signatureWhatsAppUrl('javascript:alert(1)','TEST'))
  assert.throws(()=>signatureWhatsAppUrl('https://example.test/other','TEST'))
})
test('bounded requests end stalled headers and bodies without retrying mutations',async()=>{
  const original=globalThis.fetch
  try {
    let calls=0,aborted=false
    globalThis.fetch=async(_url,init)=>{calls++;init?.signal?.addEventListener('abort',()=>{aborted=true});return new Promise<Response>(()=>{})}
    await assert.rejects(boundedJsonRequest('/test',{method:'POST'},20),/ne répond pas/)
    assert.equal(calls,1);assert.equal(aborted,true)
    globalThis.fetch=async()=>({json:()=>new Promise(()=>{})}) as unknown as Response
    await assert.rejects(boundedJsonRequest('/test',{},20),/ne répond pas/)
  } finally{globalThis.fetch=original}
})
test('bounded requests preserve HTTP failures and successful session data',async()=>{
  const original=globalThis.fetch
  try {
    globalThis.fetch=async()=>Response.json({message:'Denied'},{status:403})
    const denied=await boundedJsonRequest('/test')
    assert.equal(denied.response.status,403);assert.equal(denied.body.message,'Denied')
    globalThis.fetch=async()=>Response.json({user:{role:'owner'}})
    assert.equal((await boundedJsonRequest('/test')).body.user.role,'owner')
  } finally{globalThis.fetch=original}
})
