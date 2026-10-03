'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { adminClient } from '@/lib/admin-client'
import { casablancaLocalTime, casablancaTimeToIso, staffBookingPeriod } from '@/lib/casablanca-time'
import { dateTime, moneyDh } from '@/lib/admin-types'
import type { AmendmentCurrent, AmendmentInput, AmendmentReview } from '@/lib/reservation-amendment'
import type { StaffBookingConfig } from '@/lib/staff-booking'
import { AdminMessage } from './admin-shell'
import { useContentReveal } from '@/lib/use-content-reveal'

type Draft=Omit<AmendmentInput,'reservationId'|'expectedUpdatedAt'>
export function AdminReservationAmend({id,onCancel,onSaved}:{id:string;onCancel:()=>void;onSaved:()=>Promise<void>}) {
  const panel=useContentReveal()
  useEffect(()=>{panel.reveal()},[panel.reveal])
  const [current,setCurrent]=useState<AmendmentCurrent|null>(null)
  const [config,setConfig]=useState<StaffBookingConfig|null>(null)
  const [draft,setDraft]=useState<Draft|null>(null)
  const [review,setReview]=useState<AmendmentReview|null>(null)
  const [availability,setAvailability]=useState<{key:string;data:Record<string,boolean>}|null>(null)
  const [availabilityError,setAvailabilityError]=useState('')
  const [error,setError]=useState(''),[busy,setBusy]=useState(false)
  useEffect(()=>{
    let disposed=false
    void Promise.all([adminClient.amendment(id),adminClient.reservationConfig()]).then(([{current:c},cfg])=>{
      if(disposed)return
      setCurrent(c);setConfig(cfg);setDraft({requestKey:crypto.randomUUID(),reason:'',vehicleId:c.vehicleId,pickupAt:casablancaLocalTime(c.pickupAt),returnAt:casablancaLocalTime(c.returnAt),pickupLocation:c.pickupLocation,returnLocation:c.returnLocation,deliveryAddress:c.deliveryAddress,flightNumber:c.flightNumber,optionIds:c.optionIds})
    }).catch(e=>{if(!disposed)setError(e instanceof Error?e.message:'Chargement impossible.')})
    return()=>{disposed=true}
  },[id])
  const dateKey=`${draft?.pickupAt}/${draft?.returnAt}`
  const period=staffBookingPeriod(draft?.pickupAt??'',draft?.returnAt??'')
  useEffect(()=>{
    setAvailabilityError('')
    const p=staffBookingPeriod(draft?.pickupAt??'',draft?.returnAt??'')
    if(!p.valid||!p.start||!p.end)return
    const controller=new AbortController()
    const timer=window.setTimeout(()=>{
      void adminClient.amendmentAvailability(id,p.start!,p.end!,controller.signal).then(result=>{
        if(!controller.signal.aborted)setAvailability({key:dateKey,data:result.availability})
      }).catch(e=>{if(!controller.signal.aborted)setAvailabilityError(e instanceof Error?e.message:'Disponibilité indisponible.')})
    },300)
    return()=>{controller.abort();window.clearTimeout(timer)}
  },[id,dateKey,draft?.pickupAt,draft?.returnAt])
  function update(patch:Partial<Draft>){setDraft(d=>d?{...d,...patch,requestKey:crypto.randomUUID()}:d);setReview(null);setError('')}
  const checked=period.valid&&availability?.key===dateKey
  const available=Boolean(checked&&draft&&availability?.data[draft.vehicleId])
  async function submit(event:FormEvent){
    event.preventDefault()
    if(!draft||!current||!available)return
    setBusy(true);setError('')
    try{
      const input:AmendmentInput={...draft,reservationId:id,expectedUpdatedAt:current.updatedAt,pickupAt:casablancaTimeToIso(draft.pickupAt),returnAt:casablancaTimeToIso(draft.returnAt)}
      if(!review)setReview(await adminClient.previewAmendment(input))
      else{await adminClient.saveAmendment(input,review);await onSaved()}
    }catch(e){setError(e instanceof Error?e.message:'Modification impossible.');if(e instanceof Error&&/prix|paiements|tarif/i.test(e.message))setReview(null)}finally{setBusy(false)}
  }
  return <div className="admin-card admin-detail" ref={panel.ref} tabIndex={-1} role="region" aria-label="Modifier la réservation">
    <div className="admin-card-head"><div><span className="admin-eyebrow">MODIFICATION AVANT DÉPART</span><h2>{current?`Dossier ${current.reference}`:'Modifier la réservation'}</h2></div><button type="button" className="admin-row-button" disabled={busy} onClick={onCancel}>Annuler la modification</button></div>
    {error&&<AdminMessage>{error}</AdminMessage>}
    {!draft||!current||!config?<p>{error?'Aucune modification enregistrée. Fermez ce formulaire pour revenir au dossier.':'Chargement…'}</p>:<form onSubmit={submit} className="admin-vehicle-form">
      <p className="admin-hint">Heure de Casablanca · Véhicule réservé et tarif journalier conservés. Modifiez les dates, lieux ou options, puis vérifiez le récapitulatif avant d’enregistrer. Statut, client et paiements inchangés.</p>
      <fieldset disabled={busy}><legend>Dates et lieux</legend><div className="admin-edit-grid">
        <label>Départ<input required type="datetime-local" value={draft.pickupAt} onChange={e=>update({pickupAt:e.target.value})}/></label>
        <label>Retour<input required type="datetime-local" value={draft.returnAt} onChange={e=>update({returnAt:e.target.value})}/></label>
        <label className="admin-vehicle-full">Véhicule réservé (non modifiable)<input readOnly aria-label="Véhicule réservé (non modifiable)" aria-describedby="reserved-vehicle-hint" value={current.vehicleLabel}/><span className="admin-hint" id="reserved-vehicle-hint">Un remplacement éventuel doit être traité séparément avec l’accord du client.</span></label>
        <label>Prise en charge<select value={draft.pickupLocation} onChange={e=>update({pickupLocation:e.target.value})}>{config.pickupLocations.map(p=><option key={p.id} value={p.id}>{p.name.fr}</option>)}</select></label>
        <label>Restitution<select value={draft.returnLocation} onChange={e=>update({returnLocation:e.target.value})}>{config.pickupLocations.map(p=><option key={p.id} value={p.id}>{p.name.fr}</option>)}</select></label>
        {[draft.pickupLocation,draft.returnLocation].includes('delivery')&&<label>Adresse de livraison<input required maxLength={500} value={draft.deliveryAddress} onChange={e=>update({deliveryAddress:e.target.value})}/></label>}
        {[draft.pickupLocation,draft.returnLocation].includes('airport')&&<label>Numéro de vol<input maxLength={100} value={draft.flightNumber} onChange={e=>update({flightNumber:e.target.value})}/></label>}
      </div>{period.message&&<AdminMessage>{period.message}</AdminMessage>}<p role="status" className="admin-hint">{availabilityError||(!period.valid?'Renseignez une période valide (3 à 90 jours).':!checked?'Vérification de la disponibilité…':available?'Véhicule disponible — votre réservation actuelle est exclue du contrôle.':'Le véhicule réservé est indisponible pour ces dates. Choisissez une autre période; aucun remplacement automatique ne sera effectué.')}</p></fieldset>
      <fieldset disabled={busy}><legend>Options et motif</legend>{config.rentalOptions.map(o=><label className="cms-check" key={o.id}><input type="checkbox" checked={draft.optionIds.includes(o.id)} onChange={e=>update({optionIds:e.target.checked?[...draft.optionIds,o.id]:draft.optionIds.filter(i=>i!==o.id)})}/>{o.name.fr} · {moneyDh(o.price)} / {o.unit==='day'?'jour':'réservation'}</label>)}<div className="admin-edit-grid"><label className="admin-vehicle-full">Motif de modification<textarea rows={3} required minLength={5} maxLength={1000} value={draft.reason} onChange={e=>update({reason:e.target.value})}/></label></div></fieldset>
      {review&&<><h3>Vérifier avant d’enregistrer</h3><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Détail</th><th>Avant</th><th>Après</th></tr></thead><tbody>
        <tr><td>Départ</td><td>{dateTime(current.pickupAt)}</td><td>{dateTime(casablancaTimeToIso(draft.pickupAt))}</td></tr>
        <tr><td>Retour</td><td>{dateTime(current.returnAt)}</td><td>{dateTime(casablancaTimeToIso(draft.returnAt))}</td></tr>
        <tr><td>Véhicule (inchangé)</td><td>{current.vehicleLabel}</td><td>{current.vehicleLabel}</td></tr>
        <tr><td>Prise en charge</td><td>{config.pickupLocations.find(p=>p.id===current.pickupLocation)?.name.fr??current.pickupLocation}</td><td>{config.pickupLocations.find(p=>p.id===draft.pickupLocation)?.name.fr}</td></tr>
        <tr><td>Restitution</td><td>{config.pickupLocations.find(p=>p.id===current.returnLocation)?.name.fr??current.returnLocation}</td><td>{config.pickupLocations.find(p=>p.id===draft.returnLocation)?.name.fr}</td></tr>
        <tr><td>Options</td><td>{current.optionIds.map(i=>config.rentalOptions.find(o=>o.id===i)?.name.fr??i).join(', ')||'Aucune'}</td><td>{draft.optionIds.map(i=>config.rentalOptions.find(o=>o.id===i)?.name.fr??i).join(', ')||'Aucune'}</td></tr>
        <tr><td>Total</td><td>{moneyDh(review.oldTotalDh)}</td><td>{moneyDh(review.newTotalDh)}</td></tr>
        <tr><td>Payé (inchangé)</td><td>{moneyDh(review.paidDh)}</td><td>{moneyDh(review.paidDh)}</td></tr>
        <tr><td>Solde restant</td><td>{moneyDh(Math.max(0,review.oldTotalDh-review.paidDh))}</td><td>{moneyDh(review.balanceDh)}</td></tr>
      </tbody></table></div><p>Différence : {moneyDh(review.differenceDh)} · Franchise assurance convenue : {moneyDh(current.franchiseAssuranceDh ?? review.quote.securityDepositDh)}</p>
      {review.refundRequiredDh>0?<AdminMessage>Excédent payé : {moneyDh(review.refundRequiredDh)}. Un remboursement doit être traité avant cette réduction. Aucun paiement ni remboursement ne sera modifié ici.</AdminMessage>:<p className="admin-hint">La disponibilité, le dossier et les paiements seront recontrôlés à l’enregistrement. Le motif et les valeurs avant/après seront conservés dans l’historique sécurisé.</p>}</>}
      <button className="btn btn-red" type="submit" disabled={busy||!available||draft.reason.trim().length<5||Boolean(review&&review.refundRequiredDh>0)}>{busy?'Traitement…':review?'Enregistrer la modification':'Vérifier les modifications'}</button>
    </form>}
  </div>
}
