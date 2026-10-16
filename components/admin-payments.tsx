'use client'
import {DataTable} from './carbone/data-table'
import {EmptyState} from './carbone/ui'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { adminClient, AdminRequestError } from '@/lib/admin-client'
import { dateTime, moneyDh, type StaffPayment, type StaffReservation } from '@/lib/admin-types'
import { parseManualPayment, paymentMethods, type PaymentAudit } from '@/lib/manual-payment'
import { AdminHeading, AdminMessage, useAdmin } from './admin-shell'
import { useContentReveal } from '@/lib/use-content-reveal'
import { FranchiseAssurancePanel } from './franchise-assurance-panel'
import {remainingAmountInput} from '@/lib/practical-prefill'
import { PaymentAdjustmentsPanel } from './payment-adjustments-panel'

type Draft={reservationId:string;amount:string;method:string;reference:string;notes:string;requestKey:string}
const fresh=():Draft=>({reservationId:'',amount:'',method:'cash',reference:'',notes:'',requestKey:crypto.randomUUID()})
const auditLabels:Record<string,string>={INSERT:'Paiement enregistré',UPDATE:'Paiement mis à jour',BANK_VERIFIED:'Réception bancaire confirmée',BANK_REJECTED:'Virement refusé'}
function auditSummary(value:unknown){
  const row=value as Record<string,unknown>|null
  if(!row)return '—'
  const status:Record<string,string>={pending:'À vérifier',completed:'Encaissé',failed:'Refusé',cancelled:'Annulé'}
  return [typeof row.amount==='number'?moneyDh(row.amount):'',row.status?status[String(row.status)]??String(row.status):'',row.external_reference||row.reference?`Référence : ${row.external_reference||row.reference}`:'',row.reason?`Motif : ${row.reason}`:'',row.notes?`Note : ${row.notes}`:''].filter(Boolean).join(' · ')||'Justificatif figé pour cet encaissement'
}
export function PaymentsView(){
  const {user}=useAdmin()
  const [guaranteeBooking,setGuaranteeBooking]=useState('')
  const [items,setItems]=useState<StaffPayment[]>([]),[bookings,setBookings]=useState<StaffReservation[]>([])
  const [draft,setDraft]=useState<Draft|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState('')
  const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false),[query,setQuery]=useState(''),[confirmed,setConfirmed]=useState(false)
  const [selected,setSelected]=useState<StaffPayment|null>(null),[reason,setReason]=useState(''),[audit,setAudit]=useState<PaymentAudit[]>([])
  const submitting=useRef(false),initialRentalApplied=useRef(false)
  const detail=useContentReveal<HTMLDivElement>()
  const auditId=useRef<string|null>(null)
  const storageKey=`btm-payment-attempt:${user?.id}`
  async function refresh(){
    setLoading(true)
    try{const [p,r]=await Promise.all([adminClient.payments(),adminClient.reservations()]);setItems(p);setBookings(r);setError('')}
    catch(cause){setError(cause instanceof Error?cause.message:'Chargement impossible.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{if(!user)return;void refresh();try{const pending=sessionStorage.getItem(storageKey);if(pending){const restored=JSON.parse(pending);parseManualPayment({...restored,amountDh:Number(restored.amount),confirmed:true});setDraft(restored);setUncertain(true);setMessage('Une tentative précédente doit être vérifiée. Réessayez avec les mêmes informations : aucun doublon ne sera créé.')}else setDraft(fresh())}catch{setDraft(fresh())}},[user?.id])
  useEffect(()=>{const reservation=new URLSearchParams(window.location.search).get('reservation');if(reservation)setGuaranteeBooking(reservation)},[])
  function edit(key:keyof Draft,value:string){if(draft&&!busy&&!uncertain){const selected=key==='reservationId'?bookings.find(b=>b.id===value):undefined;setDraft({...draft,[key]:value,...(key==='reservationId'?{amount:selected?remainingAmountInput(selected.totalDh,selected.paidDh,pendingFor(selected.id)):'',reference:'',notes:''}:{}),requestKey:crypto.randomUUID()});setConfirmed(false);setMessage('')}}
  const pendingFor=(id:string)=>items.filter(p=>p.reservationId===id&&p.status==='pending').reduce((sum,p)=>sum+p.amountDh,0)
  useEffect(()=>{if(initialRentalApplied.current)return;if(uncertain){initialRentalApplied.current=true;return}if(loading||!draft||error)return;const target=new URLSearchParams(window.location.search).get('reservation');if(!target)return;initialRentalApplied.current=true;if(draft.reservationId||draft.amount||draft.reference||draft.notes)return;const selected=bookings.find(b=>b.id===target&&b.status!=='cancelled');if(!selected)return;setDraft({...draft,reservationId:target,amount:remainingAmountInput(selected.totalDh,selected.paidDh,pendingFor(target)),requestKey:crypto.randomUUID()});setConfirmed(false)},[loading,draft,bookings,items,uncertain,error])
  const booking=bookings.find(b=>b.id===draft?.reservationId)
  const remaining=booking?Math.max(0,booking.totalDh-booking.paidDh):0
  const collectible=booking?Math.max(0,remaining-pendingFor(booking.id)):0
  async function collect(event:FormEvent){
    event.preventDefault();if(!draft||submitting.current)return
    let input;try{input=parseManualPayment({...draft,amountDh:Number(draft.amount),confirmed})}catch(cause){setMessage((cause as Error).message);return}
    submitting.current=true;setBusy(true);setMessage('')
    try{
      sessionStorage.setItem(storageKey,JSON.stringify(draft))
      const result=await adminClient.collectPayment(input)
      sessionStorage.removeItem(storageKey);setUncertain(false);setDraft(fresh());setConfirmed(false)
      setMessage(result.status==='pending'?'Virement enregistré en attente. Aucun montant ajouté au payé.':'Paiement enregistré. Le reçu est disponible dans l’historique.')
      await refresh()
    }catch(cause){const definitive=cause instanceof AdminRequestError&&[400,403,404,409].includes(cause.status);if(definitive){sessionStorage.removeItem(storageKey);setUncertain(false)}else setUncertain(true);setMessage(cause instanceof Error?cause.message:'Vérifiez l’historique avant de réessayer.')}
    finally{submitting.current=false;setBusy(false)}
  }
  async function open(payment:StaffPayment){auditId.current=payment.id;setSelected(payment);setReason('');setAudit([]);setMessage('');detail.reveal();if(user?.role==='owner')try{const rows=await adminClient.paymentAudit(payment.id);if(auditId.current===payment.id)setAudit(rows)}catch(cause){if(auditId.current===payment.id)setMessage((cause as Error).message)}}
  async function verify(accept:boolean){if(!selected||busy)return;setBusy(true);try{await adminClient.verifyTransfer(selected.id,accept,reason);setSelected(null);setMessage(accept?'Virement vérifié et encaissé.':'Virement refusé. Le solde reste inchangé.');await refresh()}catch(cause){setMessage((cause as Error).message)}finally{setBusy(false)}}
  const visible=items.filter(p=>`${p.reservationReference} ${p.reference} ${p.recordedBy}`.toLowerCase().includes(query.toLowerCase()))
  return <>
    <AdminHeading eyebrow="ENCAISSEMENTS" title="Paiements" description="Encaissez la location, vérifiez les virements et retrouvez chaque justificatif."/>
    {error&&<AdminMessage>{error}</AdminMessage>}{message&&<AdminMessage kind={message.startsWith('Paiement enregistré')||message.startsWith('Virement enregistré')||message.startsWith('Virement vérifié')?'success':'error'}>{message}</AdminMessage>}
    <div className="cb-panel"><div className="cb-panel-head"><h2>Enregistrer un règlement de location</h2></div>
      {draft&&<form onSubmit={collect} className="cb-form"><fieldset disabled={busy||uncertain||loading||Boolean(error)} style={{border:0,padding:0,margin:0}}><div className="cb-form-grid">
        <label>Réservation<select required value={draft.reservationId} onChange={e=>edit('reservationId',e.target.value)}><option value="">Choisir un dossier</option>{bookings.filter(b=>b.status!=='cancelled'&&b.totalDh>b.paidDh||b.id===draft.reservationId).map(b=><option key={b.id} value={b.id}>{b.reference} · {b.clientName} · solde {moneyDh(b.totalDh-b.paidDh)}</option>)}</select></label>
        <label>Mode<select value={draft.method} onChange={e=>edit('method',e.target.value)}><option value="cash">Espèces reçues</option><option value="terminal">Terminal — transaction acceptée</option><option value="transfer">Virement — à vérifier</option></select></label>
        <label>Montant (DH)<input required type="number" min="0.01" max={collectible||undefined} step="0.01" value={draft.amount} onChange={e=>edit('amount',e.target.value)}/></label>
        <label>Référence {draft.method==='cash'?'(facultative)':'(obligatoire)'}<input required={draft.method!=='cash'} minLength={draft.method==='cash'?undefined:3} maxLength={120} value={draft.reference} onChange={e=>edit('reference',e.target.value)}/></label>
        <label style={{gridColumn:'1 / -1'}}>Note (facultative)<textarea maxLength={1000} rows={2} value={draft.notes} onChange={e=>edit('notes',e.target.value)}/></label>
      </div></fieldset><label><input type="checkbox" required disabled={busy||loading||Boolean(error)} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{draft.method==='transfer'?'Je confirme la référence annoncée. Ce virement reste à vérifier.':'Je confirme que ce montant a effectivement été reçu par l’agence.'}</label>
      {booking&&<p className="cb-help">Le montant est prérempli depuis le solde disponible. Modifiez-le pour un règlement partiel ; confirmez uniquement le montant réellement reçu ou annoncé.</p>}
      {booking&&<p>Total : {moneyDh(booking.totalDh)} · Payé : {moneyDh(booking.paidDh)} · En attente : {moneyDh(pendingFor(booking.id))} · Disponible à encaisser : {moneyDh(collectible)}</p>}
      <p className="cb-help">Un virement annoncé n’est pas un encaissement. Vérifiez sa réception sur le compte bancaire avant validation. La franchise assurance est séparée : ne la saisissez pas ici.</p>
      <button className="cb-button cb-button-primary" disabled={busy||loading||Boolean(error)||!draft.reservationId||(!uncertain&&Number(draft.amount)>collectible)}>{busy?'Enregistrement…':uncertain?'Réessayer la même tentative':draft.method==='transfer'?'Enregistrer le virement à vérifier':'Enregistrer le paiement reçu'}</button>
      </form>}
    </div>
    <div className="cb-panel" id="payment-history"><div className="cb-panel-head"><h2>Historique des paiements</h2></div><label>Rechercher<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Dossier, référence, réceptionniste…"/></label>
      {loading?<p role="status">Chargement…</p>:<div className="cb-data-wrap"><DataTable showEmpty={false}><thead><tr><th>Dossier</th><th>Date · Casablanca</th><th>Montant</th><th>Mode</th><th>Statut</th><th>Enregistré par</th><th>Actions</th></tr></thead><tbody>{visible.map(p=><tr key={p.id}><td><strong>{p.reservationReference}</strong><small>{p.reference}</small></td><td>{p.dateLabel??dateTime(p.date)}</td><td>{moneyDh(p.amountDh)}</td><td>{paymentMethods[p.method as keyof typeof paymentMethods]??p.method}{p.isDemo&&<small>DÉMONSTRATION — aucun débit réel</small>}</td><td>{p.status==='validated'?'Encaissé':p.status==='pending'?'À vérifier':p.status==='refunded'?(p.adjustmentKind==='correction'?'Correction comptable — sans sortie d’argent':'Remboursé'):'Refusé / annulé'}</td><td>{p.recordedBy}</td><td><button className="cb-row-action" onClick={()=>void open(p)}>Détails</button>{p.hasReceipt&&<a className="cb-row-action" href={`/api/reservations/receipt?reservation=${p.reservationId}&payment=${p.id}`}>Télécharger le reçu</a>}</td></tr>)}</tbody></DataTable>{!visible.length&&<EmptyState>Aucun paiement à afficher.</EmptyState>}</div>}
    </div>
    {selected&&<div className="cb-panel" ref={detail.ref} tabIndex={-1} role="region" aria-label="Détails du paiement"><div className="cb-panel-head"><h2>Paiement · {selected.reservationReference}</h2><button className="cb-row-action" onClick={()=>{auditId.current=null;setSelected(null)}}>Fermer</button></div><p>{moneyDh(selected.amountDh)} · {paymentMethods[selected.method as keyof typeof paymentMethods]??selected.method} · {selected.reference||'Sans référence'}</p>{selected.adjustmentKind==='correction'&&<p>Correction comptable : aucune restitution d’argent au client.</p>}<p>Enregistré par {selected.recordedBy} le {selected.dateLabel??dateTime(selected.date)}{selected.verifiedAt?` · Encaissé le ${selected.verifiedLabel??dateTime(selected.verifiedAt)}`:''}</p>{selected.notes&&<p>Note : {selected.notes}</p>}
      {selected.verifiable&&<><label>Motif / preuve de vérification bancaire<textarea rows={3} minLength={5} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="cb-help">Confirmez uniquement après consultation du compte bancaire de l’agence.</p><button className="cb-button cb-button-primary" disabled={busy||reason.trim().length<5} onClick={()=>void verify(true)}>Confirmer la réception bancaire</button> <button className="cb-button cb-button-secondary" disabled={busy||reason.trim().length<5} onClick={()=>void verify(false)}>Refuser le virement</button></>}
      {user?.role==='owner'&&<><h3>Historique sécurisé</h3>{audit.map(a=><div key={a.id}><strong>{auditLabels[a.action]??a.action} · {a.actor} · {a.atLabel}</strong><p>Avant : {auditSummary(a.before)}</p><p>Après : {auditSummary(a.after)}</p></div>)}</>}
      <p className="cb-help">Aucun paiement ne peut être supprimé ou réécrit depuis cette page. Utilisez le circuit séparé ci-dessous pour une correction ou un remboursement.</p>
    </div>}
    {user&&<div id="payment-adjustments"><PaymentAdjustmentsPanel payments={items} role={user.role} onChanged={refresh}/></div>}
    <div className="cb-panel" id="franchise-assurance"><h2>Franchise assurance — circuit séparé</h2><label>Dossier franchise assurance<select value={guaranteeBooking} onChange={e=>setGuaranteeBooking(e.target.value)}><option value="">Choisir un dossier</option>{bookings.map(b=><option key={b.id} value={b.id}>{b.reference} · {b.clientName}</option>)}</select></label></div>
    {guaranteeBooking&&<FranchiseAssurancePanel key={guaranteeBooking} reservationId={guaranteeBooking}/>}
    <div className="cb-note"><p>Les résultats de paiement en ligne sont vérifiés côté serveur. Les corrections et remboursements de location sont des écritures séparées soumises à la décision du propriétaire.</p></div>
  </>
}
