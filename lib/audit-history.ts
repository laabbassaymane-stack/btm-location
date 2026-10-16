import { dateTime, moneyDh } from './admin-types'
import { casablancaTimeToIso } from './casablanca-time'

export const auditCategories = {
  reservations:'Réservations et remises', payments:'Paiements de location', payment_adjustments:'Corrections et remboursements',
  guarantee_entries:'Mouvements franchise assurance', guarantee_deductions:'Demandes de retenue',
} as const
export type AuditCategory = keyof typeof auditCategories
export type AuditEvent = {
  id:number; atLabel:string; actor:string; category:string; action:string;
  reference:string; reason:string; changes:{label:string; before:string; after:string}[];
}
export type AuditHistory = {items:AuditEvent[]; nextCursor:number|null; actors:{id:string;name:string}[]}
export function parseAuditFilters(params:URLSearchParams) {
  const category=params.get('category')??'', actor=params.get('actor')??'', reference=(params.get('reference')??'').trim().toUpperCase()
  const cursor=params.get('cursor')??''
  if(category&&!Object.hasOwn(auditCategories,category))throw new Error('Catégorie invalide.')
  if(actor&&!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(actor))throw new Error('Membre invalide.')
  if(reference&&!/^BTM-[A-Z0-9]{1,40}$/.test(reference))throw new Error('Saisissez la référence complète du dossier (BTM-…).')
  if(cursor&&(!/^\d+$/.test(cursor)||!Number.isSafeInteger(Number(cursor))||Number(cursor)<=0))throw new Error('Page invalide.')
  const from=params.get('from')??'', to=params.get('to')??''
  const midnight=(day:string)=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw new Error('Date invalide.')
    return casablancaTimeToIso(`${day}T00:00`)
  }
  const fromIso=from?midnight(from):''
  let toIso=''
  if(to){midnight(to);const next=new Date(`${to}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+1);toIso=midnight(next.toISOString().slice(0,10))}
  if(from&&to&&from>to)throw new Error('La date de fin doit suivre la date de début.')
  return {category:category as AuditCategory|'',actor,reference,cursor:cursor?Number(cursor):null,fromIso,toIso}
}
const object=(data:unknown):Record<string,unknown>=>data&&typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:{}
const text=(value:unknown)=>typeof value==='string'?value.slice(0,2000):''
const statuses:Record<string,string>={pending:'En attente',confirmed:'Confirmée',in_progress:'En location',completed:'Terminé / encaissé',cancelled:'Annulé',failed:'Refusé',approved:'Approuvée',rejected:'Refusée',collection:'Réception',return:'Restitution',deduction:'Retenue',cash:'Espèces',bank_transfer:'Virement bancaire',transfer:'Virement bancaire',card:'Terminal bancaire',card_terminal:'Terminal bancaire',terminal:'Terminal bancaire',online:'En ligne',payment:'Paiement',refund:'Remboursement',agency:'Agence à Casablanca',airport:'Aéroport Mohammed V',delivery:'Livraison'}
const fields:Record<string,[string,'money'|'date'|'text']>={
  status:['Statut','text'], pickup_at:['Départ','date'], return_at:['Retour','date'],
  pickup_location:['Prise en charge','text'],return_location:['Restitution (lieu)','text'],
  total_amount:['Total location','money'],totalDh:['Total location vérifié','money'],paidDh:['Location payée et vérifiée','money'],
  franchise_assurance_amount:['Franchise assurance convenue','money'],franchiseAssuranceDh:['Franchise assurance requise','money'],heldDh:['Franchise assurance détenue','money'],
  amount:['Montant','money'],method:['Mode','text'],direction:['Sens du paiement','text'],kind:['Opération','text'],
  external_reference:['Référence du paiement','text'],reference:['Référence','text'],
  internal_notes:['Note interne','text'],notes:['Note','text'],evidence:['Preuves / constat','text'],
  executed_at:['Restitution enregistrée le','date'],execution_reason:['Preuve / motif de restitution','text'],refund_method:['Mode de restitution','text'],
  delivery_address:['Adresse de livraison','text'],flight_number:['Numéro de vol','text'],
}
export function projectAuditEvent(row:{id:number;table_name:string;action:string;changed_at:string;old_data:unknown;new_data:unknown},actor:string,reference:string):AuditEvent {
  const before=object(row.old_data),after=object(row.new_data)
  const actions:Record<string,string>={INSERT:'Enregistrement créé',UPDATE:'Enregistrement mis à jour',DELETE:'Enregistrement supprimé',STAFF_CREATE:'Réservation créée par le personnel',STAFF_AMEND:'Réservation modifiée',HANDOVER:'Véhicule remis au client',BANK_VERIFIED:'Réception bancaire confirmée',BANK_REJECTED:'Virement refusé',GUARANTEE_VERIFY:'Virement de franchise assurance confirmé',GUARANTEE_REFUSE:'Virement de franchise assurance refusé'}
  let action=actions[row.action]??'Action enregistrée'
  const accountingCorrection=row.table_name==='payments'&&after.direction==='refund'&&object(after.metadata).adjustmentKind==='correction'
  if(row.table_name==='payments'&&row.action==='INSERT')action=accountingCorrection?'Correction comptable enregistrée — sans sortie d’argent':after.direction==='refund'?'Remboursement de location enregistré':after.status==='pending'?'Paiement de location annoncé':'Paiement de location encaissé'
  if(row.table_name==='guarantee_entries'&&row.action==='INSERT')action=after.kind==='return'?'Franchise assurance restituée':after.kind==='deduction'?'Retenue approuvée enregistrée':'Franchise assurance reçue / annoncée'
  if(row.table_name==='guarantee_deductions')action=after.status==='approved'?'Retenue approuvée par le propriétaire':after.status==='rejected'?'Retenue refusée par le propriétaire':'Retenue demandée'
  const refund=after.kind==='refund',executedRefund=row.table_name==='payment_adjustments'&&refund&&after.status==='approved'
  if(row.table_name==='payment_adjustments'){
    if(after.status==='authorized')action='Remboursement autorisé — à exécuter'
    else if(after.status==='approved')action=refund?(after.workflow_version===2?'Remboursement enregistré':'Remboursement enregistré — ancien circuit'):'Correction comptable approuvée'
    else if(after.status==='rejected')action=refund?(before.status==='authorized'?'Autorisation de remboursement annulée':'Remboursement refusé'):'Correction comptable refusée'
    else action=refund?'Remboursement demandé':'Correction comptable demandée'
  }
  const render=(value:unknown,kind:string)=>value===null||value===undefined?'—':kind==='money'&&typeof value==='number'?moneyDh(value):kind==='date'&&typeof value==='string'?dateTime(value):typeof value==='string'?statuses[value]??text(value):'—'
  const changes=Object.entries(fields).flatMap(([key,[label,kind]])=>{
    if(!(key in before)&&!(key in after))return []
    if(['UPDATE','STAFF_AMEND'].includes(row.action)&&before[key]===after[key])return []
    const contextual=(value:unknown)=>{
      if(accountingCorrection&&key==='direction'&&value==='refund')return 'Correction comptable — sans sortie d’argent'
      if(row.table_name==='payments'&&key==='status'&&value==='completed')return accountingCorrection?'Correction enregistrée':after.direction==='refund'?'Restitution enregistrée':'Encaissé'
      if(key==='status'&&row.table_name==='guarantee_entries'&&after.kind==='return'&&value==='completed')return 'Effectuée'
      if(key==='status'&&row.table_name==='payment_adjustments'){
        if(value==='authorized')return 'Autorisé — à exécuter'
        if(value==='approved')return refund?'Remboursement enregistré':'Correction comptable approuvée'
      }
      return render(value,kind)
    }
    return [{label,before:contextual(before[key]),after:contextual(after[key])}]
  })
  // Explicit allowlist: never send raw snapshots, public tokens, checkout keys,
  // request payloads, receipt snapshots or signed document material to the UI.
  if(JSON.stringify(before.selected_options)!==JSON.stringify(after.selected_options)) {
    const options=(value:unknown)=>Array.isArray(value)?value.map(item=>text(object(item).id)).filter(Boolean).join(', ')||'Aucune':'—'
    if('selected_options' in before||'selected_options' in after)changes.push({label:'Options',before:options(before.selected_options),after:options(after.selected_options)})
  }
  return {id:row.id,atLabel:dateTime(row.changed_at),actor,category:auditCategories[row.table_name as AuditCategory]??'Autre',action,reference,
    reason:(executedRefund?text(after.execution_reason):'')||text(after.amendmentReason)||text(after.decision_reason)||text(after.reason),changes}
}
