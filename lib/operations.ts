export type OperationKind = 'inspection'|'maintenance'|'expense'|'partner'|'incident'|'document'|'invoice'|'extraPayment'
export type Field = {key:string;label:string;type?:'text'|'textarea'|'number'|'date'|'datetime-local'|'vehicle'|'reservation'|'customer'|'select'|'checkbox';required?:boolean;options?:string[]}
export type InspectionPaperSignature = {fileId:string;attachmentHash:string;registeredBy:string;registeredAt:string;sourceRevision:number}
export type Operation = {id:string;kind:OperationKind;revision:number;data:Record<string,string|boolean>;createdAt:string;updatedAt:string;createdBy:string;assignmentLocked?:boolean;signature?:string;paperSignature?:InspectionPaperSignature;files?:PrivateFile[]}
export type WorkflowAction = {id:string;sourceId:string;kind:'return_fees';reservationId:string;status:'pending'|'approved'|'rejected'|'completed';amountDh:number;settledDh?:number;remainingDh?:number;createdAt:string;createdBy:string;decidedAt?:string;decidedBy?:string;decisionNote?:string;completedAt?:string;completedBy?:string}
export type GuaranteeFeeOption={id:string;amountDh:number;reason:string}
export type PrivateFile = {id:string;recordId:string;name:string;mime:string;size:number;createdAt:string}
const f=(key:string,label:string,type:Field['type']='text',required=false,options?:string[]):Field=>({key,label,type,required,options})
export const operationModules:Record<OperationKind,{title:string;description:string;ownerOnly?:boolean;fields:Field[]}> = {
 inspection:{title:'Départs et retours',description:'État des lieux, photos, kilomètres, carburant et validation du client.',fields:[
 f('reservationId','Réservation','reservation',true),f('phase','État des lieux','select',true,['Départ','Retour']),f('date','Date et heure du constat','datetime-local',true),f('mileage','Kilométrage relevé','number',true),f('fuel','Carburant','select',true,['0','1/4','1/2','3/4','4/4']),f('damages','État / dommages constatés','textarea',true),f('accessories','Clés, documents et accessoires remis','textarea'),f('fuelFee','Frais de carburant (DH)','number'),f('damageFee','Frais de dommages (DH)','number'),f('cleaningFee','Frais de nettoyage (DH)','number'),f('delayFee','Frais de retard (DH)','number'),f('extraKmFee','Frais de kilomètres supplémentaires (DH)','number'),f('clientName','Nom du client validant le constat','text',true),f('clientApproved','Le client confirme les observations et les frais du constat','checkbox'),f('status','Statut','select',true,['Brouillon','Validé'])]},
 maintenance:{title:'Entretien et échéances',description:'Historique des travaux et rappels par date ou kilométrage. Les immobilisations alimentent la disponibilité.',fields:[
 f('vehicleId','Véhicule','vehicle',true),f('category','Type','select',true,['Vidange','Pneus','Réparation','Assurance','Visite technique','Vignette','Autre']),f('title','Travaux / échéance','text',true),f('date','Date prévue / réalisée','date',true),f('mileage','Kilométrage actuel','number'),f('dueDate','Prochaine échéance','date'),f('dueKm','Prochaine échéance (km)','number'),f('supplier','Garage / prestataire'),f('amount','Coût engagé (DH)','number'),f('paid','Coût payé','checkbox'),f('blockingStart','Immobilisation du véhicule du','datetime-local'),f('blockingEnd','Immobilisation du véhicule au','datetime-local'),f('notes','Observations','textarea'),f('status','Statut','select',true,['Prévu','En cours','Terminé','Annulé'])]},
 expense:{title:'Dépenses',description:'Dépenses par véhicule et frais généraux. Les coûts d’entretien et partenaires sont déjà repris dans la rentabilité : ne les ressaisissez pas ici.',ownerOnly:true,fields:[
 f('vehicleId','Véhicule (vide pour les frais généraux)','vehicle'),f('reservationId','Réservation liée','reservation'),f('category','Catégorie','select',true,['Carburant','Lavage','Transport','Loyer','Salaire','Achat / financement','Autre']),f('title','Libellé','text',true),f('supplier','Fournisseur'),f('date','Date','date',true),f('amount','Montant (DH)','number',true),f('method','Mode de règlement','select',false,['Espèces','Virement','Carte','Autre']),f('paid','Dépense payée','checkbox'),f('notes','Notes','textarea')]},
 partner:{title:'Agences partenaires',description:'Véhicules extérieurs, périodes de mise à disposition, coût partenaire et marge. Le contrat client reste celui de BTM DRIVE.',ownerOnly:true,fields:[
 f('partnerAgency','Agence partenaire','text',true),f('partnerContact','Contact / téléphone','text',true),f('reservationId','Réservation BTM DRIVE liée','reservation'),f('vehicleName','Marque et modèle','text',true),f('registration','Immatriculation','text',true),f('partnerAuthorization','Référence de l’autorisation','text',true),f('insuranceReference','Référence d’assurance','text',true),f('insuranceExpiry','Expiration assurance','date',true),f('insuranceExcess','Franchise assurance (DH)','number',true),f('startAt','Disponible du','datetime-local',true),f('endAt','Disponible au','datetime-local',true),f('amount','Coût total dû au partenaire (DH)','number',true),f('paidAmount','Montant payé au partenaire (DH)','number'),f('notes','Conditions / observations','textarea'),f('status','Statut','select',true,['Prévu','Confirmé','Restitué','Annulé'])]},
 incident:{title:'Accidents et amendes',description:'Dossiers liés au véhicule et à la location, pièces privées et suivi du traitement.',fields:[
 f('reservationId','Réservation','reservation'),f('vehicleId','Véhicule','vehicle'),f('category','Type de dossier','select',true,['Accident','Sinistre','Amende','Vol','Autre']),f('title','Référence / objet','text',true),f('date','Date du fait','date',true),f('location','Lieu'),f('driverName','Conducteur concerné'),f('insurer','Assureur / interlocuteur'),f('claimReference','N° de dossier assurance / procès-verbal'),f('deadline','Échéance de traitement','date'),f('amount','Montant réclamé / estimé (DH)','number'),f('responsibility','Prise en charge','select',false,['À déterminer','Client','Agence','Assureur','Tiers']),f('notes','Description et suivi','textarea',true),f('status','Statut','select',true,['Ouvert','En cours','Réglé','Clos'])]},
 document:{title:'Documents clients',description:'CIN, passeport et permis dans un espace privé accessible au propriétaire.',ownerOnly:true,fields:[
 f('customerId','Client','customer',true),f('category','Document','select',true,['CIN','Passeport','Permis','Autre']),f('title','Numéro / référence','text',true),f('issuedDate','Date de délivrance','date'),f('expiryDate','Date d’expiration','date'),f('retentionDate','Date de révision / suppression prévue','date',true),f('verified','Original vérifié par l’agence','checkbox'),f('notes','Notes privées','textarea')]},
 invoice:{title:'Factures',description:'Factures numérotées, figées à l’émission, imprimables et exportables. Montants calculés depuis la réservation.',ownerOnly:true,fields:[
 f('reservationId','Réservation à facturer','reservation',true),f('date','Date de facture','date',true),f('billingName','Nom / raison sociale à facturer','text',true),f('billingAddress','Adresse de facturation','textarea',true),f('billingTaxId','ICE / identifiant du client (si applicable)'),f('taxRate','Taux de taxe inclus dans le total (%) — à confirmer avec votre comptable','number',true),f('notes','Mention / modalités de règlement','textarea')]},
 extraPayment:{title:'Historique des frais de retour',description:'Règlements créés depuis leur état des lieux source après décision du propriétaire. Aucune ressaisie manuelle.',ownerOnly:true,fields:[
 f('reservationId','Réservation','reservation',true),f('direction','Opération','select',true,['Encaissement','Remboursement']),f('date','Date','date',true),f('amount','Montant (DH)','number',true),f('method','Mode','select',true,['Espèces','Virement','Carte','Retenue sur franchise assurance']),f('title','Référence / motif','text',true),f('reference','Référence du règlement / de la retenue')]}
}
export function isOperationKind(v:string):v is OperationKind{return Object.hasOwn(operationModules,v)}
export const feeKeys=['fuelFee','damageFee','cleaningFee','delayFee','extraKmFee'] as const
export const operationFees=(d:Operation['data'])=>feeKeys.reduce((sum,k)=>sum+Number(d[k]||0),0)
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export function parseOperation(kind:OperationKind,raw:unknown){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Dossier invalide.')
 const input=raw as Record<string,unknown>,data:Operation['data']={}
 for(const field of operationModules[kind].fields){const v=input[field.key]
  if(field.type==='checkbox'){if(v!==undefined&&typeof v!=='boolean')throw new Error(`${field.label} : valeur invalide.`);data[field.key]=v===true;continue}
  if(v!==undefined&&typeof v!=='string')throw new Error(`${field.label} : valeur invalide.`)
  const value=(v as string|undefined)?.trim()??'';if(value.length>(field.type==='textarea'?4000:500))throw new Error(`${field.label} : texte trop long.`)
  if(field.required&&!value)throw new Error(`${field.label} est obligatoire.`)
  if(value){
   if(field.type==='number'&&(!/^\d+(\.\d{1,2})?$/.test(value)||!Number.isFinite(Number(value))||Number(value)>1e9))throw new Error(`${field.label} : nombre positif attendu.`)
   if(field.type==='select'&&!field.options?.includes(value))throw new Error(`${field.label} : choix invalide.`)
   if(['vehicle','customer','reservation'].includes(field.type??'')&&!uuid.test(value))throw new Error(`${field.label} : référence invalide.`)
   if(field.type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value))throw new Error(`${field.label} : date invalide.`)
   if(field.type==='datetime-local'&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))))throw new Error(`${field.label} : date invalide.`)
  }
  data[field.key]=value
 }
 for(const key of ['mileage','dueKm'])if(data[key]&&!Number.isInteger(Number(data[key])))throw new Error('Le kilométrage doit être un nombre entier.')
 if(kind==='partner'&&String(data.endAt)<=String(data.startAt))throw new Error('La fin de disponibilité doit être après le début.')
 if(kind==='partner'&&Number(data.paidAmount||0)>Number(data.amount))throw new Error('Le règlement partenaire dépasse le coût prévu.')
 if(kind==='maintenance'&&(Boolean(data.blockingStart)!==Boolean(data.blockingEnd)||(data.blockingStart&&String(data.blockingEnd)<=String(data.blockingStart))))throw new Error('Période d’immobilisation invalide.')
 if(kind==='incident'&&!data.vehicleId&&!data.reservationId)throw new Error('Reliez le dossier à un véhicule ou une réservation.')
 if(kind==='inspection'&&data.phase==='Départ'&&operationFees(data)>0)throw new Error('Les frais complémentaires se renseignent au retour.')
 if(kind==='invoice'&&Number(data.taxRate)>100)throw new Error('Le taux de taxe doit être compris entre 0 et 100 %.')
 if(kind==='extraPayment'&&Number(data.amount)<=0)throw new Error('Le montant doit être supérieur à zéro.')
 return data
}
export type OperationsCatalog = {
 vehicles:{id:string;brand:string;model:string;registration_number:string}[]
 customers:{id:string;full_name:string;phone:string}[]
 reservations:{id:string;booking_reference:string;customer_id:string;vehicle_id:string;partner_operation_id?:string|null;updated_at?:string;status:string;pickup_at:string;return_at:string;total_amount:number;daily_rate_locked:number;customerName:string;vehicleName:string;registration:string;paid:number;simulated:number;payments?:{amount:number;direction:string;status:string;provider:string|null;received_at:string}[]}[]
}
export type AgencyAlert={id:string;severity:'urgent'|'warning'|'info';title:string;detail:string;href:string;action?:string}
export function agencyAlerts(c:OperationsCatalog,records:Operation[],signedReservations:string[],now=new Date(),workflows:WorkflowAction[]=[],owner=false,settlements?:ReadonlyArray<{reservationId:string;amountDh:number}>):AgencyAlert[]{
 const alerts:AgencyAlert[]=[],fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca',year:'numeric',month:'2-digit',day:'2-digit'}),day=fmt.format(now)
 const feeSettlements=settlements??records.filter(x=>x.kind==='extraPayment').map(x=>({reservationId:String(x.data.reservationId),amountDh:Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1)}))
 const add=(id:string,severity:AgencyAlert['severity'],title:string,detail:string,href:string,action?:string)=>alerts.push({id,severity,title,detail,href,action})
 for(const r of c.reservations){
  const reservationHref=`/gestion/reservations?reservation=${encodeURIComponent(r.id)}#reservation-detail`
  if(r.status==='cancelled')continue
  if(['pending','requested'].includes(r.status)){
   add(`${r.id}-request`,'warning','Demande à confirmer',`${r.booking_reference} · ${r.customerName} · ${r.vehicleName}`,reservationHref,'Examiner')
   continue
  }
  const inspection=(phase:string)=>records.find(x=>x.kind==='inspection'&&x.data.reservationId===r.id&&x.data.phase===phase&&x.data.status==='Validé')
  const inspectionHref=(phase:string)=>{const record=records.find(x=>x.kind==='inspection'&&x.data.reservationId===r.id&&x.data.phase===phase);return record?`/gestion/operations/inspection?dossier=${encodeURIComponent(record.id)}`:'/gestion/operations/inspection'}
  if(fmt.format(new Date(r.pickup_at))===day&&!inspection('Départ'))add(`${r.id}-departure`,'info','Départ aujourd’hui',`${r.booking_reference} · ${r.customerName} · ${r.vehicleName}`,inspectionHref('Départ'),'Préparer')
  if(fmt.format(new Date(r.return_at))===day&&!inspection('Retour'))add(`${r.id}-return`,'info','Retour aujourd’hui',`${r.booking_reference} · ${r.vehicleName}`,inspectionHref('Retour'),'Contrôler')
  if(['active','in_progress'].includes(r.status)&&Date.parse(r.return_at)<now.getTime()&&!inspection('Retour'))add(`${r.id}-late`,'urgent','Retour en retard',`${r.booking_reference} · ${r.customerName}`,inspectionHref('Retour'),'Traiter')
  const fees=workflows.filter(x=>x.reservationId===r.id&&['approved','completed'].includes(x.status)).reduce((n,x)=>n+x.amountDh,0)
  const extras=feeSettlements.filter(x=>x.reservationId===r.id).reduce((n,x)=>n+x.amountDh,0)
  const rentalDue=Math.max(0,r.total_amount-r.paid),extraDue=Math.max(0,fees-extras)
  if(rentalDue>.01)add(`${r.id}-balance`,'warning','Solde à encaisser',`${r.booking_reference} · ${rentalDue.toFixed(2)} DH`,`/gestion/paiements?reservation=${encodeURIComponent(r.id)}`,'Encaisser')
  if(extraDue>.01){const source=workflows.find(x=>x.reservationId===r.id&&x.status==='approved');add(`${r.id}-extra-balance`,'warning','Frais de retour à encaisser',`${r.booking_reference} · ${extraDue.toFixed(2)} DH`,source?`/gestion/operations/inspection?dossier=${encodeURIComponent(source.sourceId)}`:'/gestion/operations/inspection','Encaisser')}
  if(['confirmed','active','in_progress'].includes(r.status)&&!signedReservations.includes(r.id))add(`${r.id}-contract`,'warning','Contrat non signé',r.booking_reference,reservationHref,'Préparer')
  const unresolvedFees=workflows.some(x=>x.reservationId===r.id&&['pending','approved'].includes(x.status)),hasInvoice=records.some(x=>x.kind==='invoice'&&x.data.reservationId===r.id)
  if(owner&&r.status==='completed'&&rentalDue<=.01&&extraDue<=.01&&!unresolvedFees&&!hasInvoice)add(`${r.id}-invoice`,'info','Facture prête à émettre',`${r.booking_reference} · ${r.customerName} · ${(r.total_amount+fees).toFixed(2)} DH`,`/gestion/operations/invoice?reservation=${encodeURIComponent(r.id)}`,'Vérifier et émettre')
 }
 for(const action of workflows)if(action.status==='pending'&&owner){const r=c.reservations.find(x=>x.id===action.reservationId);add(`${action.id}-approval`,'urgent','Frais de retour à approuver',`${r?.booking_reference??'Réservation'} · ${action.amountDh.toFixed(2)} DH`,`/gestion/operations/inspection?dossier=${encodeURIComponent(action.sourceId)}`,'Décider')}
 for(const record of records){const d=record.data
  if(record.kind==='maintenance'&&d.status!=='Annulé'){
   const vehicle=c.vehicles.find(v=>v.id===d.vehicleId),label=vehicle?`${vehicle.brand} ${vehicle.model} · ${vehicle.registration_number}`:'Véhicule'
   const inspections=records.filter(x=>x.kind==='inspection'&&c.reservations.find(r=>r.id===x.data.reservationId)?.vehicle_id===d.vehicleId)
   const km=Math.max(Number(d.mileage||0),...inspections.map(x=>Number(x.data.mileage||0)))
   const dueDate=String(d.dueDate||(d.status!=='Terminé'?d.date:'')),soon=fmt.format(new Date(now.getTime()+7*86400000))
   if(dueDate&&dueDate<=soon)add(record.id+'-date',dueDate<day?'urgent':'warning',dueDate<day?'Échéance dépassée':'Échéance proche',`${label} · ${d.title} · ${dueDate}`,'/gestion/operations/maintenance')
   if(d.dueKm&&km>=Number(d.dueKm)-500)add(record.id+'-km',km>=Number(d.dueKm)?'urgent':'warning','Entretien au kilométrage',`${label} · ${km} / ${d.dueKm} km`,'/gestion/operations/maintenance')
  }
  if(record.kind==='document')for(const [key,label] of [['expiryDate','Document client expiré'],['retentionDate','Document client à revoir']] as const){if(d[key]&&String(d[key])<=day)add(record.id+key,'warning',label,`${d.category} · ${d.title}`,'/gestion/operations/document')}
  if(record.kind==='incident'&&!['Clos','Réglé'].includes(String(d.status))&&d.deadline&&String(d.deadline)<=day)add(record.id,'urgent','Dossier à traiter',String(d.title),'/gestion/operations/incident')
  if(record.kind==='partner'&&d.status!=='Annulé'&&String(d.insuranceExpiry)<day)add(record.id,'urgent','Assurance partenaire expirée',`${d.partnerAgency} · ${d.registration}`,'/gestion/operations/partner')
 }
 return alerts.sort((a,b)=>['urgent','warning','info'].indexOf(a.severity)-['urgent','warning','info'].indexOf(b.severity))
}
export function financeReport(c:OperationsCatalog,records:Operation[],from='',to=''){
 const within=(v:string)=>Boolean(v)&&(!from||v.slice(0,10)>=from)&&(!to||v.slice(0,10)<=to)
 const rows=c.vehicles.map(v=>({id:v.id,name:`${v.brand} ${v.model}`,registration:v.registration_number,revenue:0,cost:0,cashCost:0,days:0}))
 rows.push({id:'partners',name:'Véhicules partenaires',registration:'',revenue:0,cost:0,cashCost:0,days:0},{id:'general',name:'Frais généraux',registration:'',revenue:0,cost:0,cashCost:0,days:0})
 for(const r of c.reservations){const partner=Boolean(r.partner_operation_id);const row=rows.find(x=>x.id===(partner?'partners':r.vehicle_id));if(!row)continue;row.revenue+=(r.payments?r.payments.filter(p=>p.status==='completed'&&p.provider!=='demo'&&within(p.received_at)).reduce((n,p)=>n+p.amount*(p.direction==='refund'?-1:1),0):within(r.pickup_at)?r.paid:0);if(!['cancelled','pending'].includes(r.status)&&within(r.pickup_at))row.days+=Math.max(1,Math.ceil((Date.parse(r.return_at)-Date.parse(r.pickup_at))/86400000))}
 for(const op of records){const d=op.data;if(['expense','maintenance'].includes(op.kind)&&d.status!=='Annulé'&&within(String(d.date))){const row=rows.find(x=>x.id===(d.vehicleId||'general'));if(row){row.cost+=Number(d.amount||0);if(d.paid)row.cashCost+=Number(d.amount||0)}}
  if(op.kind==='partner'&&d.status!=='Annulé'&&within(String(d.startAt))){const row=rows.find(x=>x.id==='partners')!;row.cost+=Number(d.amount||0);row.cashCost+=Number(d.paidAmount||0)}
  if(op.kind==='extraPayment'&&within(String(d.date))){const r=c.reservations.find(r=>r.id===d.reservationId),partner=Boolean(r?.partner_operation_id),row=rows.find(x=>x.id===(partner?'partners':r?.vehicle_id));if(row)row.revenue+=Number(d.amount)*(d.direction==='Remboursement'?-1:1)}
 }
 return rows.map(row=>({...row,margin:Math.round((row.revenue-row.cost)*100)/100}))
}
export function csvCell(v:unknown){const text=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(text.trimStart())?"'"+text:text).replaceAll('"','""')+'"'}
