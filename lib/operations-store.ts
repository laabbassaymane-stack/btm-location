import 'server-only'
import {randomUUID} from 'node:crypto'
import {query,queryTransaction,contentRecord} from './cms-store'
import {createClient} from './supabase/server'
import {createAdminClient} from './supabase/admin'
import {partnerPublicVehicle,partnerProtectedFields,partnerVehicleKey} from './partner-vehicle'
import {BackendError} from './admin-backend'
import {validateSignature} from './agency-signature'
import {casablancaTimeToIso} from './casablanca-time'
import {parseOperation,operationModules,operationFees,type Operation,type OperationKind,type OperationsCatalog,type PrivateFile} from './operations'
export async function operationsActor(){const db=await createClient();const{data,error}=await db.auth.getClaims();const id=data?.claims?.sub;if(error||!id)throw new BackendError('Connexion requise.',401);const p=await db.from('profiles').select('role,is_active,full_name').eq('id',id).single();if(p.error||!p.data?.is_active||!['owner','receptionist'].includes(p.data.role))throw new BackendError('Accès non autorisé.',403);return{id,role:p.data.role,name:p.data.full_name}}
export type OperationsActor=Awaited<ReturnType<typeof operationsActor>>
export function requireOperationAccess(actor:OperationsActor,kind:OperationKind){if(operationModules[kind].ownerOnly&&actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403)}
let schemaReady:Promise<void>|undefined
async function schema(){if(schemaReady)return schemaReady;schemaReady=initializeSchema().catch(e=>{schemaReady=undefined;throw e});return schemaReady}
async function initializeSchema(){await query('CREATE TABLE IF NOT EXISTS agency_operations (id TEXT PRIMARY KEY, kind TEXT NOT NULL, slot TEXT UNIQUE, data TEXT NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT NOT NULL,immutable INTEGER NOT NULL DEFAULT 0,last_mutation TEXT)');await query('CREATE TABLE IF NOT EXISTS agency_private_files (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL)');await query('CREATE INDEX IF NOT EXISTS agency_private_files_record ON agency_private_files(record_id)');await query('CREATE TABLE IF NOT EXISTS agency_operation_audit (id TEXT PRIMARY KEY, record_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, changed_at TEXT NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_invoice_settings (id INTEGER PRIMARY KEY,data TEXT NOT NULL,revision INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_invoice_counters (year TEXT PRIMARY KEY, value INTEGER NOT NULL)');try{await query('SELECT immutable FROM agency_operations LIMIT 0')}catch{await query('ALTER TABLE agency_operations ADD COLUMN immutable INTEGER NOT NULL DEFAULT 0')}try{await query('SELECT last_mutation FROM agency_operations LIMIT 0')}catch{await query('ALTER TABLE agency_operations ADD COLUMN last_mutation TEXT')}await query('CREATE TABLE IF NOT EXISTS agency_mutation_guards (id TEXT PRIMARY KEY, accepted INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_extra_balances (reservation_id TEXT PRIMARY KEY, cap INTEGER NOT NULL, paid INTEGER NOT NULL DEFAULT 0, last_mutation TEXT)');await query('CREATE TABLE IF NOT EXISTS agency_partner_locks (vehicle_key TEXT PRIMARY KEY, revision INTEGER NOT NULL)');await query('CREATE TABLE IF NOT EXISTS agency_partner_slots (id TEXT PRIMARY KEY, vehicle_key TEXT NOT NULL, starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, active INTEGER NOT NULL)')}
const toRecord=(r:Record<string,unknown>):Operation=>({...JSON.parse(String(r.data)),id:String(r.id),kind:r.kind as OperationKind,revision:Number(r.revision),createdAt:String(r.created_at),updatedAt:String(r.updated_at),createdBy:String(r.created_by),...(r.kind==='partner'?{assignmentLocked:Number(r.immutable)===1}:{})})
export async function operationRecords(kind?:OperationKind){await schema();const rows=kind?await query('SELECT * FROM agency_operations WHERE kind=$1 ORDER BY updated_at DESC',[kind]):await query('SELECT * FROM agency_operations ORDER BY updated_at DESC');return rows.map(toRecord)}
export async function operationById(id:string){await schema();const rows=await query('SELECT * FROM agency_operations WHERE id=$1',[id]);if(!rows.length)throw new BackendError('Dossier introuvable.',404);return toRecord(rows[0])}
export async function operationFiles(recordId:string):Promise<PrivateFile[]>{await schema();return(await query('SELECT id,record_id,name,mime,size,created_at FROM agency_private_files WHERE record_id=$1 ORDER BY created_at',[recordId])).map(x=>({id:String(x.id),recordId:String(x.record_id),name:String(x.name),mime:String(x.mime),size:Number(x.size),createdAt:String(x.created_at)}))}
async function catalogRows<T>(make:(offset:number)=>PromiseLike<{data:T[]|null;error:unknown}>){
 const data:T[]=[]
 while(true){const result=await make(data.length);if(result.error)return {data,error:result.error};const batch=result.data??[];if(!batch.length)return {data,error:null};data.push(...batch)}
}
export async function operationsCatalog():Promise<OperationsCatalog>{
 const db=createAdminClient();const[v,c,r,g]=await Promise.all([catalogRows(offset=>db.from('vehicles').select('id,brand,model,registration_number').order('brand').order('id').range(offset,offset+199)),catalogRows(offset=>db.from('customers').select('id,full_name,phone').order('full_name').order('id').range(offset,offset+199)),catalogRows(offset=>db.from('reservations').select('id,booking_reference,customer_id,vehicle_id,partner_operation_id,actual_vehicle,updated_at,status,pickup_at,return_at,total_amount,daily_rate_locked,franchise_assurance_amount,customer:customers!reservations_customer_id_fkey(full_name),vehicle:vehicles!reservations_vehicle_id_fkey(brand,model,registration_number),payments(amount,status,direction,provider,received_at)').order('pickup_at',{ascending:false}).order('id').range(offset,offset+199)),catalogRows(offset=>db.from('guarantee_entries').select('reservation_id,kind,status,amount').order('id').range(offset,offset+199))])
 if(v.error||c.error||r.error||g.error)throw new BackendError('Impossible de charger les véhicules, clients et réservations.',503)
 return{vehicles:v.data,customers:c.data,reservations:r.data.map(x=>{const net=(demo:boolean)=>x.payments.filter(p=>p.status==='completed'&&(p.provider==='demo')===demo).reduce((n,p)=>n+p.amount*(p.direction==='refund'?-1:1),0);return{id:x.id,booking_reference:x.booking_reference,customer_id:x.customer_id,vehicle_id:x.vehicle_id,partner_operation_id:x.partner_operation_id,updated_at:x.updated_at,status:x.status,pickup_at:x.pickup_at,return_at:x.return_at,total_amount:x.total_amount,daily_rate_locked:x.daily_rate_locked,customerName:x.customer?.full_name??'',vehicleName:partnerPublicVehicle(x.actual_vehicle)?.vehicleName||`${x.vehicle?.brand??''} ${x.vehicle?.model??''}`.trim(),registration:partnerPublicVehicle(x.actual_vehicle)?.registration||x.vehicle?.registration_number||'',paid:net(false),simulated:net(true),guaranteeRequired:x.franchise_assurance_amount,guaranteeHeld:g.data.filter(e=>e.reservation_id===x.id&&e.status==='completed').reduce((n,e)=>n+e.amount*(e.kind==='collection'?1:-1),0),payments:x.payments}})}
}
const fail=(message:string):never=>{throw new BackendError(message,400)}
export async function saveOperation(actor:OperationsActor,kind:OperationKind,body:Record<string,unknown>,catalog:OperationsCatalog){
 requireOperationAccess(actor,kind);await schema();let data:Operation['data'];try{data=parseOperation(kind,body.data)}catch(e){return fail(e instanceof Error?e.message:'Données invalides.')}
 const id=typeof body.id==='string'?body.id:randomUUID();if(!/^[0-9a-f-]{36}$/i.test(id))return fail('Identifiant invalide.')
 const all=await operationRecords(),previous=all.find(x=>x.id===id),peers=all.filter(x=>x.id!==id)
 if(previous&&previous.kind!==kind)return fail('Type de dossier incompatible.')
 if(previous&&(kind==='invoice'||kind==='extraPayment'||(kind==='inspection'&&previous.data.status==='Validé')))throw new BackendError('Ce document validé est figé. Créez un nouveau dossier de correction.',409)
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
 let signature=body.signature===''?undefined:previous?.signature,slot:string|null=null
 if(kind==='inspection'){
  slot=`inspection:${data.reservationId}:${data.phase}`
  if(reservation?.status==='cancelled')return fail('La réservation est annulée.')
  if(peers.some(x=>x.kind==='inspection'&&x.data.reservationId===data.reservationId&&x.data.phase===data.phase))throw new BackendError('Un état des lieux existe déjà pour cette phase. Ouvrez-le.',409)
  if(body.signature){const signed=await validateSignature({name:data.clientName,role:'Client',reason:'État des lieux',image:body.signature,revision:0,enabled:true,authorized:true,contractEnabled:false,contractTerms:''});signature=signed.image}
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
  if(!reservation||['pending','cancelled'].includes(reservation.status))return fail('La réservation doit être confirmée avant facturation.')
  slot=`invoice:${reservation.id}`;if(peers.some(x=>x.kind==='invoice'&&x.data.reservationId===reservation.id))throw new BackendError('Une facture existe déjà pour cette réservation.',409)
  const inspection=peers.find(x=>x.kind==='inspection'&&x.data.reservationId===reservation.id&&x.data.phase==='Retour'&&x.data.status==='Validé')
  const fees=inspection?operationFees(inspection.data):0,total=reservation.total_amount+fees
  const extraPaid=peers.filter(x=>x.kind==='extraPayment'&&x.data.reservationId===reservation.id).reduce((n,x)=>n+Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1),0)
  const counters=await query('INSERT INTO agency_invoice_counters (year,value) VALUES ($1,1) ON CONFLICT (year) DO UPDATE SET value=agency_invoice_counters.value+1 RETURNING value',[String(data.date).slice(0,4)])
  const{content}=await contentRecord();data.number=`BTM-${String(data.date).slice(0,4)}-${String(counters[0].value).padStart(6,'0')}`;data.status='Émise';data.total=total.toFixed(2);data.net=(total/(1+Number(data.taxRate)/100)).toFixed(2);data.tax=(total-Number(data.net)).toFixed(2);data.paid=(reservation.paid+extraPaid).toFixed(2);data.balance=Math.max(0,total-reservation.paid-extraPaid).toFixed(2);data.rentalTotal=reservation.total_amount.toFixed(2);data.extraTotal=fees.toFixed(2);data.reference=reservation.booking_reference;data.vehicleName=String(inspection?.data.actualVehicle||reservation.vehicleName);data.registration=String(inspection?.data.actualRegistration||reservation.registration);data.pickupAt=reservation.pickup_at;data.returnAt=reservation.return_at;data.agencyName=content.agency.name;data.agencyAddress=content.agency.address;data.agencyPhone=content.agency.phoneDisplay;data.agencyEmail=content.agency.email;const settings=await invoiceSettings();data.agencyICE=settings.data.ice;data.agencyIF=settings.data.ifNumber;data.agencyRC=settings.data.rc;data.agencyBank=settings.data.bank;data.agencyInvoiceTerms=settings.data.terms
 }
 if(kind==='extraPayment'){
  const fee=peers.filter(x=>x.kind==='inspection'&&x.data.reservationId===data.reservationId&&x.data.phase==='Retour'&&x.data.status==='Validé').reduce((n,x)=>n+operationFees(x.data),0),paid=peers.filter(x=>x.kind==='extraPayment'&&x.data.reservationId===data.reservationId).reduce((n,x)=>n+Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1),0),next=paid+Number(data.amount)*(data.direction==='Remboursement'?-1:1)
  if(next<-.001||next>fee+.001)return fail('Le règlement dépasse les frais complémentaires dus, ou le remboursement dépasse les encaissements.')
 }

 const now=new Date().toISOString(),payload=JSON.stringify({data,...(signature?{signature}:{})}),mutation=randomUUID(),immutable=kind==='invoice'||kind==='extraPayment'||(kind==='inspection'&&data.status==='Validé')||previous?.assignmentLocked?1:0
 const statements:{sql:string;parameters:(string|number|null)[]}[]=[]
 if(kind==='partner'){
  const vehicleKey=partnerVehicleKey(String(data.registration)),active=data.status==='Annulé'?0:1,start=casablancaTimeToIso(String(data.startAt)),end=casablancaTimeToIso(String(data.endAt))
  statements.push({sql:'INSERT INTO agency_partner_locks (vehicle_key,revision) VALUES ($1,1) ON CONFLICT(vehicle_key) DO UPDATE SET revision=agency_partner_locks.revision+1',parameters:[vehicleKey]},{sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 WHERE NOT EXISTS(SELECT 1 FROM agency_partner_slots WHERE vehicle_key=$2 AND id<>$3 AND active=1 AND starts_at<$4 AND ends_at>$5) OR $6=0))',parameters:[mutation,vehicleKey,id,end,start,active]},{sql:'INSERT INTO agency_partner_slots (id,vehicle_key,starts_at,ends_at,active) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(id) DO UPDATE SET vehicle_key=excluded.vehicle_key,starts_at=excluded.starts_at,ends_at=excluded.ends_at,active=excluded.active',parameters:[id,vehicleKey,start,end,active]})
 }
 if(kind==='extraPayment'){
  const cap=Math.round(peers.filter(x=>x.kind==='inspection'&&x.data.reservationId===data.reservationId&&x.data.phase==='Retour'&&x.data.status==='Validé').reduce((n,x)=>n+operationFees(x.data),0)*100),amount=Math.round(Number(data.amount)*100)*(data.direction==='Remboursement'?-1:1)
  statements.push({sql:'INSERT INTO agency_extra_balances (reservation_id,cap,paid) VALUES ($1,$2,0) ON CONFLICT(reservation_id) DO UPDATE SET cap=excluded.cap',parameters:[String(data.reservationId),cap]},{sql:'UPDATE agency_extra_balances SET paid=paid+$1,last_mutation=$2 WHERE reservation_id=$3 AND paid+$4>=0 AND paid+$5<=cap',parameters:[amount,mutation,String(data.reservationId),amount,amount]},{sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_extra_balances WHERE reservation_id=$2 AND last_mutation=$3))',parameters:[mutation,String(data.reservationId),mutation]})
 }
 const write=previous?{sql:'UPDATE agency_operations SET data=$1,slot=$2,revision=revision+1,updated_at=$3,immutable=$4,last_mutation=$5 WHERE id=$6 AND revision=$7 AND (immutable=0 OR kind=\'partner\') RETURNING id',parameters:[payload,slot,now,immutable,mutation,id,previous.revision]}:{sql:'INSERT INTO agency_operations (id,kind,slot,data,revision,created_at,updated_at,created_by,immutable) VALUES ($1,$2,$3,$4,1,$5,$6,$7,$8) RETURNING id',parameters:[id,kind,slot,payload,now,now,actor.id,immutable]}
 const writeIndex=statements.length;statements.push(write)
 if(previous)statements.push({sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_operations WHERE id=$2 AND last_mutation=$3))',parameters:[mutation+'-write',id,mutation]})
 statements.push({sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) VALUES ($1,$2,$3,$4,$5)',parameters:[randomUUID(),id,actor.id,previous?'Modification':'Création',now]},{sql:'DELETE FROM agency_mutation_guards WHERE id=$1 OR id=$2',parameters:[mutation,mutation+'-write']})
 try{const results=await queryTransaction(statements);if(!results[writeIndex].length)throw new BackendError('Le dossier a changé. Rechargez-le.',409)}catch(e){if(String(e).includes('UNIQUE')||String(e).includes('duplicate')||String(e).includes('NOT NULL')||String(e).includes('not-null'))throw new BackendError('Conflit : dossier déjà enregistré, période partenaire occupée ou solde modifié. Rechargez la liste.',409);throw e}

 return operationById(id)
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

export async function invoiceSettings(){await schema();const rows=await query('SELECT data,revision FROM agency_invoice_settings WHERE id=1');return{data:rows.length?JSON.parse(String(rows[0].data)) as Record<string,string>:{ice:'',ifNumber:'',rc:'',bank:'',terms:''},revision:rows.length?Number(rows[0].revision):0}}
export async function saveInvoiceSettings(actor:OperationsActor,input:unknown,revision:number){if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403);await schema();if(!input||typeof input!=='object'||Array.isArray(input)||!Number.isInteger(revision)||revision<0)throw new BackendError('Réglages invalides.',400);const raw=input as Record<string,unknown>,data:Record<string,string>={};for(const key of ['ice','ifNumber','rc','bank','terms']){if(typeof raw[key]!=='string'||String(raw[key]).length>2000)throw new BackendError('Champ de facturation invalide.',400);data[key]=String(raw[key]).trim()}const rows=revision===0?await query('INSERT INTO agency_invoice_settings (id,data,revision) VALUES (1,$1,1) ON CONFLICT(id) DO NOTHING RETURNING revision',[JSON.stringify(data)]):await query('UPDATE agency_invoice_settings SET data=$1,revision=revision+1 WHERE id=1 AND revision=$2 RETURNING revision',[JSON.stringify(data),revision]);if(!rows.length)throw new BackendError('Ces réglages ont changé. Rechargez-les.',409);return{data,revision:Number(rows[0].revision)}}
