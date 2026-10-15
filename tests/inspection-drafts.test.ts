import {test} from 'node:test'
import assert from 'node:assert/strict'
import {inspectionDrafts,inspectionPlanRefreshes} from '../lib/inspection-drafts'
import {agencyAlerts,type Operation,type OperationsCatalog} from '../lib/operations'

const reservation={id:'demo',status:'confirmed',customerName:'TEST',vehicleName:'Accent',registration:'DEMO',pickup_at:'2026-10-14T14:05:00Z',return_at:'2026-10-17T14:05:00Z'} as OperationsCatalog['reservations'][number]
const catalog=(status='confirmed'):OperationsCatalog=>({vehicles:[],customers:[],reservations:[{...reservation,status}]})
test('confirmed and ongoing rentals get two incomplete drafts, not inspection evidence',()=>{
 for(const status of ['confirmed','active','in_progress']){
  const drafts=inspectionDrafts(catalog(status),[])
  assert.equal(drafts.length,2)
  assert.deepEqual(drafts.map(x=>x.data.phase),['Départ','Retour'])
  assert.equal(drafts[0].data.plannedDate,'2026-10-14T14:05')
  assert.equal(drafts[1].data.plannedDate,'2026-10-17T14:05')
  for(const {data} of drafts){
   assert.equal(data.status,'Brouillon');assert.equal(data.clientApproved,false)
   for(const key of ['date','mileage','fuel','damages','fuelFee','extraKmFee'])assert.equal(data[key],'')
   assert.equal(data.clientName,'TEST');assert.equal(data.actualVehicle,'Accent')
  }
 }
})
test('requested, cancelled and completed rentals are not backfilled',()=>{
 for(const status of ['requested','cancelled','completed'])assert.equal(inspectionDrafts(catalog(status),[]).length,0)
})
test('existing drafts and validated records are never replaced, including legacy records',()=>{
 const records=['Départ','Retour'].map((phase,i)=>({id:String(i),kind:'inspection',revision:1,createdAt:'2026-10-13T10:00:00Z',updatedAt:'2026-10-13T10:00:00Z',createdBy:'test',data:{reservationId:'demo',phase,status:i?'Brouillon':'Validé'}} as Operation))
 const snapshot=JSON.stringify(records)
 assert.equal(inspectionDrafts(catalog(),records).length,0)
 assert.equal(JSON.stringify(records),snapshot)
 assert.equal(inspectionDrafts(catalog(),records.slice(0,1))[0].data.phase,'Retour')
})
test('duplicate catalogue rows do not produce duplicate slots',()=>{
 const c=catalog();c.reservations.push(reservation)
 assert.equal(inspectionDrafts(c,[]).length,2)
})
test('departure and return reminders open the correct existing draft',()=>{
 const c=catalog(),records=['Départ','Retour'].map((phase,i)=>({id:`draft-${i}`,kind:'inspection',revision:1,createdAt:'2026-10-13T10:00:00Z',updatedAt:'2026-10-13T10:00:00Z',createdBy:'test',data:{reservationId:'demo',phase,status:'Brouillon'}} as Operation))
 const departure=agencyAlerts(c,records,[],new Date('2026-10-14T15:00:00Z')).find(x=>x.id==='demo-departure')
 const returned=agencyAlerts(c,records,[],new Date('2026-10-17T15:00:00Z')).find(x=>x.id==='demo-return')
 assert.equal(departure?.href,'/gestion/operations/inspection?dossier=draft-0')
 assert.equal(returned?.href,'/gestion/operations/inspection?dossier=draft-1')
})

test('extensions refresh only untouched return planning and preserve every actual observation',()=>{
 const c=catalog(),data=inspectionDrafts(c,[])[1].data,record={id:'return',kind:'inspection',revision:1,data,createdAt:'test',updatedAt:'test',createdBy:'test'} as Operation
 c.reservations[0].return_at='2026-10-19T14:05:00Z'
 const result=inspectionPlanRefreshes(c,[record],new Set())
 assert.equal(result.length,1);assert.equal(result[0].data.plannedDate,'2026-10-19T14:05');assert.equal(record.data.plannedDate,'2026-10-17T14:05')
 assert.equal(inspectionPlanRefreshes(c,[record],new Set(['return'])).length,0)
 const patches:Operation['data'][]=[{status:'Validé'},{date:'2026-10-17T14:05'},{mileage:'1234'},{fuel:'0'},{clientApproved:true}]
 for(const patch of patches)assert.equal(inspectionPlanRefreshes(c,[{...record,data:{...data,...patch}}],new Set()).length,0)
 assert.equal(inspectionPlanRefreshes(c,[{...record,signature:'ink'}],new Set()).length,0)
 assert.equal(inspectionPlanRefreshes(c,[{...record,revision:2,data:{...data,automaticPlan:false}}],new Set()).length,0)
 assert.equal(inspectionPlanRefreshes(c,[{...record,revision:2}],new Set()).length,1,'repeated system-only refresh remains safe')
})
