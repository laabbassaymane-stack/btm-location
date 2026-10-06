import test from 'node:test'
import assert from 'node:assert/strict'
import {normalizeSmsPhone,confirmationSms,sendConfirmationSms} from '../lib/confirmation-sms'
const config={accountSid:'AC'+'1'.repeat(32),authToken:'TEST-ONLY',from:'+212600000000'}
const row={phone:'06 00 00 00 00',payload:{reference:'BTM-TEST',pickupAt:'2026-10-20T21:00:00Z',returnAt:'2026-10-23T21:00:00Z'}}
test('SMS phone normalization and Casablanca confirmation without partner or contract tokens',()=>{
 assert.equal(normalizeSmsPhone(row.phone),'+212600000000')
 assert.equal(normalizeSmsPhone('0033612345678'),'+33612345678')
 assert.throws(()=>normalizeSmsPhone('invalid'))
 const text=confirmationSms(row.payload)
 assert.match(text,/20\/10\/2026 22:00/)
 assert.match(text,/BTM-TEST confirmee/)
 assert.ok(text.length<=160)
})
test('accepted provider result is distinct from delivery; POST uses normalized destination',async()=>{
 const result=await sendConfirmationSms(config,row,async (url,options)=>{
  assert.match(String(url),/api.twilio.com/)
  assert.equal(new URLSearchParams(String(options?.body)).get('To'),'+212600000000')
  return new Response(JSON.stringify({sid:'SM'+'a'.repeat(32),status:'queued'}),{status:201})
 })
 assert.equal(result.status,'accepted')
})
test('invalid phone never calls provider, definite refusal and uncertain network are not retried',async()=>{
 let calls=0
 assert.equal((await sendConfirmationSms(config,{...row,phone:'bad'},async()=>{calls++;throw new Error()})).status,'skipped')
 assert.equal(calls,0)
 assert.equal((await sendConfirmationSms(config,row,async()=>new Response('{"code":21211}',{status:400}))).status,'failed')
 assert.equal((await sendConfirmationSms(config,row,async()=>{calls++;throw new Error('SECRET-PROVIDER-DATA')})).status,'unknown')
 assert.equal(calls,1)
 assert.equal((await sendConfirmationSms(config,row,async()=>new Response('{}',{status:503}))).status,'unknown')
})
