import 'server-only'
import {randomUUID} from 'node:crypto'
import {query,queryTransaction,contentRecord} from './cms-store'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {partnerPublicVehicle,partnerProtectedFields,partnerVehicleKey} from './partner-vehicle'
import {BackendError} from './admin-backend'
import {signatureDigest,validateSignature} from './agency-signature'
import {inspectionDocumentHash,type InspectionConsent} from './inspection-consent'
import {handoverBinding,writeHandoverEvidence} from './handover-evidence'
import {isRealPayment} from './real-payment'
import {casablancaTimeToIso} from './casablanca-time'
import {parseOperation,operationModules,operationFees,type Operation,type OperationKind,type OperationsCatalog,type PrivateFile,type WorkflowAction} from './operations'
export async function operationsActor(){const db=await createClient();const{data,error}=await db.auth.getClaims();const id=data?.claims?.sub;if(error||!id)throw new BackendError('Connexion requise.',401);const p=await db.from('profiles').select('role,is_active,full_name').eq('id',id).single();if(p.error||!p.data?.is_active||!['owner','receptionist'].includes(p.data.role))throw new BackendError('Accès non autorisé.',403);return{id,role:p.data.role,name:p.data.full_name}}
export type OperationsActor=Awaited<ReturnType<typeof operationsActor>>
export function requireOperationAccess(actor:OperationsActor,kind:OperationKind){if(operationModules[kind].ownerOnly&&actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403)}
let schemaReady:Promise<void>|undefined
async function schema(){if(schemaReady)return schemaReady;schemaReady=initializeSchema().catch(e=>{schemaReady=undefined;throw e});return schemaReady}
async function initializeSchema(){await query('CREATE TABLE IF NOT EXISTS agency_operations (id TEXT PRIMARY KEY, kind TEXT NOT NULL, slot TEXT UNIQUE, data TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT NOT NULL,immutable INTEGER NOT NULL DEFAULT 0,last_mutation TEXT)');await query('CREATE TABLE IF NOT EXISTS agency_private_files (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL)');await query('CREATE INDEX IF NOT EXISTS agency_private_files_record ON agency_private_files(record_id)');await query('CREATE TABLE IF NOT EXISTS agency_operation_audit (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, changed_at TEXT NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_invoice_settings (id INTEGER PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_inspection_consents(signature_hash TEXT PRIMARY KEY,record_id TEXT NOT NULL,document_hash TEXT NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_invoice_counters (year TEXT PRIMARY KEY, value INTEGER NOT NULL)');try{await query('SELECT immutable FROM agency_operations LIMIT 0')}catch{await query('ALTER TABLE agency_operations ADD COLUMN immutable INTEGER NOT NULL DEFAULT 0')}try{await query('SELECT last_mutation FROM agency_operations LIMIT 0')}catch{await query('ALTER TABLE agency_operations ADD COLUMN last_mutation TEXT')}await query('CREATE TABLE IF NOT EXISTS agency_mutation_guards (id TEXT PRIMARY KEY, accepted INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_extra_balances (reservation_id TEXT PRIMARY KEY, cap INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, last_mutation TEXT)');await query('CREATE TABLE IF NOT EXISTS agency_partner_locks (vehicle_key TEXT PRIMARY KEY, revision INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_partner_slots (id TEXT PRIMARY KEY, vehicle_key TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, active INTEGER NOT NULL)');await query("CREATE TABLE IF NOT EXISTS agency_workflow_actions (id TEXT PRIMARY KEY,source_id TEXT NOT NULL,kind TEXT NOT NULL,reservation_id TEXT NOT NULL,status TEXT NOT NULL,amount INTEGER NOT NULL,created_at TEXT NOT NULL,created_by TEXT NOT NULL,decided_at TEXT,decided_by TEXT,decision_note TEXT,completed_at TEXT,completed_by TEXT,UNIQUE(source_id,kind))")}
const toRecord=(r:Record<string,unknown>):Operation=>({...JSON.parse(String(r.data)),id:String(r.id),kind:r.kind as OperationKind,revision:Number(r.revision),createdAt:String(r.created_at),updatedAt:String(r.updated_at),createdBy:String(r.created_by),...(r.kind==='partner'?{assignmentLocked:Number(r.immutable)===1}:{})})
export async function operationRecords(kind?:OperationKind){await schema();const rows=kind?await query('SELECT * FROM agency_operations WHERE kind=$1 ORDER BY updated_at DESC',[kind]):await query('SELECT * FROM agency_operations ORDER BY updated_at DESC');return rows.map(toRecord)}
export async function operationById(id:string){await schema();const rows=await query('SELECT * FROM agency_operations WHERE id=$1',[id]);if(!rows.length)throw new BackendError('Dossier introuvable.',404);return toRecord(rows[0])}
const toWorkflow=(r:Record<string,unknown>):WorkflowAction=>({id:String(r.id),sourceId:String(r.source_id),kind:'return_fees',reservationId:String(r.reservation_id),status:String(r.status) as WorkflowAction['status'],amountDh:Number(r.amount)/100,createdAt:String(r.created_at),createdBy:String(r.created_by),...(r.decided_at?{decidedAt:String(r.decided_at)}:{}),...(r.decided_by?{decidedBy:String(r.decided_by)}:{}),...(r.decision_note?{decisionNote:String(r.decision_note)}:{}),...(r.completed_at?{completedAt:String(r.completed_at)}:{}),...(r.completed_by?{completedBy:String(r.completed_by)}:{})})
export async function workflowActions(){await schema();const records=await operationRecords();for(const source of records){const amount=operationFees(source.data);if(source.kind==='inspection'&&source.data.phase==='Retour'&&source.data.status==='Validé'&&amount>0)await query("INSERT INTO agency_workflow_actions (id,source_id,kind,reservation_id,status,amount,created_at,created_by) VALUES ($1,$2,'return_fees',$3,'pending',$4,$5,$6) ON CONFLICT(source_id,kind) DO NOTHING",[randomUUID(),source.id,String(source.data.reservationId),Math.round(amount*100),source.updatedAt,source.createdBy])}return(await query('SELECT * FROM agency_workflow_actions ORDER BY created_at DESC')).map(toWorkflow)}
export async function workflowForSource(sourceId:string){return(await workflowActions()).find(x=>x.sourceId===sourceId)}
export async function decideWorkflowAction(actor:OperationsActor,id:string,decision:'approved'|'rejected',note:string){if(actor.role!=='owner')throw new BackendError('Décision réservée au propriétaire.',403);const clean=note.trim();if(clean.length<3||clean.length>1000)throw new BackendError('Ajoutez une note de décision.',400);const now=new Date().toISOString(),rows=await query('UPDATE agency_workflow_actions SET status=$1,decided_at=$2,decided_by=$3,decision_note=$4 WHERE id=$5 AND status=\'pending\' RETURNING *',[decision,now,actor.id,clean,id]);if(!rows.length)throw new BackendError('Cette décision a déjà été traitée. Actualisez le dossier.',409);const action=toWorkflow(rows[0]);await audit(action.sourceId,actor.id,decision==='approved'?'Frais de retour approuvés':'Frais de retour rejetés');return action}
export async function collectWorkflowAction(actor:OperationsActor,id:string,input:{method?:unknown;reference?:unknown;confirmed?:unknown}){await schema();const method=typeof input.method==='string'?input.method:'',reference=typeof input.reference==='string'?input.reference.trim():'';if(!['Espèces','Virement','Carte'].includes(method))throw new BackendError('Choisissez un mode d’encaissement.',400);if(input.confirmed!==true)throw new BackendError('Confirmez que le montant a réellement été reçu.',400);if(method!=='Espèces'&&reference.length<3)throw new BackendError('Ajoutez la référence du règlement.',400);if(reference.length>120)throw new BackendError('Référence trop longue.',400);const rows=await query("SELECT * FROM agency_workflow_actions WHERE id=$1 AND status='approved'",[id]);if(!rows.length)throw new BackendError('Ces frais ne sont pas approuvés ou ont déjà été encaissés.',409);const action=toWorkflow(rows[0]),records=await operationRecords(),paid=Math.round(records.filter(x=>x.kind==='extraPayment'&&x.data.reservationId===action.reservationId).reduce((n,x)=>n+Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1),0)*100),amount=Math.round(action.amountDh*100)-paid;if(amount<=0)throw new BackendError('Ces frais sont déjà intégralement encaissés.',409);const source=records.find(x=>x.id===action.sourceId);if(!source)throw new BackendError('Dossier source introuvable.',404);const operationId=randomUUID(),mutation=randomUUID(),now=new Date().toISOString(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca'}).format(new Date()),data={reservationId:action.reservationId,direction:'Encaissement',date,amount:(amount/100).toFixed(2),method,title:'Frais validés dans l’état des lieux de retour',sourceId:action.sourceId,sourceKind:'inspection',sourceRevision:String(source.revision),reference};const statements=[{sql:'INSERT INTO agency_extra_balances (reservation_id,cap,paid) VALUES ($1,$2,0) ON CONFLICT(reservation_id) DO UPDATE SET cap=excluded.cap',parameters:[action.reservationId,Math.round(action.amountDh*100)]},{sql:'UPDATE agency_extra_balances SET paid=paid+$1,last_mutation=$2 WHERE reservation_id=$3 AND paid+$4<=cap',parameters:[amount,mutation,action.reservationId,amount]},{sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_extra_balances WHERE reservation_id=$2 AND last_mutation=$3))',parameters:[mutation,action.reservationId,mutation]},{sql:'INSERT INTO agency_operations (id,kind,slot,data,revision,created_at,updated_at,created_by,immutable) SELECT $1,\'extraPayment\',NULL,$2,1,$3,$4,$5,1 WHERE EXISTS(SELECT 1 FROM agency_mutation_guards WHERE id=$6) RETURNING id',parameters:[operationId,JSON.stringify({data}),now,now,actor.id,mutation]},{sql:"UPDATE agency_workflow_actions SET status='completed',completed_at=$1,completed_by=$2 WHERE id=$3 AND status='approved' AND EXISTS(SELECT 1 FROM agency_mutation_guards WHERE id=$4)",parameters:[now,actor.id,id,mutation]},{sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) SELECT $1,$2,$3,$4,$5 WHERE EXISTS(SELECT 1 FROM agency_mutation_guards WHERE id=$6)',parameters:[randomUUID(),action.sourceId,actor.id,'Frais de retour encaissés',now,mutation]},{sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}] as {sql:string;parameters:(string|number|null)[]}[];const results=await queryTransaction(statements);if(!results[3].length)throw new BackendError('Le solde a changé. Actualisez puis réessayez.',409);return{action:{...action,status:'completed' as const,completedAt:now,completedBy:actor.id},payment:await operationById(operationId)}}
export async function operationFiles(recordId:string):Promise<PrivateFile[]>{await schema();return(await query('SELECT id,record_id,name,mime,size,created_at FROM agency_private_files WHERE record_id=$1 ORDER BY created_at',[recordId])).map(x=>({id:String(x.id),recordId:String(x.record_id),name:String(x.name),mime:String(x.mime),size:Number(x.size),createdAt:String(x.created_at)}))}
export async function operationsCatalog():Promise<OperationsCatalog>{
 const db=createAdminClient();const[v,c,r]=await Promise.all([db.from('vehicles').select('id,brand,model,registration_number').order('brand'),db.from('customers').select('id,full_name,phone').order('full_name'),db.from('reservations').select('id,booking_reference,customer_id,vehicle_id,partner_operation_id,actual_vehicle,updated_at,status,pickup_at,return_at,total_amount,daily_rate_locked,franchise_assurance_amount,customer:customers!reservations_customer_id_fkey(full_name),vehicle:vehicles!reservations_vehicle_id_fkey(brand,model,registration_number),payments(amount,status,direction,provider,metadata,external_reference,received_at)').order('pickup_at',{ascending:false})])
 if(v.error||c.error||r.error)throw new BackendError('Impossible de charger les véhicules, clients et réservations.',503)
 return{vehicles:v.data,customers:c.data,reservations:r.data.map(x=>{const net=(demo:boolean)=>x.payments.filter(p=>p.status==='completed'&&(!isRealPayment(p))===demo).reduce((n,p)=>n+p.amount*(p.direction==='refund'?-1:1),0);return{id:x.id,booking_reference:x.booking_reference,customer_id:x.customer_id,vehicle_id:x.vehicle_id,partner_operation_id:x.partner_operation_id,updated_at:x.updated_at,status:x.status,pickup_at:x.pickup_at,return_at:x.return_at,total_amount:x.total_amount,daily_rate_locked:x.daily_rate_locked,franchise_assurance_amount:x.franchise_assurance_amount,customerName:x.customer?.full_name??'',vehicleName:partnerPublicVehicle(x.actual_vehicle)?.vehicleName||`${x.vehicle?.brand??''} ${x.vehicle?.model??''}`.trim(),registration:partnerPublicVehicle(x.actual_vehicle)?.registration||x.vehicle?.registration_number||'',paid:net(false),simulated:net(true),payments:x.payments}})}
}
export async function invoiceDraft(reservationId:string,catalog?:OperationsCatalog){
 await schema();const c=catalog??await operationsCatalog(),reservation=c.reservations.find(x=>x.id===reservationId)
 if(!reservation)throw new BackendError('Réservation introuvable.',404)
 if(reservation.status!=='completed')throw new BackendError('Terminez la réservation avant de préparer sa facture.',409)
 const records=await operationRecords(),existing=records.find(x=>x.kind==='invoice'&&x.data.reservationId===reservationId)
 if(existing)return{record:existing}
 const workflows=await workflowActions(),unresolved=workflows.find(x=>x.reservationId===reservationId&&['pending','approved'].includes(x.status))
 if(unresolved)throw new BackendError(unresolved.status==='pending'?'Décidez d’abord des frais de retour.':'Encaissez d’abord les frais de retour approuvés.',409)
 await query('CREATE TABLE IF NOT EXISTS rental_contract_preparation (reservation_id TEXT PRIMARY KEY, data TEXT NOT NULL)')
 const prepared=await query('SELECT data FROM rental_contract_preparation WHERE reservation_id=$1',[reservationId]),details=prepared.length?JSON.parse(String(prepared[0].data)) as Record<string,unknown>:{}
 const settings=await invoiceSettings(),fees=workflows.filter(x=>x.reservationId===reservationId&&x.status==='completed').reduce((n,x)=>n+x.amountDh,0),extras=records.filter(x=>x.kind==='extraPayment'&&x.data.reservationId===reservationId).reduce((n,x)=>n+Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1),0),total=reservation.total_amount+fees,paid=reservation.paid+extras
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),data:Operation['data']={reservationId,date,billingName:reservation.customerName,billingAddress:typeof details.driverAddress==='string'?details.driverAddress:'',billingTaxId:'',taxRate:settings.data.defaultTaxRate??'',notes:''}
 const missing:string[]=[];if(!data.billingAddress)missing.push('adresse de facturation');if(!data.taxRate)missing.push('taux de taxe par défaut')
 return{data,summary:{reference:reservation.booking_reference,vehicle:`${reservation.vehicleName} · ${reservation.registration}`,rentalTotal:reservation.total_amount,extraTotal:fees,total,paid,balance:Math.max(0,total-paid),missing}}
}
const fail=(message:string):never=>{throw new BackendError(message,400)}
export async function saveOperation(actor:OperationsActor,kind:OperationKind,body:Record<string,unknown>,catalog:OperationsCatalog){
 requireOperationAccess(actor,kind);if(kind==='extraPayment')throw new BackendError('Historique en lecture seule. Encaissez les frais depuis leur état des lieux de retour approuvé.',403);await schema();let data:Operation['data'];try{data=parseOperation(kind,body.data)}catch(e){return fail(e instanceof Error?e.message:'Données invalides.')}
 const id=typeof body.id==='string'?body.id:randomUUID();if(!/^[0-9a-f-]{36}$/i.test(id))return fail('Identifiant invalide.')
 const all=await operationRecords(),previous=all.find(x=>x.id===id),peers=all.filter(x=>x.id!==id)
 if(previous&&previous.kind!==kind)return fail('Type de dossier incompatible.')
 if(previous&&(kind==='invoice'||(kind==='inspection'&&previous.data.status==='Validé')))throw new BackendError('Ce document validé est figé. Créez un nouveau dossier de correction.',409)
 if(body.revision!==undefined&&!previous)throw new BackendError('Ce dossier a été supprimé. Rechargez la liste.',409)
 if(previous&&body.revision!==previous.revision)throw new BackendError('Ce dossier a changé. Rechargez-le.',409)
 if(kind==='partner'&&previous?.assignmentLocked&&partnerProtectedFields.some(key=>data[key]!==previous.data[key]))throw new BackendError('Véhicule affecté : ses identifiants et sa période sont figés. Utilisez le retour au véhicule initial avant de préparer le contrat.',409)
 const reservation=catalog.reservations.find(x=>x.id===data.reservationId)
 if(kind==='partner'&&previous?.assignmentLocked&&data.status!==previous.data.status&&!(data.status==='Restitué'&&reservation?.status==='completed')&&!(data.status==='Annulé'&&reservation?.status==='cancelled'))throw new BackendError('Clôturez d’abord la réservation avant de clôturer le dossier partenaire.',409)
 if(data.reservationId&&!reservation)return fail('Réservation introuvable.')
 if(kind==='maintenance'&&actor.role!=='owner'&&(data.blockingStart||data.blockingEnd||previous?.data.blockingStart||previous?.data.blockingEnd))throw new BackendError('L’immobilisation se gère avec le compte propriétaire.',403)
 if(data.vehicleId&&!catalog.vehicles.some(x=>x.id===data.vehicleId))return fail('Véhicule introuvable.')
 if(data.customerId&&!catalog.customers.some(x=>x.id===data.customerId))return fail('Client introuvable.')
 if(data.vehicleId&&reservation&&reservation.vehicle_id!==data.vehicleId)return fail('Le véhicule ne correspond pas à la réservation.')
 for(const field of operationModules[kind].fields)if(field.type==='datetime-local'&&data[field.key]){try{casablancaTimeToIso(String(data[field.key]))}catch(e){return fail(e instanceof Error?e.message:'Date invalide.')}}
 let signature=body.signature===''?undefined:previous?.signature,consent:InspectionConsent|undefined,slot:string|null=null
 if(kind==='inspection'){
  slot=`inspection:${data.reservationId}:${data.phase}`
  if(reservation?.status==='cancelled')return fail('La réservation est annulée.')
  if(peers.some(x=>x.kind==='inspection'&&x.data.reservationId===data.reservationId&&x.data.phase===data.phase))throw new BackendError('Un état des lieux existe déjà pour cette phase. Ouvrez-le.',409)
  // Server-derived identity and exact attachments form part of the signed contents.
  data.actualVehicle=String(reservation?.vehicleName||'');data.actualRegistration=String(reservation?.registration||'')
  const fileRows=await query('SELECT * FROM agency_private_files WHERE record_id=$1 ORDER BY id',[id])
  const bookingBinding=handoverBinding({...reservation!,franchise_assurance_amount:reservation!.franchise_assurance_amount??0})
  const documentHash=inspectionDocumentHash(data,fileRows,bookingBinding)
  const requestedApproval=data.clientApproved===true
  if(signature&&(!previous?.consent||previous.consent.documentHash!==documentHash)){signature=undefined;data.clientApproved=false}
  if(body.signature){const signed=await validateSignature({name:data.clientName,role:'Client',reason:'État des lieux',image:body.signature,revision:0,enabled:true,authorized:true,contractEnabled:false,contractTerms:''});signature=signed.image;if(signature===previous?.signature&&!previous?.consent){signature=undefined;data.clientApproved=false}}
  if(signature){
   const signatureHash=signatureDigest(signature),bindings=await query('SELECT record_id,document_hash FROM agency_inspection_consents WHERE signature_hash=$1',[signatureHash])
   if(bindings.length&&(bindings[0].record_id!==id||bindings[0].document_hash!==documentHash)){
    if(previous?.signature===signature&&data.status!=='Validé'){signature=undefined;data.clientApproved=false}
    else throw new BackendError('La signature ne correspond plus au contenu du constat. Faites vérifier et signer le document à nouveau.',409)
   }
   if(signature){if(body.signature)data.clientApproved=requestedApproval;consent={version:1,documentHash,signatureHash,bookingBinding,consentedAt:data.clientApproved===true?(previous?.consent?.documentHash===documentHash&&previous.consent.consentedAt?previous.consent.consentedAt:new Date().toISOString()):''}}
  }
  if(!signature)data.clientApproved=false
  if(data.status==='Validé'){
   if(!signature||data.clientApproved!==true)return fail('La signature et la validation explicite du client sont obligatoires.')
   if(!previous||(await operationFiles(id)).filter(x=>x.mime.startsWith('image/')).length===0)return fail('Enregistrez le brouillon puis ajoutez au moins une photo du véhicule avant validation.')
   if(String(data.clientName).normalize('NFKC').toLocaleLowerCase()!==reservation!.customerName.trim().normalize('NFKC').toLocaleLowerCase())return fail('Le signataire doit être le client de la réservation.')
   if(data.phase==='Retour'){const departure=peers.find(x=>x.kind==='inspection'&&x.data.reservationId===data.reservationId&&x.data.phase==='Départ'&&x.data.status==='Validé');if(!departure)return fail('Validez d’abord l’état des lieux de départ.');if(Number(data.mileage)<Number(departure.data.mileage)||String(data.date)<String(departure.data.date))return fail('Le retour ne peut pas précéder le départ ni avoir un kilométrage inférieur.')}
  }
  // The actual vehicle is frozen into each inspection, including partner cars.
  data.actualVehicle=String(reservation?.vehicleName||'');data.actualRegistration=String(reservation?.registration||'')
 }
 if(kind==='partner'&&reservation&&previous){
  const signedIds=await signedReservationIds()
  if(signedIds.includes(reservation.id)&&(['vehicleName','registration','insuranceExcess','partnerAgency','partnerAuthorization','reservationId'].some(key=>data[key]!==previous.data[key])||data.status==='Annulé'))throw new BackendError('Le véhicule et l’agence partenaire sont liés à un contrat signé. Ils ne peuvent plus être remplacés dans ce dossier.',409)
 }
 if(kind==='partner'&&data.status!=='Annulé'){

  if(reservation&&['confirmed','active','in_progress','completed'].includes(reservation.status)&&data.status==='Prévu')return fail('Confirmez la mise à disposition du partenaire pour cette réservation.')
  if(reservation&&(Date.parse(casablancaTimeToIso(String(data.startAt)))>Date.parse(reservation.pickup_at)||Date.parse(casablancaTimeToIso(String(data.endAt)))<Date.parse(reservation.return_at)))return fail('La période partenaire doit couvrir toute la réservation.')
  if(reservation&&String(data.insuranceExpiry)<reservation.return_at.slice(0,10))return fail('L’assurance partenaire doit couvrir la date de retour.')
  if(reservation)slot=`partner:${reservation.id}`
  const overlaps=peers.some(x=>x.kind==='partner'&&x.data.status!=='Annulé'&&partnerVehicleKey(String(x.data.registration))===partnerVehicleKey(String(data.registration))&&String(x.data.startAt)<String(data.endAt)&&String(x.data.endAt)>String(data.startAt));if(overlaps)throw new BackendError('Ce véhicule partenaire est déjà affecté sur cette période.',409)
 }
 if(kind==='invoice'){
  if(!reservation||reservation.status!=='completed')return fail('La réservation doit être terminée avant facturation.')
  slot=`invoice:${reservation.id}`;if(peers.some(x=>x.kind==='invoice'&&x.data.reservationId===reservation.id))throw new BackendError('Une facture existe déjà pour cette réservation.',409)
  const inspection=peers.find(x=>x.kind==='inspection'&&x.data.reservationId===reservation.id&&x.data.phase==='Retour'&&x.data.status==='Validé'),actions=(await workflowActions()).filter(x=>x.reservationId===reservation.id)
  if(actions.some(x=>['pending','approved'].includes(x.status)))throw new BackendError('Traitez entièrement les frais de retour avant d’émettre la facture.',409)
  const approved=actions.filter(x=>x.status==='completed')
  const fees=approved.reduce((sum,x)=>sum+x.amountDh,0),total=reservation.total_amount+fees
  const extraPaid=peers.filter(x=>x.kind==='extraPayment'&&x.data.reservationId===reservation.id).reduce((n,x)=>n+Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1),0)
  // Resolve this placeholder while holding the annual counter lock, in the document transaction.
  const invoiceNumberPlaceholder=`INVOICE-NUMBER-${randomUUID()}`
  const{content}=await contentRecord();data.number=invoiceNumberPlaceholder;data.status='Émise';data.total=total.toFixed(2);data.net=(total/(1+Number(data.taxRate)/100)).toFixed(2);data.tax=(total-Number(data.net)).toFixed(2);data.paid=(reservation.paid+extraPaid).toFixed(2);data.balance=Math.max(0,total-reservation.paid-extraPaid).toFixed(2);data.rentalTotal=reservation.total_amount.toFixed(2);data.extraTotal=fees.toFixed(2);data.reference=reservation.booking_reference;data.vehicleName=String(inspection?.data.actualVehicle||reservation.vehicleName);data.registration=String(inspection?.data.actualRegistration||reservation.registration);data.pickupAt=reservation.pickup_at;data.returnAt=reservation.return_at;data.agencyName=content.agency.name;data.agencyAddress=content.agency.address;data.agencyPhone=content.agency.phoneDisplay;data.agencyEmail=content.agency.email;const settings=await invoiceSettings();data.agencyICE=settings.data.ice;data.agencyIF=settings.data.ifNumber;data.agencyRC=settings.data.rc;data.agencyBank=settings.data.bank;data.agencyInvoiceTerms=settings.data.terms
 }


 const now=new Date().toISOString(),payload=JSON.stringify({data,...(signature?{signature}:{}),...(consent?{consent}:{})}),mutation=randomUUID(),immutable=kind==='invoice'||(kind==='inspection'&&data.status==='Validé')||previous?.assignmentLocked?1:0
 const statements:{sql:string;parameters:(string|number|null)[]}[]=[]
 if(kind==='partner'){
  const vehicleKey=partnerVehicleKey(String(data.registration)),active=data.status==='Annulé'?0:1,start=casablancaTimeToIso(String(data.startAt)),end=casablancaTimeToIso(String(data.endAt))
  statements.push({sql:'INSERT INTO agency_partner_locks (vehicle_key,revision) VALUES ($1,1) ON CONFLICT(vehicle_key) DO UPDATE SET revision=agency_partner_locks.revision+1',parameters:[vehicleKey]},{sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM agency_partner_slots WHERE vehicle_key=$2 AND id<>$3 AND active=1 AND starts_at<$4 AND ends_at>$5) OR $6=0))',parameters:[mutation,vehicleKey,id,end,start,active]},{sql:'INSERT INTO agency_partner_slots (id,vehicle_key,starts_at,ends_at,active) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET vehicle_key=excluded.vehicle_key,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active',parameters:[id,vehicleKey,start,end,active]})
 }

 const write=previous?{sql:'UPDATE agency_operations SET data=$1,slot=$2,revision=revision+1,updated_at=$3,immutable=$4,last_mutation=$5 WHERE id=$6 AND revision=$7 AND (immutable=0 OR kind=\'partner\') RETURNING id',parameters:[payload,slot,now,immutable,mutation,id,previous.revision]}:{sql:'INSERT INTO agency_operations (id,kind,slot,data,revision,created_at,updated_at,created_by,immutable) VALUES ($1,$2,$3,$4,1,$5,$6,$7,$8) RETURNING id',parameters:[id,kind,slot,payload,now,now,actor.id,immutable]}
 if(kind==='invoice')statements.push({sql:'INSERT INTO agency_invoice_counters (year,value) VALUES ($1,1) ON CONFLICT (year) DO UPDATE SET value=agency_invoice_counters.value+1',parameters:[String(data.date).slice(0,4)]})
 const writeIndex=statements.length;statements.push(write)
 if(kind==='invoice'){
  const padded=process.env.DATABASE_URL?"CASE WHEN length(CAST(value AS TEXT))>=6 THEN CAST(value AS TEXT) ELSE lpad(CAST(value AS TEXT),6,'0') END":"printf('%06d',value)"
  statements.push({sql:`UPDATE agency_operations SET data=replace(data,$1,(SELECT 'BTM-' || year || '-' || ${padded} FROM agency_invoice_counters WHERE year=$2)) WHERE id=$3 RETURNING id`,parameters:[String(data.number),String(data.date).slice(0,4),id]})
 }
 if(previous)statements.push({sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation+'-write',id,mutation]})
 if(consent)statements.push({sql:'INSERT INTO agency_inspection_consents(signature_hash,record_id,document_hash) VALUES($1,$2,$3) ON CONFLICT(signature_hash) DO UPDATE SET document_hash=CASE WHEN agency_inspection_consents.record_id=excluded.record_id AND agency_inspection_consents.document_hash=excluded.document_hash THEN excluded.document_hash ELSE NULL END',parameters:[consent.signatureHash,id,consent.documentHash]})
 statements.push({sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',parameters:[randomUUID(),id,actor.id,previous?'Modification':'Création',now]},{sql:'DELETE FROM agency_mutation_guards WHERE id=$1 OR id=$2',parameters:[mutation,mutation+'-write']})
 try{const results=await queryTransaction(statements);if(!results[writeIndex].length)throw new BackendError('Le dossier a changé. Rechargez-le.',409)}catch(e){if(String(e).includes('UNIQUE')||String(e).includes('duplicate')||String(e).includes('NOT NULL')||String(e).includes('not-null'))throw new BackendError('Conflit : dossier déjà enregistré, période partenaire occupée ou solde modifié. Rechargez la liste.',409);throw e}

 const record=await operationById(id)
 if(record.kind==='inspection')await syncDepartureInspectionEvidence(record,catalog)
 return record
}
export async function syncDepartureInspectionEvidence(record:Operation,catalog:OperationsCatalog){
 if(record.kind!=='inspection'||record.data.phase!=='Départ'||record.data.status!=='Validé')return
 const reservation=catalog.reservations.find(row=>row.id===record.data.reservationId)
 if(!reservation||reservation.status!=='confirmed')return
 const files=await query('SELECT * FROM agency_private_files WHERE record_id=$1 ORDER BY id',[record.id])
 // Legacy archives remain readable, but cannot produce a handover proof.
 if(!record.consent?.bookingBinding)return
 if(!record.signature||record.data.clientApproved!==true||!record.consent.consentedAt||record.consent.documentHash!==inspectionDocumentHash(record.data,files,record.consent.bookingBinding)||record.consent.signatureHash!==signatureDigest(record.signature))throw new BackendError('La signature du constat ne couvre pas son contenu actuel. Un nouveau consentement du client est requis.',409)
 await writeHandoverEvidence(reservation.id,'departure_inspection',record.id,record.consent.documentHash,record.consent.bookingBinding)
}
export async function reconsentDepartureInspection(actor:OperationsActor,body:Record<string,unknown>,catalog:OperationsCatalog){
 if(body.data!==undefined)throw new BackendError('Le contenu du constat est figé. Cette action accepte uniquement un nouveau consentement.',400)
 const record=await operationById(String(body.id));requireOperationAccess(actor,record.kind)
 const reservation=catalog.reservations.find(row=>row.id===record.data.reservationId)
 if(record.kind!=='inspection'||record.data.phase!=='Départ'||record.data.status!=='Validé'||reservation?.status!=='confirmed')throw new BackendError('Seul un constat de départ validé, avant la remise, peut recevoir un nouveau consentement. Les archives terminées restent figées.',409)
 if(record.revision!==body.revision)throw new BackendError('Le constat a changé. Rechargez-le.',409)
 if(record.data.actualVehicle!==reservation.vehicleName||record.data.actualRegistration!==reservation.registration||String(record.data.clientName).normalize('NFKC').toLocaleLowerCase()!==reservation.customerName.trim().normalize('NFKC').toLocaleLowerCase())throw new BackendError('Le véhicule ou le client a changé. Un nouveau constat est requis.',409)
 const bookingBinding=handoverBinding({...reservation,franchise_assurance_amount:reservation.franchise_assurance_amount??0})
 const files=await query('SELECT * FROM agency_private_files WHERE record_id=$1 ORDER BY id',[record.id]),documentHash=inspectionDocumentHash(record.data,files,bookingBinding)
 if(body.documentHash!==documentHash||body.clientApproved!==true||!files.some(file=>String(file.mime).startsWith('image/')))throw new BackendError('Vérifiez le contenu exact, les photos et le consentement du client.',400)
 let signature:string
 try{signature=(await validateSignature({name:record.data.clientName,role:'Client',reason:'Nouveau consentement du constat',image:body.signature,revision:0,enabled:true,authorized:true,contractEnabled:false,contractTerms:''})).image}catch(error){throw new BackendError(error instanceof Error?error.message:'Signature invalide.',400)}
 if(signature===record.signature)throw new BackendError('Une nouvelle signature du client est obligatoire.',409)
 const signatureHash=signatureDigest(signature),consent:InspectionConsent={version:1,documentHash,signatureHash,bookingBinding,consentedAt:new Date().toISOString()},mutation=randomUUID(),now=new Date().toISOString()
 try{await queryTransaction([
  {sql:'UPDATE agency_operations SET data=$1,revision=revision+1,updated_at=$2,last_mutation=$3 WHERE id=$4 AND revision=$5 AND kind=\'inspection\' AND immutable=1',parameters:[JSON.stringify({data:{...record.data,clientApproved:true},signature,consent}),now,mutation,record.id,record.revision]},
  {sql:'INSERT INTO agency_mutation_guards(id,accepted) VALUES($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,record.id,mutation]},
  {sql:'INSERT INTO agency_inspection_consents(signature_hash,record_id,document_hash) VALUES($1,$2,$3) ON CONFLICT(signature_hash) DO UPDATE SET document_hash=CASE WHEN agency_inspection_consents.record_id=excluded.record_id AND agency_inspection_consents.document_hash=excluded.document_hash THEN excluded.document_hash ELSE NULL END',parameters:[signatureHash,record.id,documentHash]},
  {sql:'INSERT INTO agency_operation_audit(id,record_id,actor,action,changed_at) VALUES($1,$2,$3,$4,$5)',parameters:[randomUUID(),record.id,actor.id,'Nouveau consentement sur contenu figé',now]},
  {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]},
 ])}catch(error){if(String(error).includes('NOT NULL')||String(error).includes('not-null'))throw new BackendError('Le constat a changé ou cette signature appartient à un autre document.',409);throw error}
 const next=await operationById(record.id);await syncDepartureInspectionEvidence(next,catalog);return next
}
async function audit(id:string,actor:string,action:string){await query('INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',[randomUUID(),id,actor,action,new Date().toISOString()])}

export async function removeOperation(actor:OperationsActor,id:string,revision:number){
 if(actor.role!=='owner')throw new BackendError('Suppression réservée au propriétaire.',403)
 const record=await operationById(id);if(record.kind==='invoice'||record.kind==='extraPayment'||(record.kind==='inspection'&&record.data.status==='Validé'))throw new BackendError('Document validé : suppression interdite.',409)
 const mutation=randomUUID()
 try{await queryTransaction([
 {sql:'UPDATE agency_operations SET last_mutation=$1 WHERE id=$2 AND revision=$3 AND immutable=0',parameters:[mutation,id,revision]},
 {sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,id,mutation]},
 {sql:'DELETE FROM agency_private_files WHERE record_id=$1',parameters:[id]},
 {sql:'DELETE FROM agency_partner_slots WHERE id=$1',parameters:[id]},
 {sql:'DELETE FROM agency_operations WHERE id=$1',parameters:[id]},
 {sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',parameters:[randomUUID(),id,actor.id,'Suppression',new Date().toISOString()]},
 {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}
 ])}catch(e){if(String(e).includes('NOT NULL')||String(e).includes('not-null'))throw new BackendError('Ce dossier a changé ou a été validé. Rechargez-le.',409);throw e}
}

export async function uploadOperationFile(actor:OperationsActor,record:Operation,file:File){
 requireOperationAccess(actor,record.kind);if(record.kind==='invoice'||record.kind==='extraPayment'||(record.kind==='inspection'&&record.data.status==='Validé'))throw new BackendError('Ce document validé est figé.',409)
 if(file.size<=0||file.size>5*1024*1024)throw new BackendError('Chaque pièce doit peser entre 1 octet et 5 Mo.',400)
 const bytes=Buffer.from(await file.arrayBuffer());let mime='';if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))mime='image/png';else if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)mime='image/jpeg';else if(bytes.subarray(0,5).toString()==='%PDF-')mime='application/pdf';if(!mime||(record.kind==='inspection'&&mime==='application/pdf'))throw new BackendError('Utilisez un JPEG ou PNG, ou un PDF pour les pièces administratives.',400)
 const files=await operationFiles(record.id);if(files.length>=20||files.reduce((n,x)=>n+x.size,0)+file.size>50*1024*1024)throw new BackendError('Limite du dossier : 20 pièces ou 50 Mo.',400)
 const id=randomUUID(),mutation=randomUUID(),now=new Date().toISOString(),name=file.name.replace(/[\r\n"\\/]/g,'_').slice(0,150)||'document'
 const changed=record.kind==='inspection'?JSON.stringify({data:{...record.data,clientApproved:false}}):JSON.stringify({data:record.data,...(record.signature?{signature:record.signature}:{})})
 try{await queryTransaction([
 {sql:'UPDATE agency_operations SET data=$1,revision=revision+1,updated_at=$2,last_mutation=$3 WHERE id=$4 AND revision=$5 AND immutable=0',parameters:[changed,now,mutation,record.id,record.revision]},
 {sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,record.id,mutation]},
 {sql:'INSERT INTO agency_private_files (id,record_id,name,mime,size,content,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',parameters:[id,record.id,name,mime,bytes.length,bytes.toString('base64'),now]},
 {sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',parameters:[randomUUID(),record.id,actor.id,'Ajout pièce privée',now]},
 {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}
 ])}catch(e){if(String(e).includes('NOT NULL')||String(e).includes('not-null'))throw new BackendError('Ce dossier a changé ou a été validé. Rechargez-le.',409);throw e}
 return(await operationFiles(record.id)).find(x=>x.id===id)!
}

export async function privateFile(id:string){await schema();const rows=await query('SELECT * FROM agency_private_files WHERE id=$1',[id]);if(!rows.length)throw new BackendError('Pièce introuvable.',404);return rows[0]}

export async function removePrivateFile(actor:OperationsActor,id:string){
 const f=await privateFile(id),record=await operationById(String(f.record_id));requireOperationAccess(actor,record.kind)
 if(record.kind==='inspection'&&record.data.status==='Validé')throw new BackendError('État des lieux validé : pièces figées.',409)
 if(actor.role!=='owner')throw new BackendError('Suppression réservée au propriétaire.',403)
 const mutation=randomUUID(),now=new Date().toISOString(),payload=JSON.stringify({data:{...record.data,...(record.kind==='inspection'?{clientApproved:false}:{})},...(record.kind!=='inspection'&&record.signature?{signature:record.signature}:{})})
 try{await queryTransaction([
 {sql:'UPDATE agency_operations SET data=$1,revision=revision+1,updated_at=$2,last_mutation=$3 WHERE id=$4 AND revision=$5 AND immutable=0',parameters:[payload,now,mutation,record.id,record.revision]},
 {sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation,record.id,mutation]},
 {sql:'DELETE FROM agency_private_files WHERE id=$1',parameters:[id]},
 {sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',parameters:[randomUUID(),record.id,actor.id,'Suppression pièce privée',now]},
 {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]}
 ])}catch(e){if(String(e).includes('NOT NULL')||String(e).includes('not-null'))throw new BackendError('Le dossier a changé. Rechargez-le.',409);throw e}
}

export async function signedReservationIds(){await query('CREATE TABLE IF NOT EXISTS rental_contracts (id TEXT PRIMARY KEY,reservation_id TEXT NOT NULL,data TEXT NOT NULL,signed_at TEXT)');return(await query('SELECT reservation_id FROM rental_contracts WHERE signed_at IS NOT NULL')).map(x=>String(x.reservation_id))}

const blankInvoiceSettings={ice:'',ifNumber:'',rc:'',bank:'',terms:'',defaultTaxRate:''}
export async function invoiceSettings(){await schema();const rows=await query('SELECT data,revision FROM agency_invoice_settings WHERE id=1');return{data:rows.length?{...blankInvoiceSettings,...JSON.parse(String(rows[0].data)) as Record<string,string>}:blankInvoiceSettings,revision:rows.length?Number(rows[0].revision):0}}
export async function saveInvoiceSettings(actor:OperationsActor,input:unknown,revision:number){if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403);await schema();if(!input||typeof input!=='object'||Array.isArray(input)||!Number.isInteger(revision)||revision<0)throw new BackendError('Réglages invalides.',400);const raw=input as Record<string,unknown>,data:Record<string,string>={};for(const key of ['ice','ifNumber','rc','bank','terms','defaultTaxRate']){if(typeof raw[key]!=='string'||String(raw[key]).length>2000)throw new BackendError('Champ de facturation invalide.',400);data[key]=String(raw[key]).trim()}if(data.defaultTaxRate&&(!/^\d+(\.\d{1,2})?$/.test(data.defaultTaxRate)||Number(data.defaultTaxRate)>100))throw new BackendError('Le taux de taxe par défaut doit être compris entre 0 et 100 %.',400);const rows=revision===0?await query('INSERT INTO agency_invoice_settings (id,data,revision) VALUES (1,$1,1) ON CONFLICT(id) DO NOTHING RETURNING revision',[JSON.stringify(data)]):await query('UPDATE agency_invoice_settings SET data=$1,revision=revision+1 WHERE id=1 AND revision=$2 RETURNING revision',[JSON.stringify(data),revision]);if(!rows.length)throw new BackendError('Ces réglages ont changé. Rechargez-les.',409);return{data,revision:Number(rows[0].revision)}}
