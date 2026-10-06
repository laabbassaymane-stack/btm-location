import test from 'node:test'
import assert from 'node:assert/strict'
import {agencyAlerts,type OperationsCatalog,type Operation} from '../lib/operations'
const now=new Date('2026-10-06T10:00:00Z')
const booking={id:'booking',booking_reference:'BTM-TEST',customer_id:'client',vehicle_id:'car',status:'confirmed',pickup_at:'2026-10-07T10:00:00Z',return_at:'2026-10-10T10:00:00Z',total_amount:900,daily_rate_locked:300,customerName:'TEST',vehicleName:'Dacia Logan',registration:'TEST',paid:300,simulated:0,guaranteeRequired:2500,guaranteeHeld:0}
const catalog=(reservations=[booking]):OperationsCatalog=>({vehicles:[{id:'car',brand:'Dacia',model:'Logan',registration_number:'TEST'}],customers:[],reservations})
const op=(data:Operation['data']):Operation=>({id:'maintenance',kind:'maintenance',revision:1,data,createdAt:now.toISOString(),updatedAt:now.toISOString(),createdBy:'owner'})
test('pending demand appears; cancelled and completed bookings have no movement/contract/remittance alerts',()=>{
 const pending=agencyAlerts(catalog([{...booking,status:'pending'}]),[],[],now)
 assert.deepEqual(pending.map(x=>x.title),['Nouvelle demande de réservation'])
 const closed=agencyAlerts(catalog([{...booking,status:'cancelled'},{...booking,id:'done',status:'completed',paid:900}]),[],[],now)
 assert.equal(closed.length,0)
})
test('departure tomorrow, balance, missing guarantee and signature are notified once',()=>{
 const alerts=agencyAlerts(catalog(),[],[],now)
 for(const title of ['Départ demain','Solde à encaisser','Franchise assurance manquante','Contrat non signé'])assert.equal(alerts.filter(x=>x.title===title).length,1)
 assert.equal(agencyAlerts(catalog([{...booking,guaranteeHeld:2500}]),[],['booking'],now).some(x=>x.title==='Franchise assurance manquante'||x.title==='Contrat non signé'),false)
})
test('Casablanca tomorrow crosses month boundary; late return only for active rentals',()=>{
 const monthEnd=new Date('2026-10-31T22:30:00Z')
 assert.ok(agencyAlerts(catalog([{...booking,pickup_at:'2026-11-01T00:00:00Z'}]),[],[],monthEnd).some(x=>x.title==='Départ demain'))
 const late={...booking,status:'in_progress',return_at:'2026-10-06T09:59:00Z'}
 assert.ok(agencyAlerts(catalog([late]),[],[],now).some(x=>x.title==='Retour en retard'))
 assert.ok(agencyAlerts(catalog([{...booking,return_at:'2026-10-07T10:00:00Z'}]),[],[],now).some(x=>x.title==='Retour demain'))
})
test('compliance deadlines use 30 days; routine maintenance 7 days and 500 km; cancelled ignored',()=>{
 const c=catalog([])
 assert.ok(agencyAlerts(c,[op({vehicleId:'car',category:'Assurance',title:'Assurance',date:'2026-10-30',status:'Prévu'})],[],now).some(x=>x.title==='Assurance à renouveler'))
 assert.equal(agencyAlerts(c,[op({vehicleId:'car',category:'Vidange',title:'Vidange',date:'2026-10-30',status:'Prévu'})],[],now).length,0)
 assert.ok(agencyAlerts(c,[op({vehicleId:'car',category:'Vidange',title:'Vidange',date:'2026-12-30',status:'Prévu',dueKm:'10000',mileage:'9500'})],[],now).some(x=>x.title==='Entretien au kilométrage'))
 assert.equal(agencyAlerts(c,[op({vehicleId:'car',category:'Assurance',title:'Assurance',date:'2026-10-05',status:'Annulé'})],[],now).length,0)
})
