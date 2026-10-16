import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkAvailability, verifiedAvailability } from '../lib/payment-service'

const pickupAt='2026-11-10T09:00:00.000Z',returnAt='2026-11-13T09:00:00.000Z'
const valid={pickupAt,returnAt,availability:{car:true,blocked:false}}

test('availability evidence must match the requested period and contain boolean results',()=>{
  assert.deepEqual(verifiedAvailability(valid,pickupAt,returnAt),valid)
  for(const payload of [null,{},[],{...valid,pickupAt:returnAt},{...valid,returnAt:'bad'},
    {...valid,availability:null},{...valid,availability:[]},{...valid,availability:{car:'true'}}]) {
    assert.throws(()=>verifiedAvailability(payload,pickupAt,returnAt))
  }
  assert.equal(verifiedAvailability({...valid,availability:{}},pickupAt,returnAt).availability.car,undefined)
})

test('HTTP failure, malformed JSON, bad evidence and disconnects reject rather than return availability',async()=>{
  const previous=globalThis.fetch
  try {
    for(const response of [new Response('down',{status:503}),new Response('not json'),Response.json({...valid,pickupAt:returnAt})]) {
      globalThis.fetch=async()=>response
      await assert.rejects(checkAvailability(pickupAt,returnAt))
    }
    globalThis.fetch=async()=>{throw new TypeError('offline')}
    await assert.rejects(checkAvailability(pickupAt,returnAt))
    globalThis.fetch=async(_input,options)=>{
      assert.equal(options?.cache,'no-store')
      assert.ok(options?.signal)
      return Response.json(valid)
    }
    assert.deepEqual(await checkAvailability(pickupAt,returnAt),valid)
  } finally {globalThis.fetch=previous}
})

test('cancelled checks abort the network request and cannot return a success result',async()=>{
  const previous=globalThis.fetch
  try {
    globalThis.fetch=async(_input,options)=>new Promise((_resolve,reject)=>{
      options?.signal?.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})
    })
    const controller=new AbortController()
    const pending=checkAvailability(pickupAt,returnAt,controller.signal)
    controller.abort()
    await assert.rejects(pending,/aborted/)
  } finally {globalThis.fetch=previous}
})
