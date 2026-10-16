import 'server-only'
import {randomUUID} from 'node:crypto'
import {BackendError} from './admin-backend'
import {createClient} from './supabase/server'
import {readDatabaseRows} from './database-pages'
import {query,queryTransaction} from './cms-store'
import {workflowActions,operationRecords,operationById,type OperationsActor} from './operations-store'
import type {GuaranteeFeeOption} from './operations'

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const slotFor=(deductionId:string)=>`return-fee-guarantee:${deductionId}`
async function approvedRetentions(reservationId:string){
 const db=await createClient()
 try {
 const [deductions,entries]=await Promise.all([
  readDatabaseRows((after,size)=>{let q=db.from('guarantee_deductions').select('id,reservation_id,amount,status,reason').eq('reservation_id',reservationId).eq('status','approved').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
  readDatabaseRows((after,size)=>{let q=db.from('guarantee_entries').select('id,reservation_id,amount,kind,status,reference').eq('reservation_id',reservationId).eq('kind','deduction').eq('status','completed').order('id').limit(size);if(after)q=q.gt('id',after);return q}),
 ])
 return deductions.filter(d=>entries.some(e=>e.reference===d.id&&e.reservation_id===d.reservation_id&&Math.round(e.amount*100)===Math.round(d.amount*100)))
 }catch{throw new BackendError('Impossible de vérifier les retenues enregistrées. Aucun règlement ajouté.',503)}
}

export async function guaranteeFeeOptions(workflowId:string){
 const action=(await workflowActions()).find(w=>w.id===workflowId)
 if(!action)throw new BackendError('Frais de retour introuvables.',404)
 const deductions=await approvedRetentions(action.reservationId),records=await operationRecords('extraPayment')
 const used=new Set(records.map(r=>String(r.data.guaranteeDeductionId??'')))
 const options:GuaranteeFeeOption[]=deductions.filter(d=>!used.has(d.id)).map(d=>({id:d.id,amountDh:d.amount,reason:d.reason}))
 return {options,remainingDh:action.remainingDh??action.amountDh}
}

/** Link an immutable, already-recorded retention. Never creates a guarantee movement. */
export async function settleReturnFeesFromGuarantee(actor:OperationsActor,workflowId:string,input:{deductionId?:unknown;confirmed?:unknown}){
 if(input.confirmed!==true)throw new BackendError('Confirmez que cette retenue règle bien les frais de ce constat.',400)
 if(typeof input.deductionId!=='string'||!uuid.test(input.deductionId))throw new BackendError('Choisissez une retenue approuvée.',400)
 const deductionId=input.deductionId,slot=slotFor(deductionId)
 const actions=await workflowActions(),action=actions.find(w=>w.id===workflowId)
 if(!action)throw new BackendError('Frais de retour introuvables.',404)
 const recover=async()=>{
  const rows=await query('SELECT id FROM agency_operations WHERE slot=$1',[slot])
  if(!rows.length)return null
  const payment=await operationById(String(rows[0].id))
  if(payment.data.sourceId!==action.sourceId||payment.data.reservationId!==action.reservationId)throw new BackendError('Cette retenue est déjà reliée à un autre constat.',409)
  return {action:(await workflowActions()).find(w=>w.id===workflowId)!,payment}
 }
 const previous=await recover();if(previous)return previous
 if(action.status!=='approved')throw new BackendError('Ces frais ne sont pas approuvés ou ont déjà été réglés.',409)
 const deduction=(await approvedRetentions(action.reservationId)).find(d=>d.id===deductionId)
 if(!deduction)throw new BackendError('Retenue non approuvée, non enregistrée ou liée à une autre réservation.',409)
 const records=await operationRecords(),source=records.find(r=>r.id===action.sourceId)
 if(!source)throw new BackendError('Constat source introuvable.',404)
 const paid=Math.round(records.filter(r=>r.kind==='extraPayment'&&r.data.reservationId===action.reservationId).reduce((n,r)=>n+Number(r.data.amount)*(r.data.direction==='Remboursement'?-1:1),0)*100)
 const cap=Math.round(action.amountDh*100),amount=Math.min(cap-paid,Math.round(deduction.amount*100))
 if(amount<=0)throw new BackendError('Ces frais sont déjà réglés.',409)
 const now=new Date().toISOString(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Casablanca'}).format(new Date()),operationId=randomUUID(),mutation=randomUUID()
 const data={reservationId:action.reservationId,direction:'Encaissement',date,amount:(amount/100).toFixed(2),method:'Retenue sur franchise assurance',title:'Frais de retour réglés par une retenue déjà approuvée',sourceId:source.id,sourceKind:'inspection',sourceRevision:String(source.revision),reference:deductionId,guaranteeDeductionId:deductionId,guaranteeRetainedDh:deduction.amount.toFixed(2),registeredBy:actor.id,settlementKind:'guarantee_retention'}
 const statements=[
  {sql:'INSERT INTO agency_extra_balances (reservation_id,cap,paid) VALUES ($1,$2,$3) ON CONFLICT(reservation_id) DO UPDATE SET cap=excluded.cap',parameters:[action.reservationId,cap,paid]},
  {sql:"UPDATE agency_extra_balances SET paid=paid+$1,last_mutation=$2 WHERE reservation_id=$3 AND paid+$4<=cap AND EXISTS(SELECT 1 FROM agency_workflow_actions WHERE id=$5 AND status='approved')",parameters:[amount,mutation,action.reservationId,amount,action.id]},
  {sql:'INSERT INTO agency_mutation_guards (id,accepted) VALUES ($1,(SELECT 1 FROM agency_extra_balances WHERE reservation_id=$2 AND last_mutation=$3))',parameters:[mutation,action.reservationId,mutation]},
  {sql:"INSERT INTO agency_operations (id,kind,slot,data,revision,created_at,updated_at,created_by,immutable) SELECT $1,'extraPayment',$2,$3,1,$4,$5,$6,1 WHERE EXISTS(SELECT 1 FROM agency_mutation_guards WHERE id=$7) RETURNING id",parameters:[operationId,slot,JSON.stringify({data}),now,now,actor.id,mutation]},
  {sql:"UPDATE agency_workflow_actions SET status='completed',completed_at=$1,completed_by=$2 WHERE id=$3 AND status='approved' AND EXISTS(SELECT 1 FROM agency_extra_balances WHERE reservation_id=$4 AND paid=cap AND last_mutation=$5)",parameters:[now,actor.id,action.id,action.reservationId,mutation]},
  {sql:'INSERT INTO agency_operation_audit (id,record_id,actor,action,changed_at) SELECT $1,$2,$3,$4,$5 WHERE EXISTS(SELECT 1 FROM agency_mutation_guards WHERE id=$6)',parameters:[randomUUID(),source.id,actor.id,`Frais réglés par retenue ${deductionId} : ${(amount/100).toFixed(2)} DH`,now,mutation]},
  {sql:'DELETE FROM agency_mutation_guards WHERE id=$1',parameters:[mutation]},
 ] as {sql:string;parameters:(string|number|null)[]}[]
 try{const result=await queryTransaction(statements);if(!result[3].length)throw new BackendError('Le solde a changé. Actualisez le constat.',409)}
 catch(error){const saved=await recover();if(saved)return saved;throw error}
 return {action:(await workflowActions()).find(w=>w.id===workflowId)!,payment:await operationById(operationId)}
}
