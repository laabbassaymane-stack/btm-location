import assert from 'node:assert/strict'
import test from 'node:test'
import {agencyAlerts,type OperationsCatalog} from '../lib/operations'

const vehicleId='11111111-1111-4111-8111-111111111111'
const customerId='22222222-2222-4222-8222-222222222222'
const requestedId='33333333-3333-4333-8333-333333333333'
const activeId='44444444-4444-4444-8444-444444444444'

test('les contrats terminés ne polluent pas les priorités, mais leurs soldes restent à encaisser',()=>{
 const catalog:OperationsCatalog={vehicles:[],customers:[],reservations:[
  reservation(activeId,'completed','BTM-CLOSED','2026-10-01T09:00:00Z','2026-10-05T09:00:00Z',1000,250),
 ]}
 const alerts=agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z'))
 assert.deepEqual(alerts.map(alert=>alert.title),['Solde à encaisser'])
 catalog.reservations[0].paid=1000
 assert.deepEqual(agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z')),[])
 catalog.reservations[0].status='confirmed'
 assert.equal(agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z'))[0]?.title,'Contrat non signé')
 assert.deepEqual(agencyAlerts(catalog,[],[activeId],new Date('2026-10-06T10:00:00Z')),[])
})

function reservation(id:string,status:string,reference:string,pickup:string,returnAt:string,total=1000,paid=0){
 return {id,booking_reference:reference,customer_id:customerId,vehicle_id:vehicleId,status,pickup_at:pickup,return_at:returnAt,total_amount:total,daily_rate_locked:500,customerName:'Client Test',vehicleName:'Dacia Logan',registration:'TEST-001',paid,simulated:0}
}

test('les demandes ouvrent directement le dossier à examiner',()=>{
 const catalog:OperationsCatalog={
  vehicles:[{id:vehicleId,brand:'Dacia',model:'Logan',registration_number:'TEST-001'}],
  customers:[{id:customerId,full_name:'Client Test',phone:'0600000000'}],
  reservations:[reservation(requestedId,'requested','BTM-REQUEST','2026-10-08T09:00:00Z','2026-10-10T09:00:00Z')],
 }
 const alerts=agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z'))
 assert.deepEqual(alerts.map(({title,href,action})=>({title,href,action})),[{
  title:'Demande à confirmer',
  href:`/gestion/reservations?reservation=${requestedId}#reservation-detail`,
  action:'Examiner',
 }])
})

test('les urgences passent avant les encaissements et les liens ciblent la réservation',()=>{
 const catalog:OperationsCatalog={
  vehicles:[{id:vehicleId,brand:'Dacia',model:'Logan',registration_number:'TEST-001'}],
  customers:[{id:customerId,full_name:'Client Test',phone:'0600000000'}],
  reservations:[reservation(activeId,'active','BTM-LATE','2026-10-01T09:00:00Z','2026-10-05T09:00:00Z',1000,250)],
 }
 const alerts=agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z'))
 assert.equal(alerts[0]?.title,'Retour en retard')
 const balance=alerts.find(alert=>alert.title==='Solde à encaisser')
 assert.equal(balance?.href,`/gestion/paiements?reservation=${activeId}`)
 assert.equal(balance?.action,'Encaisser')
 const contract=alerts.find(alert=>alert.title==='Contrat non signé')
 assert.equal(contract?.href,`/gestion/reservations?reservation=${activeId}#reservation-detail`)
})

test('une location terminée et soldée propose au propriétaire une facture déjà préparée',()=>{
 const catalog:OperationsCatalog={vehicles:[],customers:[],reservations:[reservation(activeId,'completed','BTM-INVOICE','2026-10-01T09:00:00Z','2026-10-05T09:00:00Z',1000,1000)]}
 const alerts=agencyAlerts(catalog,[],[],new Date('2026-10-06T10:00:00Z'),[],true)
 assert.deepEqual(alerts.map(({title,href,action})=>({title,href,action})),[{title:'Facture prête à émettre',href:`/gestion/operations/invoice?reservation=${activeId}`,action:'Vérifier et émettre'}])
 const invoice={id:'55555555-5555-4555-8555-555555555555',kind:'invoice' as const,revision:1,data:{reservationId:activeId},createdAt:'',updatedAt:'',createdBy:''}
 assert.equal(agencyAlerts(catalog,[invoice],[],new Date('2026-10-06T10:00:00Z'),[],true).some(x=>x.title==='Facture prête à émettre'),false)
})
