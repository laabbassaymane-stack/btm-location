'use client'
import {useEffect,useRef,useState} from 'react'
import {moneyDh} from '@/lib/admin-types'
import type {GuaranteeFeeOption,WorkflowAction} from '@/lib/operations'
import {boundedJsonRequest} from '@/lib/bounded-request'

type Options={options:GuaranteeFeeOption[];remainingDh:number}
async function request<T>(url:string,init?:RequestInit):Promise<T>{
 const {response,body}=await boundedJsonRequest(url,{...init,cache:'no-store'})
 if(!response.ok)throw new Error(body.message||'Vérification des retenues indisponible. Actualisez avant de réessayer.')
 return body as T
}
export function GuaranteeFeeSettlement({workflow,busy,onBusy,onSettled}:{workflow:WorkflowAction;busy:boolean;onBusy:(value:boolean)=>void;onSettled:(action:WorkflowAction)=>Promise<void>}){
 const [data,setData]=useState<Options|null>(null),[error,setError]=useState(''),[deductionId,setDeductionId]=useState(''),[confirmed,setConfirmed]=useState(false)
 const working=useRef(false)
 useEffect(()=>{let alive=true;const controller=new AbortController();setData(null);setError('');setDeductionId('');setConfirmed(false)
  if(workflow.status==='approved')void request<Options>(`/api/gestion/operations?mode=guaranteeFeeOptions&workflow=${encodeURIComponent(workflow.id)}`,{signal:controller.signal}).then(value=>{if(alive)setData(value)}).catch(cause=>{if(alive)setError(cause.message)})
  return()=>{alive=false;controller.abort()}
 },[workflow.id,workflow.status,workflow.remainingDh])
 const selected=data?.options.find(option=>option.id===deductionId),amount=selected?Math.min(selected.amountDh,data?.remainingDh??0):0
 async function settle(){
  if(working.current||busy||!confirmed||!selected)return
  working.current=true;onBusy(true);setError('')
  try{const result=await request<{action:WorkflowAction}>('/api/gestion/operations',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'inspection',action:'settleReturnFeesFromGuarantee',workflowId:workflow.id,deductionId,confirmed:true})});setConfirmed(false);await onSettled(result.action)}
  catch(cause){setError(`${cause instanceof Error?cause.message:'Enregistrement interrompu.'} Vérifiez le constat ou réessayez la même retenue, sans nouveau versement.`)}
  finally{working.current=false;onBusy(false)}
 }
 if(workflow.status!=='approved')return null
 return <section className="cb-subpanel" aria-label="Règlement par retenue sur franchise assurance"><h4>Ou régler avec une retenue déjà approuvée</h4>
  <p className="cb-help">Reliez uniquement la retenue utilisée pour ces frais. Aucun prélèvement, remboursement ni nouvel encaissement n’est effectué. La franchise et le loyer restent dans leurs registres respectifs.</p>
  {error&&<p role="alert">{error}</p>}
  {!data&&!error&&<p role="status">Vérification des retenues…</p>}
  {data&&!data.options.length&&<p>Aucune retenue approuvée et non reliée disponible. Si les frais ont été réglés par retenue, faites d’abord enregistrer sa décision dans la franchise assurance de cette réservation.</p>}
  {data&&data.options.length>0&&<><label className="cb-control">Retenue utilisée<select value={deductionId} disabled={busy} onChange={event=>{setDeductionId(event.target.value);setConfirmed(false)}}><option value="">Choisir la retenue correspondante</option>{data.options.map(option=><option key={option.id} value={option.id}>{moneyDh(option.amountDh)} · {option.reason}</option>)}</select></label>
   {selected&&<p>Montant imputé à ces frais : <strong>{moneyDh(amount)}</strong>. Reste à régler : {moneyDh(Math.max(0,data.remainingDh-amount))}.{selected.amountDh>amount&&<> Le reste de cette retenue ({moneyDh(selected.amountDh-amount)}) n’est pas imputé à ces frais.</>}</p>}
   <label className="cb-checkline"><input type="checkbox" checked={confirmed} disabled={busy||!selected} onChange={event=>setConfirmed(event.target.checked)}/> Je confirme que cette retenue approuvée règle ces frais, sans nouveau versement du client.</label>
   <button type="button" className="cb-button cb-button-secondary" disabled={busy||!confirmed||!selected||amount<=0} onClick={()=>void settle()}>Enregistrer ce règlement par retenue</button>
  </>}
 </section>
}
