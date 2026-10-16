import {BackendError,validOrigin} from '@/lib/admin-backend'
import {cmsError} from '../content/route'
import {operationsActor,requireOperationAccess,operationsCatalog,operationRecords,operationById,operationFiles,saveOperation,removeOperation,signedReservationIds,invoiceSettings,saveInvoiceSettings,invoiceDraft,workflowActions,workflowForSource,decideWorkflowAction,collectWorkflowAction} from '@/lib/operations-store'
import {agencyAlerts,financeReport,isOperationKind,operationModules,csvCell,type Operation} from '@/lib/operations'
import {saveContractDetails,preparedContractDetails} from '@/lib/contract-store'
import {createAdminClient} from '@/lib/supabase/admin'
import {casablancaTimeToIso} from '@/lib/casablanca-time'
import {assignPartnerVehicle,releasePartnerVehicle} from '@/lib/partner-assignment-store'
import {randomUUID} from 'node:crypto'
import {ensureInspectionDrafts} from '@/lib/operations-store'
import {guaranteeFeeOptions,settleReturnFeesFromGuarantee} from '@/lib/return-fee-settlement'
export const runtime='nodejs'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
export async function GET(request:Request){try{
 const actor=await operationsActor(),url=new URL(request.url),mode=url.searchParams.get('mode'),kind=url.searchParams.get('kind'),id=url.searchParams.get('id')
 if(mode==='guaranteeFeeOptions')return Response.json(await guaranteeFeeOptions(url.searchParams.get('workflow')??''),{headers})
 if(mode==='invoiceSettings'){if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403);return Response.json(await invoiceSettings(),{headers})}
 if(mode==='invoiceDraft'){if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403);return Response.json(await invoiceDraft(url.searchParams.get('reservation')??''),{headers})}
 if(id){const record=await operationById(id);requireOperationAccess(actor,record.kind);return Response.json({record:{...record,files:await operationFiles(id)},workflow:record.kind==='inspection'?await workflowForSource(id):undefined},{headers})}
 if(kind){if(!isOperationKind(kind))throw new BackendError('Module introuvable.',404);requireOperationAccess(actor,kind);return Response.json({items:await operationRecords(kind)},{headers})}
 const catalog=await operationsCatalog(),all=await operationRecords(),visible=all.filter(x=>!operationModules[x.kind].ownerOnly||actor.role==='owner')
 // Show the actual allocated partner car in operational screens without exposing partner costs.
 // Vehicle identity comes from the transactional Supabase assignment, never a draft supplier dossier.
 if(mode==='catalog')return Response.json(catalog,{headers})
 if(mode==='finance'||mode==='export'){
  if(actor.role!=='owner')throw new BackendError('Accès réservé au propriétaire.',403)
  const from=url.searchParams.get('from')??'',to=url.searchParams.get('to')??'';if((from&&!/^\d{4}-\d{2}-\d{2}$/.test(from))||(to&&!/^\d{4}-\d{2}-\d{2}$/.test(to))||(from&&to&&from>to))throw new BackendError('Période invalide.',400)
  const rows=financeReport(catalog,all,from,to)
  if(mode==='finance')return Response.json({rows,from,to},{headers})
  const scope=url.searchParams.get('scope')??'finance';let matrix:unknown[][]
  if(scope==='finance')matrix=[['Véhicule','Immatriculation','Encaissements réels DH','Coûts engagés DH','Coûts payés DH','Marge de suivi DH','Jours réservés'],...rows.map(r=>[r.name,r.registration,r.revenue,r.cost,r.cashCost,r.margin,r.days])]
  else if(scope==='payments'){const db=createAdminClient(),p=await db.from('payments').select('id,reservation_id,received_at,amount,direction,status,method,provider');if(p.error)throw new BackendError('Export indisponible.',503);matrix=[['Référence','Date','Montant DH','Sens','Statut','Mode','Prestataire'],...p.data.filter(x=>x.provider!=='demo'&&(!from||x.received_at.slice(0,10)>=from)&&(!to||x.received_at.slice(0,10)<=to)).map(x=>[catalog.reservations.find(r=>r.id===x.reservation_id)?.booking_reference,x.received_at,x.amount,x.direction,x.status,x.method,x.provider])]}
  else if(isOperationKind(scope)){requireOperationAccess(actor,scope);const fields=operationModules[scope].fields;matrix=[['Identifiant',...fields.map(f=>f.label),...(scope==='invoice'?['N° facture','Total DH','HT DH','Taxe DH']:[])],...all.filter(x=>x.kind===scope&&(!from||String(x.data.date||x.createdAt).slice(0,10)>=from)&&(!to||String(x.data.date||x.createdAt).slice(0,10)<=to)).map(x=>[x.id,...fields.map(f=>f.type==='reservation'?catalog.reservations.find(r=>r.id===x.data[f.key])?.booking_reference??x.data[f.key]:f.type==='vehicle'?catalog.vehicles.find(v=>v.id===x.data[f.key])?.registration_number??x.data[f.key]:x.data[f.key]),...(scope==='invoice'?[x.data.number,x.data.total,x.data.net,x.data.tax]:[])])]}
  else throw new BackendError('Export inconnu.',400)
  return new Response('\ufeff'+matrix.map(row=>row.map(csvCell).join(';')).join('\r\n'),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="BTM-${scope}.csv"`}})
 }
 // Balance arithmetic must include settlements even when their detailed history is owner-only.
 // Pass amounts only; private dossiers and payment references remain outside the response.
 const settlements=all.filter(x=>x.kind==='extraPayment').map(x=>({reservationId:String(x.data.reservationId),amountDh:Number(x.data.amount)*(x.data.direction==='Remboursement'?-1:1)}))
 return Response.json({alerts:agencyAlerts(catalog,visible,await signedReservationIds(),new Date(),await workflowActions(),actor.role==='owner',settlements)},{headers})
}catch(e){return cmsError(e)}}
export async function PUT(request:Request){if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403});try{
 const actor=await operationsActor(),raw=await request.text();if(raw.length>500000)throw new BackendError('Dossier trop volumineux.',413);const body=JSON.parse(raw)
 if(!isOperationKind(body.kind))throw new BackendError('Module introuvable.',404);requireOperationAccess(actor,body.kind)
 if(body.action==='prepareInspections'){if(body.kind!=='inspection')throw new BackendError('Action invalide.',400);return Response.json({items:await ensureInspectionDrafts(actor,await operationsCatalog())},{headers})}
 if(body.action==='decideReturnFees'){if(body.kind!=='inspection'||!['approved','rejected'].includes(body.decision))throw new BackendError('Décision invalide.',400);return Response.json({workflow:await decideWorkflowAction(actor,String(body.workflowId),body.decision,String(body.note??''))},{headers})}
 if(body.action==='collectReturnFees'){if(body.kind!=='inspection')throw new BackendError('Action invalide.',400);return Response.json(await collectWorkflowAction(actor,String(body.workflowId),{method:body.method,reference:body.reference,confirmed:body.confirmed}),{headers})}
 if(body.action==='settleReturnFeesFromGuarantee'){if(body.kind!=='inspection')throw new BackendError('Action invalide.',400);return Response.json(await settleReturnFeesFromGuarantee(actor,String(body.workflowId),{deductionId:body.deductionId,confirmed:body.confirmed}),{headers})}
 if(body.action==='settings'){if(body.kind!=='invoice')throw new BackendError('Action invalide.',400);return Response.json(await saveInvoiceSettings(actor,body.data,body.revision),{headers})}
 if(body.action==='assignPartner'||body.action==='releasePartner'){
  if(body.kind!=='partner')throw new BackendError('Action invalide.',400)
  const result=body.action==='assignPartner'?await assignPartnerVehicle(actor,body.id,body.revision,await operationsCatalog()):await releasePartnerVehicle(actor,body.id,body.revision)
  return Response.json(result,{headers})
 }
 if(body.action==='contract'){
  if(body.kind!=='partner')throw new BackendError('Action invalide.',400)
  const record=await operationById(body.id);if(!record.assignmentLocked||record.kind!=='partner'||record.data.status==='Annulé'||!record.data.reservationId)throw new BackendError('Reliez d’abord le partenaire à une réservation.',400)
  const reservation=String(record.data.reservationId)
  const allocation=(await operationsCatalog()).reservations.find(item=>item.id===reservation)
  if(allocation?.partner_operation_id!==record.id)throw new BackendError('Affectation non confirmée dans le planning. Réessayez l’affectation avant de préparer le contrat.',409)
  const saved=await preparedContractDetails(reservation)
  await saveContractDetails(reservation,{...saved,vehicleName:String(record.data.vehicleName),registration:String(record.data.registration),insuranceExcess:String(record.data.insuranceExcess),partnerAgency:String(record.data.partnerAgency),partnerContact:String(record.data.partnerContact),partnerAuthorization:String(record.data.partnerAuthorization)})
  return Response.json({message:'Véhicule partenaire repris dans le contrat BTM DRIVE.'},{headers})
 }
 body.id=typeof body.id==='string'?body.id:randomUUID();let record=await saveOperation(actor,body.kind,body,await operationsCatalog())
 if(record.kind==='maintenance'){
  // Use the existing Supabase blocking calendar, so public bookings also see the immobilisation.
  const db=createAdminClient(),existing=await db.from('vehicle_blocks').select('*').eq('id',record.id).maybeSingle();if(existing.error)throw new BackendError('Dossier enregistré, mais calendrier des immobilisations indisponible. Réessayez.',503)
  const d=record.data,needsBlock=d.blockingStart&&d.blockingEnd&&!['Annulé','Terminé'].includes(String(d.status))
  if(needsBlock){
   if(actor.role!=='owner')throw new BackendError('Dossier enregistré. Seul le propriétaire peut activer l’immobilisation.',403)
   const start=casablancaTimeToIso(String(d.blockingStart)),end=casablancaTimeToIso(String(d.blockingEnd)),conflicts=await db.from('reservations').select('id').eq('fleet_vehicle_id',String(d.vehicleId)).in('status',['confirmed','in_progress']).lt('pickup_at',end).gt('return_at',start)
   if(conflicts.error||conflicts.data.length)throw new BackendError('Dossier enregistré, mais immobilisation refusée : vérifiez les réservations de cette période.',409)
   const block=await db.from('vehicle_blocks').upsert({id:record.id,vehicle_id:String(d.vehicleId),starts_at:start,ends_at:end,reason:`Entretien : ${d.title}`,created_by:actor.id})
   if(block.error)throw new BackendError('Dossier enregistré, mais immobilisation refusée : période déjà bloquée ou conflit.',409)
  }else if(existing.data){if(actor.role!=='owner')throw new BackendError('Le propriétaire doit retirer cette immobilisation.',403);const result=await db.from('vehicle_blocks').delete().eq('id',record.id);if(result.error)throw new BackendError('Dossier enregistré, mais le blocage doit être retiré. Réessayez.',503)}
 }
 return Response.json({record:{...record,files:await operationFiles(record.id)}},{headers})
}catch(e){return cmsError(e)}}
export async function DELETE(request:Request){if(!validOrigin(request))return Response.json({message:'Origine non autorisée.'},{status:403});try{const actor=await operationsActor(),body=await request.json();const r=await operationById(body.id);requireOperationAccess(actor,r.kind);if(r.kind==='maintenance'){const db=createAdminClient(),block=await db.from('vehicle_blocks').select('id').eq('id',r.id).maybeSingle();if(block.error||block.data)throw new BackendError('Annulez et enregistrez d’abord l’immobilisation avant de supprimer.',409)}await removeOperation(actor,body.id,body.revision);return Response.json({ok:true},{headers})}catch(e){return cmsError(e)}}
