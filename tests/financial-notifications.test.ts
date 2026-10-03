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

test('financial notification feed is bounded',()=>{
  const items=Array.from({length:5},(_,index)=>item(String(index),false,`2026-10-03T1${index}:00:00Z`))
  assert.equal(prepareFinancialNotifications([items],'owner',2).items.length,2)
})
