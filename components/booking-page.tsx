'use client'
import Link from 'next/link'
import Image from 'next/image'
import {BottomSheet} from './client/bottom-sheet'
import {BookingTripStep,BookingPlacesStep,BookingClientStep,BookingTerms,wizardStages,wizardErrorField} from './client/booking-steps'
import {useBookingLeaveGuard,useBookingKeyboard} from './client/booking-behavior'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useContentReveal, revealContent } from '@/lib/use-content-reveal'
import { ArrowLeft, ArrowRight, Check, Copy, MessageCircle, ShieldCheck } from 'lucide-react'
import { vehicleAlt, vehicleSlugAliases } from '@/lib/site-data'
import { estimate, initialClient, MIN_RENTAL_MS, money, validateClient, validateTrip, type Client } from '@/lib/rental'
import { agencyPaymentResult, checkAvailability, checkoutMethodEnabled, createReservation, type CheckoutMethod, type PaymentResult, type ReservationCheckout } from '@/lib/payment-service'
import { useSite } from './site-provider'
import { PageIntro } from './public-pages'
import type { TranslationKey } from '@/lib/i18n'
export function BookingPage({vehicleSlug}:{vehicleSlug?:string}) {
  const {locale,t,trip,setTrip,vehicles,content}=useSite()
  const {agency,pickupLocations}=content
  const requestedSlug=vehicleSlug?vehicleSlugAliases[vehicleSlug]??vehicleSlug:''
  const [slug,setSlug]=useState(vehicles.some(v=>v.slug===requestedSlug)?requestedSlug:'')
  const [step,setStep]=useState(0)
  const panel=useContentReveal()
  const previousStep=useRef(step)
  const [client,setClient]=useState<Client>(initialClient)
  const [optionIds,setOptionIds]=useState<string[]>([])
  const [error,setError]=useState<TranslationKey|null>(null)
  useEffect(()=>{if(previousStep.current!==step){previousStep.current=step;if(!error)panel.reveal()}},[step,error,panel.reveal])
  const [notice,setNotice]=useState<TranslationKey|null>(null)
  const [mode]=useState<'deposit'|'full'>(agency.payment.mode)
  const [accepted,setAccepted]=useState(false)
  const checkoutMethod:CheckoutMethod='pay_later'
  const [availability,setAvailability]=useState<Record<string,boolean>|null>(null)
  const [checkingAvailability,setCheckingAvailability]=useState(false)
  const [availabilityRetry,setAvailabilityRetry]=useState(0)
  const [priceOpen,setPriceOpen]=useState(false)
  const submitLock=useRef(false)
  const keyboardOpen=useBookingKeyboard()
  const [processing,setProcessing]=useState(false)
  const [result,setResult]=useState<PaymentResult|null>(null)
  const [checkout,setCheckout]=useState<ReservationCheckout|null>(null)
  const [apiError,setApiError]=useState('')
  const checkoutFingerprint=JSON.stringify({slug,trip,optionIds:[...optionIds].sort(),client,mode,checkoutMethod})
  const vehicle=vehicles.find(v=>v.slug===slug)
  useEffect(()=>{if(requestedSlug&&vehicles.some(v=>v.slug===requestedSlug)&&!slug)setSlug(requestedSlug)},[requestedSlug,slug,vehicles])
  const calc=useMemo(()=>vehicle?estimate(vehicle,trip,optionIds,content):null,[vehicle,trip,optionIds,content])
  const locationName=(id:string)=>pickupLocations.find(p=>p.id===id)?.name[locale]??id
  const dateFormat=(value:string)=>value?new Date(value).toLocaleString(locale==='ar'?'ar-MA':locale==='en'?'en-GB':'fr-MA',{dateStyle:'medium',timeStyle:'short'}):'—'
  const dateIssue=validateTrip({...trip,pickup:'agency',dropoff:'agency',address:''})
  useEffect(()=>{setCheckout(null);setResult(null);setAccepted(false);setError(null);setApiError('')},[checkoutFingerprint])
  const dirty=step<4&&Object.values(client).some(value=>value.trim())
  useBookingLeaveGuard(dirty,t('wizardLeave'))
  useEffect(()=>{
    if(error){const frame=requestAnimationFrame(()=>revealContent(document.getElementById(wizardErrorField(error))));return()=>cancelAnimationFrame(frame)}
  },[error,step])
  useEffect(()=>{
    setAvailability(null)
    setCheckingAvailability(false)
    const start=new Date(trip.start)
    const end=new Date(trip.end)
    if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end.getTime()-start.getTime()<MIN_RENTAL_MS){setAvailability(null);return}
    setCheckingAvailability(true)
    const controller=new AbortController()
    const timer=window.setTimeout(async()=>{
      setCheckingAvailability(true)
      try{const result=await checkAvailability(start.toISOString(),end.toISOString());if(!controller.signal.aborted)setAvailability(result.availability)}
      catch{if(!controller.signal.aborted)setAvailability(null)}
      finally{if(!controller.signal.aborted)setCheckingAvailability(false)}
    },300)
    return()=>{controller.abort();window.clearTimeout(timer)}
  },[trip.start,trip.end,availabilityRetry])
  const summary=()=>{if(!vehicle||!calc)return '';return [`${agency.brand} — ${t('recap')}`,`${t('selectCar')}: ${vehicle.brand} ${vehicle.model}`,`${t('start')}: ${dateFormat(trip.start)} — ${locationName(trip.pickup)}`,`${t('end')}: ${dateFormat(trip.end)} — ${locationName(trip.dropoff)}`,trip.address?`${t('address')}: ${trip.address}`:'',`${t('duration')}: ${calc.days} ${t('days')}`,`${t('dailyPrice')}: ${calc.days} × ${money(vehicle.price)} = ${money(calc.base)}`,calc.discountDh>0?`${t('discount')}: -${money(calc.discountDh)} (${calc.discountPercent}%)`:'',...calc.options.map(o=>`${o.name[locale]}: ${money(o.total)}`),`${t('deliveryFees')}: ${money(calc.delivery)}`,`${t('total')}: ${money(calc.total)}`,`${t('clientExcessTitle')}: ${money(calc.deposit)} (${t('clientExcessSeparate')})`,`${t('fullName')}: ${client.name}`,`${t('phone')}: ${client.phone}`,client.email?`${t('email')}: ${client.email}`:'',client.flight?`${t('flight')}: ${client.flight}`:'',client.comment?`${t('comment')}: ${client.comment}`:'',t('estimateNote'),t('availability')].filter(Boolean).join('\n')}
  function reject(issue:TranslationKey,target:number){setError(issue);setStep(target);requestAnimationFrame(()=>revealContent(document.getElementById(wizardErrorField(issue))))}
  function next(){
    let issue:TranslationKey|null=null
    if(step===0){if(!vehicle)issue='errVehicle';else if(availability?.[vehicle.slug]===false)issue='errUnavailable';else issue=validateTrip({...trip,pickup:'agency',dropoff:'agency',address:''})}
    if(step===1)issue=validateTrip(trip)
    if(step===2)issue=validateClient(client)
    if(issue){reject(issue,step===1&&issue!=='errAddress'?0:step);return}
    setError(null);setStep(step+1)
  }
  function edit(target:number){setError(null);setApiError('');setStep(target)}
  function back(){edit(Math.max(0,step-1))}
  async function copy(){try{await navigator.clipboard.writeText(summary());setNotice('copied')}catch{setNotice('errCopy')}}
  function sendWhatsApp(){if(!agency.whatsapp){void copy();return}const url=`https://wa.me/${agency.whatsapp}?text=${encodeURIComponent(summary())}`;window.open(url,'_blank','noopener,noreferrer')}
  async function pay(){
    if(submitLock.current)return
    if(!vehicle){reject('errVehicle',0);return}
    const tripIssue=validateTrip(trip),clientIssue=validateClient(client)
    if(tripIssue){reject(tripIssue,tripIssue==='errAddress'?1:0);return}
    if(availability?.[vehicle.slug]===false){reject('errUnavailable',0);return}
    if(clientIssue){reject(clientIssue,2);return}
    if(!checkoutMethodEnabled(checkoutMethod)){setApiError(t('onlineUnavailable'));return}
    if(!accepted){reject('errTerms',3);return}
    submitLock.current=true;setError(null);setApiError('');setProcessing(true)
    try{
      let current=checkout
      if(!current||current.checkoutMethod!==checkoutMethod){
        current=await createReservation({vehicleSlug:vehicle.slug,pickupAt:new Date(trip.start).toISOString(),returnAt:new Date(trip.end).toISOString(),pickupLocation:trip.pickup,returnLocation:trip.dropoff,deliveryAddress:trip.address,flightNumber:client.flight,locale,optionIds,paymentMode:mode,checkoutMethod,termsAccepted:true,customer:{name:client.name,phone:client.phone,email:client.email,message:client.comment}})
        setCheckout(current)
      }
      setResult(agencyPaymentResult(current));setStep(4)
    }catch(cause){setApiError(cause instanceof Error?cause.message:t('wizardFailure'))}
    finally{submitLock.current=false;setProcessing(false)}
  }
  const availabilityText=dateIssue?t(dateIssue):checkingAvailability?t('availabilityChecking'):slug&&availability?.[slug]===true?t('clientAvailableDates'):slug&&availability?.[slug]===false?t('unavailableForDates'):t('clientAvailabilityError')
  const stageTitle=step<4?t(wizardStages[step]):t('stageResult')
  return <><PageIntro eyebrow={t('request')} title={t('bookingTitle')} text={t('wizardIntro')}/><div className={`container booking-wrap booking-wizard ${keyboardOpen?'wizard-keyboard-open':''}`}>
    {step<4&&<><p className="wizard-progress" role="status" aria-live="polite">{t('wizardProgress').replace('{step}',String(step+1))}</p><ol className="booking-steps">{wizardStages.map((key,i)=><li key={key} className={i===step?'current':i<step?'done':''} aria-current={i===step?'step':undefined}><span aria-hidden="true">{i<step?<Check size={17}/>:i+1}</span><small>{t(key)}</small></li>)}</ol></>}
    <div className="booking-layout"><div className="booking-main"><div className="booking-panel" ref={panel.ref} tabIndex={-1} role="region" aria-label={stageTitle} aria-busy={processing}>
      <div className="panel-title"><h2>{stageTitle}</h2></div>
      <fieldset className="wizard-controls" disabled={processing}>
      {step===0&&<BookingTripStep slug={slug} onSlug={setSlug} trip={trip} onTrip={setTrip} error={error} availability={availability} availabilityText={availabilityText} checking={checkingAvailability} onRetry={()=>setAvailabilityRetry(value=>value+1)}/>}
      {step===1&&<BookingPlacesStep trip={trip} onTrip={setTrip} optionIds={optionIds} onOptions={setOptionIds} error={error}/>}
      {step===2&&<BookingClientStep client={client} onClient={setClient} airport={trip.pickup==='airport'||trip.dropoff==='airport'} error={error}/>}
      {step===3&&<><div className="wizard-edit-links">{wizardStages.slice(0,3).map((key,i)=><button className="btn btn-ghost" type="button" key={key} onClick={()=>edit(i)}>{t('wizardEdit')} · {t(key)}</button>)}</div><Recap/><ClientRecap/><p className="wizard-payment-note"><ShieldCheck size={20} aria-hidden="true"/>{t('wizardAgencyPayment')}</p><BookingTerms accepted={accepted} onAccepted={setAccepted} error={error}/><SecondaryActions/></>}
      {step===4&&result&&<><div className="result-box result-pending"><span className="result-icon"><ShieldCheck size={30} aria-hidden="true"/></span><strong>{t('wizardSent')}</strong></div><div className="status-grid"><div><span>{t('paymentStatus')}</span><strong>{t('noPaymentRecorded')}</strong></div><div><span>{t('wizardReference')}</span><strong><bdi>{result.reference}</bdi></strong></div></div><Recap/><p>{t('payAtAgencyNextSteps')}</p><p>{t('wizardContractLater')}</p><SecondaryActions/><div className="contact-confirm"><a href={`tel:+${agency.phoneE164}`}>{agency.phoneDisplay}</a><a href={agency.mapsUrl} target="_blank" rel="noopener noreferrer">{agency.city} · {t('map')}</a></div></>}
      {error&&<p className="form-error" role="alert">{t(error)}</p>}{apiError&&<p className="form-error" role="alert">{apiError}</p>}{notice&&<p className="form-notice" role="status">{t(notice)}</p>}
      {step<4&&<div className="form-actions">{step>0?<button type="button" className="btn btn-ghost" onClick={back}><ArrowLeft size={17} aria-hidden="true"/>{t('back')}</button>:<Link className="btn btn-ghost" href="/vehicules"><ArrowLeft size={17} aria-hidden="true"/>{t('vehicles')}</Link>}{step<3?<button className="btn btn-red" type="button" disabled={step===0&&checkingAvailability} onClick={next}>{t('next')} <ArrowRight size={17} aria-hidden="true"/></button>:<button className="btn btn-red" type="button" disabled={processing||checkingAvailability} onClick={pay}>{processing?t('wizardSending'):t('submitRequest')} <ArrowRight size={17} aria-hidden="true"/></button>}</div>}
      </fieldset>
    </div></div><aside className="booking-side"><div className="booking-side-card">{vehicle&&<Image src={vehicle.image} alt={vehicleAlt(vehicle,locale)} width={600} height={350} sizes="350px" unoptimized={vehicle.image.startsWith('http')}/>}<h3>{vehicle?`${vehicle.brand} ${vehicle.model}`:t('chooseCar')}</h3><PriceLines/></div></aside></div>
    <div className="wizard-price-bar"><div><span>{!dateIssue&&calc?t('clientTripEstimate'):t('clientDailyRate')}</span><strong>{vehicle?money(!dateIssue&&calc?calc.total:vehicle.price):'—'}</strong>{!dateIssue&&calc&&<small>{calc.days} {t('days')}</small>}</div><button className="btn btn-ghost" type="button" onClick={()=>setPriceOpen(true)}>{t('wizardPriceDetails')}</button></div>
    <BottomSheet open={priceOpen} title={t('wizardPriceDetails')} onClose={()=>setPriceOpen(false)}><div className="wizard-price-sheet"><PriceLines/></div></BottomSheet>
  </div></>

  function SecondaryActions(){return <><div className="booking-alt"><button className="btn btn-ghost" type="button" onClick={sendWhatsApp}><MessageCircle size={17} aria-hidden="true"/>{agency.whatsapp?t('clientWhatsappNoBooking'):t('copyRecap')}</button><button className="btn btn-ghost" type="button" onClick={copy}><Copy size={16} aria-hidden="true"/>{t('copyRecap')}</button></div><p className="muted">{t('clientWhatsappInformationOnly')}</p></>}
  function ClientRecap(){return <section className="review-contact"><h3>{t('wizardClient')}</h3><dl>{([['fullName',client.name],['phone',client.phone],['email',client.email],['flight',client.flight],['comment',client.comment]] as const).filter(([,value])=>value).map(([key,value])=><div key={key}><dt>{t(key)}</dt><dd>{value}</dd></div>)}</dl></section>}
  function PriceLines(){return <>{calc&&!dateIssue&&<><div><span>{t('duration')}</span><strong>{calc.days} {t('days')}</strong></div><div><span>{t('dailyPrice')}</span><strong>{money(calc.base)}</strong></div>{calc.discountDh>0&&<div><span>{t('discount')}</span><strong>-{money(calc.discountDh)} ({calc.discountPercent}%)</strong></div>}<div><span>{t('optionFees')}</span><strong>{money(calc.optionsTotal)}</strong></div><div><span>{t('deliveryFees')}</span><strong>{money(calc.delivery)}</strong></div><div className="side-total"><span>{t('clientTripEstimate')}</span><strong>{money(calc.total)}</strong></div></>}{vehicle&&<div className="wizard-excess"><span>{t('clientExcessTitle')}</span><strong>{money(vehicle.deposit)}</strong></div>}<p className="muted">{t('clientExcessSeparate')}</p><p className="muted">{t('estimateNote')}</p></>}

  function Recap(){if(!vehicle||!calc)return null;return <div className="recap-lines"><div><span>{t('selectCar')}</span><strong>{vehicle.brand} {vehicle.model}</strong></div><div><span>{t('start')}</span><strong>{dateFormat(trip.start)} · {locationName(trip.pickup)}</strong></div><div><span>{t('end')}</span><strong>{dateFormat(trip.end)} · {locationName(trip.dropoff)}</strong></div>{trip.address&&<div><span>{t('address')}</span><strong>{trip.address}</strong></div>}<div><span>{t('duration')}</span><strong>{calc.days} {t('days')}</strong></div><div><span>{t('dailyPrice')}</span><strong><bdi dir="ltr">{calc.days} × {money(vehicle.price)} = {money(calc.base)}</bdi></strong></div>{calc.discountDh>0&&<div><span>{t('discount')}</span><strong>-{money(calc.discountDh)} ({calc.discountPercent}%)</strong></div>}{calc.options.map(o=><div key={o.id}><span>{o.name[locale]} ({o.unit==='day'?t('optionPerDay'):t('optionPerBooking')})</span><strong>{money(o.total)}</strong></div>)}<div><span>{t('deliveryFees')}</span><strong>{money(calc.delivery)}</strong></div><div className="recap-total"><span>{t('clientTripEstimate')}</span><strong>{money(calc.total)}</strong></div><div className="recap-deposit"><span>{t('clientExcessTitle')}</span><strong>{money(calc.deposit)}</strong></div><p className="micro muted">{t('clientExcessSeparate')} {t('estimateNote')}</p></div>}
}






