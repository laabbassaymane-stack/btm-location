'use client'
import {DataTable} from './carbone/data-table'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { adminClient, AdminRequestError } from '@/lib/admin-client'
import { moneyDh } from '@/lib/admin-types'
import { parseGuaranteeInput, type GuaranteeData, type GuaranteeInput, type GuaranteeAction } from '@/lib/franchise-assurance'
import { useAdmin } from './admin-shell'

const actions:Record<GuaranteeAction,string>={collect:'Enregistrer la réception',return:'Enregistrer la restitution',verify:'Confirmer la réception bancaire',refuse:'Refuser le virement',request_deduction:'Demander une retenue au propriétaire',approve_deduction:'Approuver la retenue',reject_deduction:'Refuser la retenue'}
const kinds:Record<string,string>={collection:'Réception',return:'Restitution',deduction:'Retenue approuvée'}
const methods:Record<string,string>={cash:'Espèces',transfer:'Virement',terminal:'Terminal',deduction:'Retenue'}
export function FranchiseAssurancePanel({reservationId,onChanged}:{reservationId:string;onChanged?:()=>void}){
  const {user}=useAdmin()
  const [data,setData]=useState<GuaranteeData|null>(null),[error,setError]=useState(''),[message,setMessage]=useState('')
  const [action,setAction]=useState<GuaranteeAction>('collect'),[target,setTarget]=useState(''),[amount,setAmount]=useState(''),[method,setMethod]=useState('cash'),[reference,setReference]=useState(''),[reason,setReason]=useState(''),[evidence,setEvidence]=useState(''),[confirmed,setConfirmed]=useState(false)
  const [busy,setBusy]=useState(false),[retry,setRetry]=useState<GuaranteeInput|null>(null)
  const working=useRef(false),generation=useRef(0)
  const storageKey=`btm-guarantee-attempt:${user?.id}:${reservationId}`
  async function refresh(){const current=++generation.current;try{const next=await adminClient.franchiseAssurance(reservationId);if(current===generation.current){setData(next);setError('')}}catch(e){if(current===generation.current)setError((e as Error).message)}}
  useEffect(()=>{setData(null);setError('');setRetry(null);setMessage('');void refresh();try{const stored=sessionStorage.getItem(storageKey);if(stored){const input=parseGuaranteeInput(JSON.parse(stored));if(input.reservationId===reservationId){setRetry(input);setMessage('Tentative à vérifier : réessayez les mêmes informations, sans doublon.')}}}catch{setError('La tentative sauvegardée est illisible. Vérifiez l’historique avant toute nouvelle saisie.')}return()=>{generation.current++}},[reservationId,user?.id])
  useEffect(()=>{const handle=(event:Event)=>{if((event as CustomEvent<{reservationId?:string}>).detail?.reservationId===reservationId)void refresh()};window.addEventListener('btm:reservation-updated',handle);return()=>window.removeEventListener('btm:reservation-updated',handle)},[reservationId])
  function choose(next:GuaranteeAction,id=''){if(busy||retry)return;setAction(next);setTarget(id);setReason('');setEvidence('');setAmount('');setReference('');setMethod('cash');setConfirmed(false);setMessage('')}
  async function submit(event:FormEvent){event.preventDefault();if(working.current)return;let input:GuaranteeInput
    try{input=retry??parseGuaranteeInput({reservationId,requestKey:crypto.randomUUID(),action,targetId:target,amountDh:action==='return'?data?.heldDh:Number(amount),method,reference,reason,evidence})}catch(e){setMessage((e as Error).message);return}
    working.current=true;setBusy(true);setMessage('')
    try{sessionStorage.setItem(storageKey,JSON.stringify(input));setRetry(input);await adminClient.manageFranchiseAssurance(input);sessionStorage.removeItem(storageKey);setRetry(null);setReason('');setAmount('');setReference('');setEvidence('');setConfirmed(false);setTarget('');setAction('collect');setMessage('Opération enregistrée. Le solde de location est inchangé.');await refresh();onChanged?.()}
    catch(e){if(e instanceof AdminRequestError&&[400,403,404,409].includes(e.status)){sessionStorage.removeItem(storageKey);setRetry(null)}setMessage((e as Error).message)}finally{working.current=false;setBusy(false)}
  }
  const closed=data&&['completed','cancelled'].includes(data.bookingStatus)
  const canCollect=data&&['pending','confirmed'].includes(data.bookingStatus)&&data.requiredDh>data.receivedDh+data.pendingDh
  const canReturn=closed&&data.heldDh>0&&!data.pendingDh&&!data.reservedDh
  const decision=Boolean(target),deduction=action==='request_deduction'
  return <section className="cb-panel" aria-label="Franchise assurance"><h2>Franchise assurance</h2><p className="cb-help">Somme distincte du règlement de location. Réception intégrale vérifiée obligatoire avant remise du véhicule. Montant convenu figé pour ce dossier.</p>
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {data&&<><div className="cb-form-grid"><p>Montant requis : <strong>{moneyDh(data.requiredDh)}</strong></p><p>Statut : <strong>{data.status}</strong></p><p>Reçu et vérifié : <strong>{moneyDh(data.receivedDh)}</strong> · En attente : {moneyDh(data.pendingDh)}</p><p>Détenu : <strong>{moneyDh(data.heldDh)}</strong> · Restitué : {moneyDh(data.returnedDh)} · Retenu : {moneyDh(data.deductedDh)}</p></div>
      {data.requiredDh<=0&&<p role="alert">Montant non configuré : contactez le propriétaire. La remise du véhicule reste bloquée.</p>}
      <div className="cb-actions">{canCollect&&<button type="button" className="cb-button cb-button-secondary" disabled={busy||Boolean(retry)} onClick={()=>choose('collect')}>Recevoir la franchise assurance</button>} {canReturn&&<button type="button" className="cb-button cb-button-secondary" disabled={busy||Boolean(retry)} onClick={()=>choose('return')}>Restituer au client</button>} {closed&&data.heldDh>data.reservedDh&&<button type="button" className="cb-button cb-button-secondary" disabled={busy||Boolean(retry)} onClick={()=>choose('request_deduction')}>Demander une retenue</button>}</div>
      {closed&&(data.pendingDh>0||data.reservedDh>0)&&<p>Restitution bloquée : résoudre les virements et demandes de retenue en attente.</p>}
      {(retry||decision||deduction&&closed||action==='collect'&&canCollect||action==='return'&&canReturn)&&<form onSubmit={submit} className="cb-form"><h3>{actions[retry?.action??action]}</h3><fieldset disabled={busy||Boolean(retry)} style={{border:0,padding:0}}><div className="cb-form-grid">
        {!decision&&<label>Montant franchise assurance (DH)<input type="number" required min="0.01" step="0.01" readOnly={action==='return'} value={action==='return'?data.heldDh:amount} max={action==='collect'?data.requiredDh-data.receivedDh-data.pendingDh:data.heldDh-data.reservedDh} onChange={e=>setAmount(e.target.value)}/></label>}
        {!decision&&!deduction&&<><label>Mode franchise assurance<select value={method} onChange={e=>{setMethod(e.target.value);setConfirmed(false)}}><option value="cash">Espèces</option><option value="transfer">Virement {action==='collect'?'à vérifier':'effectué'}</option>{action==='collect'&&<option value="terminal">Terminal — accepté</option>}</select></label><label>Référence franchise assurance<input value={reference} required={method!=='cash'} minLength={method==='cash'?undefined:3} maxLength={120} onChange={e=>setReference(e.target.value)}/></label></>}
        <label>Motif franchise assurance<textarea required minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
        {deduction&&<label>Référence ou lien des preuves (constat, devis, photos)<textarea required minLength={5} maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>}
      </div><label><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> {action==='verify'?'Réception vérifiée sur le compte bancaire.':action==='return'?'Somme effectivement restituée au client.':action==='collect'&&method==='transfer'?'Virement annoncé seulement ; réception à vérifier.':action==='collect'?'Somme effectivement reçue par l’agence.':'Motif et pièces vérifiés avant cette action.'}</label></fieldset>
        {retry&&<p>Tentative sauvegardée : {actions[retry.action]} · {retry.amountDh?moneyDh(retry.amountDh):''} · {retry.reason}</p>}
        <button className="cb-button cb-button-primary" disabled={busy}>{busy?'Enregistrement…':retry?'Réessayer la même tentative':actions[action]}</button>
      </form>}
      <h3>Mouvements séparés</h3><div className="cb-data-wrap"><DataTable><thead><tr><th>Opération</th><th>Montant</th><th>Mode / référence</th><th>Statut</th><th>Auteur / Casablanca</th><th>Actions</th></tr></thead><tbody>{data.entries.map(e=><tr key={e.id}><td>{kinds[e.kind]}<small>{e.reason}</small></td><td>{moneyDh(e.amount)}</td><td>{methods[e.method]}<small>{e.reference}</small></td><td>{e.status==='completed'?'Enregistré':e.status==='pending'?'À vérifier':'Refusé'}</td><td>{e.actor}<small>{e.dateLabel}</small></td><td>{e.status==='completed'&&<a className="cb-row-action" href={`/api/reservations/receipt?reservation=${reservationId}&guarantee=${e.id}`}>Télécharger le justificatif</a>}{e.status==='pending'&&<><button type="button" className="cb-row-action" disabled={busy||Boolean(retry)} onClick={()=>choose('verify',e.id)}>Vérifier</button> <button type="button" className="cb-row-action" disabled={busy||Boolean(retry)} onClick={()=>choose('refuse',e.id)}>Refuser</button></>}</td></tr>)}</tbody></DataTable></div>
      <h3>Demandes de retenue</h3>{!data.deductions.length&&<p>Aucune retenue demandée.</p>}{data.deductions.map(d=><div key={d.id}><p><strong>{moneyDh(d.amount)} · {d.status==='pending'?'En attente du propriétaire':d.status==='approved'?'Approuvée':'Refusée'}</strong> · {d.actor} · {d.dateLabel}</p><p>{d.reason} · Preuves : {d.evidence}</p>{d.decision_reason&&<p>Décision : {d.decision_reason} · {d.decisionActor}</p>}{user?.role==='owner'&&d.status==='pending'&&<><button type="button" className="cb-row-action" disabled={busy||Boolean(retry)} onClick={()=>choose('approve_deduction',d.id)}>Approuver</button> <button type="button" className="cb-row-action" disabled={busy||Boolean(retry)} onClick={()=>choose('reject_deduction',d.id)}>Refuser la retenue</button></>}</div>)}
      {user?.role==='owner'&&<><h3>Historique sécurisé</h3>{data.audit.map(a=><p key={a.id}>{a.action==='INSERT'?'Opération créée':a.action==='UPDATE'?'Opération mise à jour':a.action==='GUARANTEE_VERIFY'?'Réception bancaire vérifiée':a.action==='GUARANTEE_REFUSE'?'Virement refusé':a.action} · {a.actor} · {a.atLabel} · {a.reason}</p>)}</>}
      <p className="cb-help">Aucun mouvement ne peut être supprimé ou réécrit. Les retenues nécessitent une décision du propriétaire ; le reste détenu est restitué intégralement après clôture du dossier.</p>
    </>}
  </section>
}
