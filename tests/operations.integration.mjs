import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
const require=createRequire(import.meta.url)
mkdirSync('tmp',{recursive:true});process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/operations-test-'));delete process.env.DATABASE_URL;delete process.env.VERCEL
await build({stdin:{contents:`export * from './lib/operations-store';export * from './lib/operations';export * from './lib/cms-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/operations-test.cjs',plugins:[{name:'test',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'test'}));b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'supabase',namespace:'test'}));b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:a.path==='empty'?'':a.path==='error'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}`:`export function createClient(){return globalThis.operationsDb}export function createAdminClient(){return globalThis.operationsDb}`}))}}]})
const api=require(resolve('tmp/operations-test.cjs')),owner={id:randomUUID(),name:'Propriétaire',role:'owner'},staff={id:randomUUID(),name:'Réception',role:'receptionist'},vid=randomUUID(),cid=randomUUID(),rid=randomUUID()
const catalog={vehicles:[{id:vid,brand:'Dacia',model:'Logan',registration_number:'123-A-6'}],customers:[{id:cid,full_name:'Client Test',phone:'0600000000'}],reservations:[{id:rid,booking_reference:'TEST-OPS',vehicle_id:vid,customer_id:cid,status:'confirmed',pickup_at:'2026-10-02T09:00:00Z',return_at:'2026-10-05T09:00:00Z',total_amount:1200,daily_rate_locked:400,customerName:'Client Test',vehicleName:'Dacia Logan',registration:'123-A-6',paid:250,simulated:500,payments:[{amount:300,direction:'payment',status:'completed',provider:'manual',received_at:'2026-10-02T10:00:00Z'},{amount:50,direction:'refund',status:'completed',provider:'manual',received_at:'2026-10-02T11:00:00Z'},{amount:500,direction:'payment',status:'completed',provider:'demo',received_at:'2026-10-02T10:00:00Z'}]}]}
const save=(kind,data,record,more={})=>api.saveOperation(owner,kind,{id:record?.id||randomUUID(),revision:record?.revision,data,...more},catalog)
assert.throws(()=>api.parseOperation('expense',{title:'Essai',date:'2026-10-02',amount:'-2',category:'Autre'}),/positif/)
assert.throws(()=>api.parseOperation('document',{customerId:cid,category:'CIN',title:'A',retentionDate:'2026-02-31'}),/date invalide/)
assert.throws(()=>api.requireOperationAccess(staff,'document'),/propriétaire/)
await assert.rejects(api.saveOperation(staff,'expense',{data:{}},catalog),/propriétaire/)
const expense=await save('expense',{title:'Carburant',category:'Carburant',date:'2026-10-02',amount:'100',vehicleId:vid,paid:true})
await assert.rejects(save('expense',{...expense.data,amount:'200'},{...expense,revision:0}),/changé/)
const UPNG=require('@pdf-lib/upng').default,pixels=new Uint8Array(400*120*4)
for(let x=20;x<380;x++){const y=Math.floor(60+25*Math.sin(x/17));for(let t=0;t<3;t++){const i=((y+t)*400+x)*4;pixels[i]=20;pixels[i+1]=30;pixels[i+2]=45;pixels[i+3]=255}}
const bytes=Buffer.from(UPNG.encode([pixels.buffer],400,120,0)),signature='data:image/png;base64,'+bytes.toString('base64')
let departure=await save('inspection',{reservationId:rid,phase:'Départ',date:'2026-10-02T10:00',mileage:'12000',fuel:'4/4',damages:'Aucun dommage',clientName:'Client Test',status:'Brouillon'})
await assert.rejects(save('inspection',{...departure.data,status:'Validé',clientApproved:true},departure,{signature}),/photo/)
await api.uploadOperationFile(owner,departure,new File([bytes],'depart.png',{type:'image/png'}));departure=await api.operationById(departure.id)
departure=await save('inspection',{...departure.data,status:'Validé',clientApproved:true},departure,{signature})
await assert.rejects(save('inspection',{...departure.data,mileage:'12001'},departure),/figé/)
await assert.rejects(api.uploadOperationFile(owner,departure,new File([bytes],'autre.png')),/figé/)
await assert.rejects(api.removePrivateFile(owner,(await api.operationFiles(departure.id))[0].id),/figées/)
let returned=await save('inspection',{reservationId:rid,phase:'Retour',date:'2026-10-05T10:00',mileage:'11999',fuel:'3/4',damages:'Rayure porte droite',damageFee:'100',clientName:'Client Test',status:'Brouillon'})
await api.uploadOperationFile(owner,returned,new File([bytes],'retour.png'));returned=await api.operationById(returned.id)
await assert.rejects(save('inspection',{...returned.data,status:'Validé',clientApproved:true},returned,{signature}),/kilométrage/)
returned=await save('inspection',{...returned.data,mileage:'12500',status:'Validé',clientApproved:true},returned,{signature})
const workflow=(await api.workflowActions()).find(x=>x.sourceId===returned.id)
assert.equal(workflow.status,'pending','Les frais validés créent une décision sans nouvelle saisie')
assert.ok(api.agencyAlerts(catalog,await api.operationRecords(),[],new Date('2026-10-05T10:00:00Z'),[workflow],true).some(x=>x.title==='Frais de retour à approuver'))
assert.ok(!api.agencyAlerts(catalog,await api.operationRecords(),[],new Date('2026-10-05T10:00:00Z'),[workflow],false).some(x=>x.title==='Frais de retour à approuver'),'La décision reste réservée au propriétaire')
await assert.rejects(api.decideWorkflowAction(staff,workflow.id,'approved','Contrôle effectué'),/propriétaire/)
await api.decideWorkflowAction(owner,workflow.id,'approved','Photos et constat vérifiés')
const payment={reservationId:rid,direction:'Encaissement',date:'2026-10-05',amount:'80',method:'Espèces',title:'Frais retour'}
const payResults=await Promise.allSettled([save('extraPayment',payment),save('extraPayment',payment)])
assert.equal(payResults.filter(x=>x.status==='fulfilled').length,1,'Les encaissements concurrents ne doivent pas dépasser les frais dus')
await save('extraPayment',{...payment,amount:'20'});await assert.rejects(save('extraPayment',{...payment,amount:'1'}),/dépasse/)
await assert.rejects(save('extraPayment',{...payment,amount:'110',direction:'Remboursement'}),/dépasse/)
await save('extraPayment',{...payment,amount:'30',direction:'Remboursement'})
const collected=await api.collectWorkflowAction(staff,workflow.id,{method:'Carte',reference:'TPE-TEST-001',confirmed:true})
assert.equal(collected.action.status,'completed','La réception enregistre le solde approuvé depuis le dossier source')
assert.equal(collected.payment.data.sourceId,returned.id,'Le règlement conserve son dossier source')
const partner={partnerAgency:'Agence A',partnerContact:'0600000001',vehicleName:'Clio',registration:'PART-1',partnerAuthorization:'AUT-1',insuranceReference:'POL-1',insuranceExpiry:'2027-10-02',insuranceExcess:'5000',startAt:'2026-10-02T10:00',endAt:'2026-10-05T10:00',amount:'300',status:'Confirmé'}
const partners=await Promise.allSettled([save('partner',partner),save('partner',partner)]);assert.equal(partners.filter(x=>x.status==='fulfilled').length,1,'Double affectation partenaire refusée')
catalog.reservations[0].status='completed'
await api.saveInvoiceSettings(owner,{ice:'',ifNumber:'',rc:'',bank:'',terms:'Paiement reçu',defaultTaxRate:'10'},0)
await api.query('CREATE TABLE IF NOT EXISTS rental_contract_preparation (reservation_id TEXT PRIMARY KEY, data TEXT NOT NULL)');await api.query('INSERT INTO rental_contract_preparation (reservation_id,data) VALUES ($1,$2)',[rid,JSON.stringify({driverAddress:'Casablanca'})])
const draft=await api.invoiceDraft(rid,catalog);assert.equal(draft.data.billingName,'Client Test');assert.equal(draft.data.billingAddress,'Casablanca');assert.equal(draft.data.taxRate,'10');assert.equal(draft.summary.total,1300)
const invoice=await save('invoice',draft.data)
assert.equal(invoice.data.total,'1300.00');assert.equal(invoice.data.paid,'350.00');assert.equal(invoice.data.balance,'950.00')
await assert.rejects(save('invoice',{...invoice.data,billingName:'Autre'},invoice),/figé/)
await assert.rejects(api.removeOperation(owner,invoice.id,invoice.revision),/interdite/)
const document=await save('document',{customerId:cid,category:'CIN',title:'TEST-CIN',retentionDate:'2027-10-02'})
await assert.rejects(api.uploadOperationFile(owner,document,new File(['<script>test</script>'],'test.pdf',{type:'application/pdf'})),/JPEG/)
await api.uploadOperationFile(owner,document,new File([bytes],'cin.png'));const currentDoc=await api.operationById(document.id)
await api.removeOperation(owner,currentDoc.id,currentDoc.revision);assert.equal((await api.operationFiles(document.id)).length,0)
await assert.rejects(api.operationById(document.id),/introuvable/)
const records=await api.operationRecords(),report=api.financeReport(catalog,records,'2026-10-01','2026-10-31'),car=report.find(x=>x.id===vid)
assert.equal(car.revenue,350);assert.equal(car.cost,100);assert.equal(car.margin,250)
assert.equal(api.financeReport(catalog,records,'2026-11-01','2026-11-30').find(x=>x.id===vid).revenue,0)
catalog.reservations[0].status='confirmed'
const alerts=api.agencyAlerts(catalog,records,[],new Date('2026-10-02T10:00:00Z'));assert.ok(alerts.some(x=>x.title==='Contrat non signé'));assert.ok(alerts.some(x=>x.title==='Solde à encaisser'))
assert.equal(api.csvCell('=SUM(1;2)'),`"'=SUM(1;2)"`)
console.log('PASS opérations : autorisations, validations, conflits de versions, états des lieux signés/figés, pièces privées, règlements concurrents, partenaires, factures, purge et rentabilité sans paiements simulés.')
