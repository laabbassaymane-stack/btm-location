'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { adminClient } from '@/lib/admin-client'
import { casablancaTimeToIso, staffBookingPeriod } from '@/lib/casablanca-time'
import type { StaffBookingConfig, StaffBookingInput, StaffBookingQuote } from '@/lib/staff-booking'
import { moneyDh } from '@/lib/admin-types'
import { AdminMessage, useAdmin } from './admin-shell'
import { ReservationFormHelp } from './admin-onboarding'

type Draft = Omit<StaffBookingInput,'pickupAt'|'returnAt'> & { pickupAt:string; returnAt:string }
const empty:Draft = { requestKey:'',channel:'phone',initialStatus:'requested',customerId:'',customer:{name:'',phone:'',email:''},vehicleId:'',
  pickupAt:'',returnAt:'',pickupLocation:'agency',returnLocation:'agency',deliveryAddress:'',flightNumber:'',optionIds:[],paymentMode:'deposit',notes:'' }

export function AdminReservationCreate({ onCancel,onCreated }: { onCancel:()=>void; onCreated:(id:string,reference:string)=>Promise<void> }) {
  const { user } = useAdmin()
  const [config,setConfig] = useState<StaffBookingConfig|null>(null)
  const [draft,setDraft] = useState<Draft>(empty)
  const [quote,setQuote] = useState<StaffBookingQuote|null>(null)
  const [availability,setAvailability] = useState<{key:string; vehicles:Record<string,boolean>}|null>(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [availabilityError,setAvailabilityError] = useState('')
  useEffect(() => {
    let disposed=false
    void adminClient.reservationConfig().then(value => {
      if(disposed)return
      setConfig(value); setDraft({...empty,requestKey:crypto.randomUUID(),paymentMode:value.payment.mode})
    }).catch(cause => { if(!disposed)setError(cause instanceof Error?cause.message:'Chargement impossible.') })
    return () => { disposed=true }
  },[])
  const dateKey=`${draft.pickupAt}/${draft.returnAt}`
  const period=staffBookingPeriod(draft.pickupAt,draft.returnAt)
  useEffect(() => {
    setAvailabilityError('')
    const currentPeriod=staffBookingPeriod(draft.pickupAt,draft.returnAt)
    if(!currentPeriod.valid||!currentPeriod.start||!currentPeriod.end)return
    const {start,end}=currentPeriod
    const controller=new AbortController()
    const timer=window.setTimeout(() => {
      void fetch(`/api/availability?${new URLSearchParams({pickupAt:start,returnAt:end})}`,{cache:'no-store',signal:controller.signal})
        .then(async response => { const body=await response.json(); if(!response.ok)throw new Error(body.message);return body })
        .then(body => { if(!controller.signal.aborted)setAvailability({key:dateKey,vehicles:body.availability}) })
        .catch(cause => { if(!controller.signal.aborted)setAvailabilityError(cause instanceof Error?cause.message:'Disponibilité indisponible.') })
    },300)
    return () => { controller.abort();window.clearTimeout(timer) }
  },[draft.pickupAt,draft.returnAt,dateKey])
  function update(patch:Partial<Draft>) { setDraft(current=>({...current,...patch,requestKey:crypto.randomUUID()}));setQuote(null);setError('') }
  const selected=config?.vehicles.find(vehicle=>vehicle.id===draft.vehicleId)
  const checked=period.valid&&availability?.key===dateKey
  const available=Boolean(checked && selected && availability?.vehicles[selected.slug])
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('')
    if(!period.valid){setError(period.message||'Renseignez les dates de départ et de retour.');return}
    if(!available){setError('Choisissez un véhicule disponible pour ces dates.');return}
    let input:StaffBookingInput
    try { input={...draft,pickupAt:casablancaTimeToIso(draft.pickupAt),returnAt:casablancaTimeToIso(draft.returnAt)} }
    catch(cause){setError(cause instanceof Error?cause.message:'Date invalide.');return}
    setBusy(true)
    try {
      if(!quote) { const result=await adminClient.quoteReservation(input);setQuote(result.quote) }
      else {
        const result=await adminClient.createReservation(input,quote)
        await onCreated(result.id,result.reference)
      }
    } catch(cause){setError(cause instanceof Error?cause.message:'Enregistrement impossible.');if(cause instanceof Error && /tarif|récapitulatif/.test(cause.message))setQuote(null)}
    finally { setBusy(false) }
  }
  return <div className="cb-panel cb-detail">
    <div className="cb-panel-head"><div><span className="cb-eyebrow">NOUVEAU DOSSIER</span><h2>Créer une réservation</h2></div><button type="button" className="cb-row-action" disabled={busy} onClick={onCancel}>Fermer</button></div>
    {error&&<AdminMessage>{error}</AdminMessage>}
    {!config?<p role="status">{error?'Fermez puis rouvrez le formulaire pour réessayer.':'Chargement du formulaire…'}</p>:<form className="cb-form" onSubmit={submit}>
      <ReservationFormHelp user={user}/>
      <fieldset disabled={busy} data-tour="booking-client"><legend>Client et origine</legend><div className="cb-form-grid">
        <label data-tour="booking-origin">Origine<select value={draft.channel} onChange={event=>update({channel:event.target.value as Draft['channel']})}><option value="phone">Téléphone</option><option value="in_person">À l’agence</option></select></label>
        <label data-tour="booking-customer">Client<select value={draft.customerId} onChange={event=>{const customer=config.customers.find(item=>item.id===event.target.value);update({customerId:event.target.value,customer:customer?{name:customer.full_name,phone:customer.phone,email:customer.email??''}:{name:'',phone:'',email:''}})}}><option value="">Nouveau client</option>{config.customers.map(customer=><option key={customer.id} value={customer.id}>{customer.full_name} · {customer.phone}</option>)}</select></label>
        <label data-tour="booking-name">Nom complet<input required minLength={2} maxLength={120} readOnly={Boolean(draft.customerId)} value={draft.customer.name} onChange={event=>update({customer:{...draft.customer,name:event.target.value}})}/></label>
        <label data-tour="booking-phone">Téléphone<input required type="tel" maxLength={30} readOnly={Boolean(draft.customerId)} value={draft.customer.phone} onChange={event=>update({customer:{...draft.customer,phone:event.target.value}})}/></label>
        <label>Email (facultatif)<input type="email" maxLength={254} readOnly={Boolean(draft.customerId)} value={draft.customer.email} onChange={event=>update({customer:{...draft.customer,email:event.target.value}})}/></label>
      </div></fieldset>
      <fieldset disabled={busy}><legend>Dates, lieux et véhicule</legend><p className="cb-help">Heure de Casablanca · Minimum 3 jours complets, maximum 90 jours.</p><div className="cb-form-grid">
        <label data-tour="booking-dates">Départ<input required type="datetime-local" value={draft.pickupAt} onChange={event=>update({pickupAt:event.target.value})}/></label>
        <label data-tour="booking-return">Retour<input required type="datetime-local" value={draft.returnAt} onChange={event=>update({returnAt:event.target.value})}/></label>
        <label data-tour="booking-pickup">Prise en charge<select value={draft.pickupLocation} onChange={event=>update({pickupLocation:event.target.value})}>{config.pickupLocations.map(place=><option key={place.id} value={place.id}>{place.name.fr}</option>)}</select></label>
        <label data-tour="booking-dropoff">Restitution<select value={draft.returnLocation} onChange={event=>update({returnLocation:event.target.value})}>{config.pickupLocations.map(place=><option key={place.id} value={place.id}>{place.name.fr}</option>)}</select></label>
        <label data-tour="booking-vehicle">Véhicule<select required value={draft.vehicleId} onChange={event=>update({vehicleId:event.target.value})}><option value="">Choisir un véhicule</option>{config.vehicles.map(vehicle=><option key={vehicle.id} value={vehicle.id} disabled={Boolean(checked&&!availability?.vehicles[vehicle.slug])}>{vehicle.brand} {vehicle.model} · {vehicle.registration_number}{checked&&!availability?.vehicles[vehicle.slug]?' · Indisponible':''}</option>)}</select></label>
        {[draft.pickupLocation,draft.returnLocation].includes('delivery')&&<label>Adresse de livraison<input required maxLength={500} value={draft.deliveryAddress} onChange={event=>update({deliveryAddress:event.target.value})}/></label>}
        {[draft.pickupLocation,draft.returnLocation].includes('airport')&&<label>Numéro de vol (facultatif)<input maxLength={100} value={draft.flightNumber} onChange={event=>update({flightNumber:event.target.value})}/></label>}
      </div>{period.message&&<AdminMessage>{period.message}</AdminMessage>}<p className="cb-help" role="status">{!period.valid?'La disponibilité sera vérifiée après saisie d’une période valide.':availabilityError||(!checked?'Vérification de la disponibilité…':selected?(available?'Véhicule disponible — recontrôlé à l’enregistrement.':'Ce véhicule est indisponible pour ces dates.'):'Disponibilité vérifiée : choisissez un véhicule.')}</p></fieldset>
      <fieldset disabled={busy}><legend>Options et règlement</legend>{config.rentalOptions.map(option=><label className="cb-checkline" key={option.id}><input type="checkbox" checked={draft.optionIds.includes(option.id)} onChange={event=>update({optionIds:event.target.checked?[...draft.optionIds,option.id]:draft.optionIds.filter(id=>id!==option.id)})}/>{option.name.fr} · {moneyDh(option.price)} / {option.unit==='day'?'jour':'réservation'}</label>)}<div className="cb-form-grid">
        <label data-tour="booking-payment">Montant prévu<select value={draft.paymentMode} onChange={event=>update({paymentMode:event.target.value as Draft['paymentMode']})}>{config.payment.allowedModes.map(mode=><option key={mode} value={mode}>{mode==='deposit'?`Acompte (${config.payment.depositPercent} %)`:'Totalité'}</option>)}</select></label>
        <label data-tour="booking-status">Enregistrer comme<select value={draft.initialStatus} onChange={event=>update({initialStatus:event.target.value as Draft['initialStatus']})}><option value="requested">Demande — ne bloque pas le véhicule</option><option value="confirmed">Confirmée — bloque ces dates</option></select></label>
        <label data-tour="booking-note">Note interne (facultative)<textarea maxLength={2000} value={draft.notes} onChange={event=>update({notes:event.target.value})}/></label>
      </div><p className="cb-help">Paiement à l’agence / plus tard. Aucun encaissement n’est enregistré ici. Utilisez Paiements pour un montant réellement reçu. Le paiement en ligne ne peut pas être déclaré réussi par le personnel.</p></fieldset>
      {quote&&<div className="cb-detail-grid" aria-label="Récapitulatif du prix"><div><small>Durée</small><strong>{quote.days} jours</strong></div><div><small>Location avant réduction</small><strong>{moneyDh(quote.baseAmountDh)}</strong></div><div><small>Réduction</small><strong>{moneyDh(quote.discountDh)}</strong></div><div><small>Options</small><strong>{moneyDh(quote.optionsTotalDh)}</strong></div><div><small>Frais de lieux</small><strong>{moneyDh(quote.deliveryFeeDh)}</strong></div><div><small>Total</small><strong>{moneyDh(quote.totalAmountDh)}</strong></div><div><small>Montant prévu à encaisser</small><strong>{moneyDh(quote.requiredAdvanceDh)}</strong></div><div><small>Franchise assurance séparée</small><strong>{moneyDh(quote.securityDepositDh)}</strong></div></div>}
      <div className="cb-panel-head" data-tour="booking-review"><button className="cb-button cb-button-primary" type="submit" disabled={busy||!available}>{busy?'Traitement…':quote?(draft.initialStatus==='confirmed'?'Créer et confirmer':'Créer la demande'):'Vérifier le récapitulatif'}</button><button className="cb-row-action" type="button" disabled={busy} onClick={onCancel}>Annuler</button></div>
    </form>}
  </div>
}
