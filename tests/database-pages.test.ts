import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readDatabaseRows,readDatabaseIds} from '../lib/database-pages'

test('history reads survive smaller server pages and new inserts without shifting original rows',async()=>{
 const original=Array.from({length:1005},(_,n)=>({id:String(n+1000)})),source=[...original]
 let calls=0
 const rows=await readDatabaseRows(async after=>{
   if(++calls===2)source.unshift({id:'0999'})
   return {data:source.filter(r=>!after||r.id>after).slice(0,200),error:null}
 })
 assert.deepEqual(rows,original)
 assert.equal(calls,7)
})

test('history reads reject missing, failed, unsorted, repeated and excessively large responses',async()=>{
 await assert.rejects(readDatabaseRows(async()=>({data:null,error:null})),/unavailable/)
 await assert.rejects(readDatabaseRows(async()=>({data:[],error:{message:'offline'}})),/unavailable/)
 await assert.rejects(readDatabaseRows(async()=>({data:[{id:'b'},{id:'a'}],error:null})),/order_invalid/)
 await assert.rejects(readDatabaseRows(async()=>({data:[{id:'a'}],error:null})),/order_invalid/)
 await assert.rejects(readDatabaseRows(async()=>({data:[{id:'a'},{id:'b'}],error:null}),1),/too_large/)
 let called=false
 assert.deepEqual(await readDatabaseIds([],async()=>{called=true;return {data:[],error:null}}),[])
 assert.equal(called,false)
})
