import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {createRequire} from 'node:module'
import {mkdirSync,mkdtempSync} from 'node:fs'
import {resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
const require=createRequire(import.meta.url)
mkdirSync('tmp',{recursive:true});process.env.CMS_DATA_DIR=mkdtempSync(resolve('tmp/operations-test-'));delete process.env.DATABASE_URL;delete process.env.VERCEL
await build({stdin:{contents:`export * from './lib/operations-store';export * from './lib/operations';export * from './lib/cms-store';export * from './lib/reservation-readiness-store';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',packages:'external',outfile:'tmp/operations-test.cjs',plugins:[{name:'test',setup(b){b.onResolve({filter:/^server-only$/},()=>({path:'empty',namespace:'test'}));b.onResolve({filter:/supabase\/(server|admin)$/},()=>({path:'supabase',namespace:'test'}));b.onResolve({filter:/admin-backend$/},()=>({path:'error',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:a.path==='empty'?'':a.path==='error'?`export class BackendError extends Error{constructor(message,status=500){super(message);this.status=status}}`:`export function createClient(){return globalThis.operationsDb}export function createAdminClient(){return globalThis.operationsDb}`}))}}]})
globalThis.operationsDb={async rpc(name){assert.equal(name,'reserve_rental_return');return {data:{},error:null}}}
const api=require(resolve('tmp/operations-test.cjs')),owner={id:randomUUID(),name:'Propriétaire',role:'owner'},staff={id:randomUUID(),name:'Réception',role:'receptionist'},vid=randomUUID(),cid=randomUUID(),rid=randomUUID()
const catalog={vehicles:[{id:vid,brand:'Dacia',model:'Logan',registration_number:'123-A-6'}],customers:[{id:cid,full_name:'Client Test',phone:'0600000000'}],reservations:[{id:rid,booking_reference:'TEST-OPS',vehicle_id:vid,customer_id:cid,status:'confirmed',pickup_at:'2026-10-02T09:00:00Z',return_at:'2026-10-05T09:00:00Z',total_amount:1200,daily_rate_locked:400,customerName:'Client Test',vehicleName:'Dacia Logan',registration:'123-A-6',paid:250,simulated:500,payments:[{amount:300,direction:'payment',status:'completed',provider:'manual',received_at:'2026-10-02T10:00:00Z'},{amount:50,direction:'refund',status:'completed',provider:'manual',received_at:'2026-10-02T11:00:00Z'},{amount:500,direction:'payment',status:'completed',provider:'demo',received_at:'2026-10-02T10:00:00Z'}]}]}
const save=(kind,data,record,more={})=>api.saveOperation(owner,kind,{id:record?.id||randomUUID(),revision:record?.revision,data,...more},catalog)
// Real isolated SQLite store: automatic preparation must be repeatable and race-safe.
const autoId=randomUUID(),autoCatalog={...catalog,reservations:[{...catalog.reservations[0],id:autoId}]}
await Promise.all([api.ensureInspectionDrafts(owner,autoCatalog),api.ensureInspectionDrafts(staff,autoCatalog)])
const autoRecords=(await api.operationRecords('inspection')).filter(x=>x.data.reservationId===autoId)
assert.equal(autoRecords.length,2,'Concurrent preparation creates exactly one record per phase')
for(const draft of autoRecords){
 assert.equal(draft.data.status,'Brouillon');assert.equal(draft.data.clientApproved,false)
 assert.equal(draft.data.date,'');assert.equal(draft.data.fuel,'');assert.equal(draft.data.mileage,'')
 assert.equal(draft.signature,undefined);assert.equal((await api.operationFiles(draft.id)).length,0)
 assert.equal((await api.query('SELECT * FROM agency_operation_audit WHERE record_id=$1',[draft.id])).length,1)
}
const autoDeparture=autoRecords.find(x=>x.data.phase==='Départ')
await api.saveOperation(staff,'inspection',{id:autoDeparture.id,revision:autoDeparture.revision,data:{...autoDeparture.data,date:'2026-10-02T10:00',mileage:'100',fuel:'4/4',damages:'Observations test'}},autoCatalog)
const beforeAuto=JSON.stringify((await api.operationRecords('inspection')).filter(x=>x.data.reservationId===autoId))
await api.ensureInspectionDrafts(owner,autoCatalog)
assert.equal(JSON.stringify((await api.operationRecords('inspection')).filter(x=>x.data.reservationId===autoId)),beforeAuto,'Repeated preparation never overwrites staff edits')
const editedAuto=await api.operationById(autoDeparture.id)
const autoReturn=autoRecords.find(x=>x.data.phase==='Retour'),originalPlan=autoReturn.data.plannedDate
autoCatalog.reservations[0].return_at='2026-10-07T09:00:00Z'
await api.ensureInspectionDrafts(owner,autoCatalog)
assert.notEqual((await api.operationById(autoReturn.id)).data.plannedDate,originalPlan,'signed extension refreshes untouched return planning')
assert.equal((await api.operationById(autoDeparture.id)).data.date,editedAuto.data.date,'departure observations remain unchanged')
await assert.rejects(api.saveOperation(owner,'inspection',{id:editedAuto.id,revision:editedAuto.revision,data:{...editedAuto.data,phase:'Retour'}},autoCatalog),/lié/)
await assert.rejects(api.saveOperation(owner,'inspection',{id:editedAuto.id,revision:editedAuto.revision,data:{...editedAuto.data,status:'Validé',clientApproved:true}},autoCatalog),/signature/)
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
await assert.rejects(save('inspection',{...returned.data,mileage:'12500',status:'Validé',clientApproved:true},returned,{signature}),/commencé/)
catalog.reservations[0].status='in_progress'
await assert.rejects(save('inspection',{...returned.data,status:'Validé',clientApproved:true},returned,{signature}),/kilométrage/)
returned=await save('inspection',{...returned.data,mileage:'12500',status:'Validé',clientApproved:true},returned,{signature})
const workflow=(await api.workflowActions()).find(x=>x.sourceId===returned.id)
assert.equal(workflow.status,'pending','Les frais validés créent une décision sans nouvelle saisie')
assert.ok(api.agencyAlerts(catalog,await api.operationRecords(),[],new Date('2026-10-05T10:00:00Z'),[workflow],true).some(x=>x.title==='Frais de retour à approuver'))
assert.ok(!api.agencyAlerts(catalog,await api.operationRecords(),[],new Date('2026-10-05T10:00:00Z'),[workflow],false).some(x=>x.title==='Frais de retour à approuver'),'La décision reste réservée au propriétaire')
await assert.rejects(api.decideWorkflowAction(staff,workflow.id,'approved','Contrôle effectué'),/propriétaire/)
await assert.rejects(api.collectWorkflowAction(staff,workflow.id,{method:'Espèces',confirmed:true}),/pas approuvés/)
await api.decideWorkflowAction(owner,workflow.id,'approved','Photos et constat vérifiés')
const payment={reservationId:rid,direction:'Encaissement',date:'2026-10-05',amount:'80',method:'Espèces',title:'Frais retour'}
// The generic module is an archive, even if a client forges source metadata.
await assert.rejects(save('extraPayment',payment),/lecture seule/)
await assert.rejects(save('extraPayment',{...payment,amount:'100',sourceId:returned.id,sourceKind:'inspection'}),/lecture seule/)
await assert.rejects(save('extraPayment',{...payment,direction:'Remboursement'}),/lecture seule/)
const payResults=await Promise.allSettled([
 api.collectWorkflowAction(staff,workflow.id,{method:'Carte',reference:'TPE-TEST-001',confirmed:true}),
 api.collectWorkflowAction(staff,workflow.id,{method:'Carte',reference:'TPE-TEST-001',confirmed:true}),
])
assert.equal(payResults.filter(x=>x.status==='fulfilled').length,1,'Concurrent collections produce one linked movement')
const collected=payResults.find(x=>x.status==='fulfilled').value
assert.equal(collected.action.status,'completed')
assert.equal(collected.payment.data.sourceId,returned.id)
assert.equal((await api.operationById(collected.payment.id)).data.amount,'100.00','Historical source movements remain readable')
await assert.rejects(api.collectWorkflowAction(staff,workflow.id,{method:'Espèces',confirmed:true}),/déjà/)
const partner={partnerAgency:'Agence A',partnerContact:'0600000001',vehicleName:'Clio',registration:'PART-1',partnerAuthorization:'AUT-1',insuranceReference:'POL-1',insuranceExpiry:'2027-10-02',insuranceExcess:'5000',startAt:'2026-10-02T10:00',endAt:'2026-10-05T10:00',amount:'300',status:'Confirmé'}
const partners=await Promise.allSettled([save('partner',partner),save('partner',partner)]);assert.equal(partners.filter(x=>x.status==='fulfilled').length,1,'Double affectation partenaire refusée')
catalog.reservations[0].status='completed'
await api.saveInvoiceSettings(owner,{ice:'',ifNumber:'',rc:'',bank:'',terms:'Paiement reçu',defaultTaxRate:'10'},0)
await api.query('CREATE TABLE IF NOT EXISTS rental_contract_preparation (reservation_id TEXT PRIMARY KEY, data TEXT NOT NULL)');await api.query('INSERT INTO rental_contract_preparation (reservation_id,data) VALUES ($1,$2)',[rid,JSON.stringify({driverAddress:'Casablanca'})])
const draft=await api.invoiceDraft(rid,catalog);assert.equal(draft.data.billingName,'Client Test');assert.equal(draft.data.billingAddress,'Casablanca');assert.equal(draft.data.taxRate,'10');assert.equal(draft.summary.total,1300)
const invoice=await save('invoice',draft.data)
assert.equal(invoice.data.total,'1300.00');assert.equal(invoice.data.paid,'350.00');assert.equal(invoice.data.balance,'950.00')
assert.equal((await api.invoiceDraft(rid,catalog)).record.id,invoice.id,'Le lien de préparation rouvre la facture existante')
assert.equal(invoice.data.number,'BTM-2026-000001')
// A failed INSERT must roll back the counter; the successful retry gets that number.
const secondId=randomUUID();catalog.reservations.push({...catalog.reservations[0],id:secondId})
await api.query("CREATE TRIGGER reject_invoice BEFORE INSERT ON agency_operations WHEN NEW.kind='invoice' AND NEW.data LIKE '%REJECT-INVOICE%' BEGIN SELECT RAISE(ABORT,'invoice write failed'); END")
await assert.rejects(save('invoice',{...draft.data,reservationId:secondId,billingName:'REJECT-INVOICE'}),/invoice write failed/)
assert.equal((await api.query('SELECT value FROM agency_invoice_counters WHERE year=$1',['2026']))[0].value,1)
await api.query('DROP TRIGGER reject_invoice')
const retryInvoice=await save('invoice',{...draft.data,reservationId:secondId})
assert.equal(retryInvoice.data.number,'BTM-2026-000002')
assert.equal(JSON.stringify(retryInvoice).includes('INVOICE-NUMBER-'),false)
catalog.reservations.pop()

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
const legacyId=randomUUID();await api.query('INSERT INTO agency_operations(id,kind,data,revision,created_at,updated_at,created_by,immutable) VALUES($1,$2,$3,1,$4,$5,$6,1)',[legacyId,'extraPayment',JSON.stringify({data:{reservationId:randomUUID(),amount:'20',title:'Mouvement historique sans source'}}),'2025-01-01','2025-01-01',owner.id]);assert.equal((await api.operationById(legacyId)).data.title,'Mouvement historique sans source');assert.ok((await api.operationRecords('extraPayment')).some(x=>x.id===legacyId));
// Cross-store application readiness uses the real isolated operation/contract tables.
await assert.rejects(api.requireReservationReadiness(autoId,'confirmed','in_progress'),/contrat/)
await api.query('INSERT INTO rental_contracts(id,reservation_id,data,signed_at) VALUES($1,$2,$3,$4)',[randomUUID(),autoId,'{}','2026-10-02T09:00:00Z'])
await assert.rejects(api.requireReservationReadiness(autoId,'confirmed','in_progress'),/départ/)
await assert.rejects(api.requireReservationReadiness(autoId,'in_progress','completed'),/retour/)
await api.query('INSERT INTO rental_contracts(id,reservation_id,data,signed_at) VALUES($1,$2,$3,$4)',[randomUUID(),rid,'{}','2026-10-02T09:00:00Z'])
await api.requireReservationReadiness(rid,'confirmed','in_progress')
await api.requireReservationReadiness(rid,'in_progress','completed')
await api.requireReservationReadiness(autoId,'in_progress','in_progress')
// Paper inspections use the same validation/immutability rules, with an atomic private copy.
const paperRid=randomUUID(),paperCatalog={...catalog,reservations:[{...catalog.reservations[0],id:paperRid,status:'confirmed'}]}
const paperSave=(record,more={},actor=staff)=>api.saveOperation(actor,'inspection',{id:record.id,revision:record.revision,data:{...record.data,status:'Validé',clientApproved:true},...more},paperCatalog)
let paperDeparture=await api.saveOperation(staff,'inspection',{id:randomUUID(),data:{reservationId:paperRid,phase:'Départ',date:'2026-10-02T10:00',mileage:'12000',fuel:'4/4',damages:'Observations fictives',clientName:'Client Test',status:'Brouillon'}},paperCatalog)
const paperFile=new File([bytes],'copie-test.png',{type:'image/png'})
await assert.rejects(paperSave(paperDeparture,{paperFile,paperConfirmed:false}),/confirmation/)
await assert.rejects(paperSave(paperDeparture,{paperSignature:{fileId:randomUUID()}}),/signature/,'JSON cannot forge a paper attestation')
await assert.rejects(paperSave(paperDeparture,{paperFile,paperConfirmed:true}),/photo/,'A signed copy never substitutes for vehicle photos')
assert.equal((await api.operationFiles(paperDeparture.id)).length,0,'Failed validation creates no orphan copy')
await api.uploadOperationFile(staff,paperDeparture,new File([bytes],'photo-vehicule.png'));paperDeparture=await api.operationById(paperDeparture.id)
await assert.rejects(paperSave(paperDeparture,{paperFile:new File(['%PDF-invalid'],'bad.pdf'),paperConfirmed:true}))
await assert.rejects(paperSave(paperDeparture,{paperFile,paperConfirmed:true,data:{...paperDeparture.data,mileage:'12001',status:'Validé',clientApproved:true}}),/Enregistrez/,'Attestation must match saved observations')
const paperAttempts=await Promise.allSettled([paperSave(paperDeparture,{paperFile,paperConfirmed:true}),paperSave(paperDeparture,{paperFile,paperConfirmed:true})])
assert.equal(paperAttempts.filter(r=>r.status==='fulfilled').length,1,'Concurrent paper registration validates exactly once')
paperDeparture=await api.operationById(paperDeparture.id)
assert.equal(paperDeparture.signature,undefined);assert.equal(paperDeparture.data.clientApproved,true)
assert.equal(paperDeparture.paperSignature.registeredBy,staff.id)
assert.equal((await api.operationFiles(paperDeparture.id)).length,2)
const paperAttachment=await api.privateFile(paperDeparture.paperSignature.fileId)
assert.equal(paperAttachment.mime,'application/pdf');assert.equal(Buffer.from(paperAttachment.content,'base64').subarray(0,5).toString(),'%PDF-')
await assert.rejects(paperSave(paperDeparture,{paperFile,paperConfirmed:true}),/figé/)
await assert.rejects(api.removePrivateFile(owner,paperDeparture.paperSignature.fileId),/figées/)
await assert.rejects(api.removeOperation(owner,paperDeparture.id,paperDeparture.revision),/interdite/)
await api.query('INSERT INTO rental_contracts(id,reservation_id,data,signed_at) VALUES($1,$2,$3,$4)',[randomUUID(),paperRid,'{}','2026-10-02T09:00:00Z'])
await api.requireReservationReadiness(paperRid,'confirmed','in_progress')
const originalPaperContent=paperAttachment.content
await api.query('UPDATE agency_private_files SET content=$1 WHERE id=$2',['dGFtcGVyZWQ=',paperDeparture.paperSignature.fileId])
await assert.rejects(api.requireReservationReadiness(paperRid,'confirmed','in_progress'),/altérée/)
await api.query('UPDATE agency_private_files SET content=$1 WHERE id=$2',[originalPaperContent,paperDeparture.paperSignature.fileId])
let paperReturn=await api.saveOperation(staff,'inspection',{id:randomUUID(),data:{...paperDeparture.data,phase:'Retour',date:'2026-10-05T10:00',status:'Brouillon',clientApproved:false}},paperCatalog)
await api.uploadOperationFile(staff,paperReturn,new File([bytes],'photo-retour.png'));paperReturn=await api.operationById(paperReturn.id)
await assert.rejects(paperSave(paperReturn,{paperFile,paperConfirmed:true}),/commencé/)
paperCatalog.reservations[0].status='in_progress'
paperReturn=await paperSave(paperReturn,{paperFile,paperConfirmed:true})
await api.requireReservationReadiness(paperRid,'in_progress','completed')
assert.equal((await api.query('SELECT * FROM agency_operation_audit WHERE record_id=$1',[paperReturn.id])).some(r=>String(r.action).includes('Signature papier enregistrée')),true)
console.log('PASS opérations : autorisations, validations, conflits de versions, états des lieux signés/figés, pièces privées, règlements concurrents, partenaires, factures, purge, rentabilité et contrôles de remise/clôture sans paiements simulés.')
