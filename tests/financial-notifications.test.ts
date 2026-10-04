import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareFinancialNotifications, type FinancialNotification } from '../lib/financial-notifications'

const item=(id:string,ownerOnly:boolean,createdAt:string):FinancialNotification=>({
  id,ownerOnly,createdAt,kind:ownerOnly?'payment_adjustment':'rental_transfer',
  title:id,description:id,reservationReference:'BTM-TEST',dateLabel:createdAt,href:'/gestion/paiements',
})

test('financial notifications are role-scoped, ordered and counted',()=>{
  const groups=[[item('verification-old',false,'2026-10-03T10:00:00Z')],[item('owner-new',true,'2026-10-03T12:00:00Z'),item('verification-mid',false,'2026-10-03T11:00:00Z')]]
  const receptionist=prepareFinancialNotifications(groups,'receptionist')
  assert.deepEqual(receptionist.items.map(value=>value.id),['verification-mid','verification-old'])
  assert.deepEqual(receptionist.counts,{total:2,verification:2,ownerDecision:0})
  const owner=prepareFinancialNotifications(groups,'owner')
  assert.deepEqual(owner.items.map(value=>value.id),['owner-new','verification-mid','verification-old'])
  assert.deepEqual(owner.counts,{total:3,verification:2,ownerDecision:1})
})

test('financial notification totals remain complete across pages above former limits',()=>{
  const items=Array.from({length:301},(_,index)=>item(String(index).padStart(3,'0'),false,new Date(Date.UTC(2026,9,3,0,index)).toISOString()))
  const first=prepareFinancialNotifications([items],'owner',{page:1,pageSize:50})
  assert.equal(first.items.length,50)
  assert.deepEqual(first.counts,{total:301,verification:301,ownerDecision:0})
  assert.deepEqual(first.pagination,{page:1,pageSize:50,total:301,totalPages:7})
  const last=prepareFinancialNotifications([items],'owner',{page:7,pageSize:50})
  assert.equal(last.items.length,1)
  assert.equal(last.items[0]?.id,'000')
})

test('database totals can be supplied independently from the loaded page candidates',()=>{
  const items=Array.from({length:100},(_,index)=>item(String(index),false,new Date(Date.UTC(2026,9,3,0,index)).toISOString()))
  const feed=prepareFinancialNotifications([items],'owner',{page:2,pageSize:50,total:201,counts:{total:301,verification:201,ownerDecision:100}})
  assert.equal(feed.items.length,50)
  assert.deepEqual(feed.counts,{total:301,verification:201,ownerDecision:100})
  assert.deepEqual(feed.pagination,{page:2,pageSize:50,total:201,totalPages:5})
})
