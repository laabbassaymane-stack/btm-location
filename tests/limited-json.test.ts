import assert from 'node:assert/strict'
import {test} from 'node:test'
import {limitedJson} from '../lib/limited-json'

test('bounded JSON accepts exact byte limit and rejects oversized streamed chunks',async()=>{
 const json='{"name":"é"}',bytes=new TextEncoder().encode(json)
 assert.deepEqual(await limitedJson(new Request('https://test.local',{method:'POST',body:json}),bytes.length),{name:'é'})
 let cancelled=false
 const body=new ReadableStream<Uint8Array>({start(c){c.enqueue(bytes.slice(0,4));c.enqueue(bytes.slice(4));},cancel(){cancelled=true}})
 const request=new Request('https://test.local',{method:'POST',body,duplex:'half'} as RequestInit)
 await assert.rejects(limitedJson(request,bytes.length-1),{status:413});assert.equal(cancelled,true)
})

test('bounded JSON stops stalled or broken streams and returns a controlled error',async()=>{
 let cancelled=false
 const body=new ReadableStream<Uint8Array>({cancel(){cancelled=true}})
 const request=new Request('https://test.local',{method:'POST',body,duplex:'half'} as RequestInit)
 await assert.rejects(limitedJson(request,100,15),{status:408});assert.equal(cancelled,true)
 const broken=new ReadableStream<Uint8Array>({start(c){c.error(new Error('disconnected'))}})
 await assert.rejects(limitedJson(new Request('https://test.local',{method:'POST',body:broken,duplex:'half'} as RequestInit),100),{status:400})
})
