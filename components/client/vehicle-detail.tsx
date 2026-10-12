'use client'
import Link from 'next/link'
import Image from 'next/image'
import {useEffect,useRef,useState} from 'react'
import {ArrowRight,ChevronRight,Fuel,Settings2,Users,BriefcaseBusiness,CarFront,ShieldCheck,MessageCircle,X} from 'lucide-react'
import {estimate,money,validateTrip} from '@/lib/rental'
import {checkAvailability} from '@/lib/payment-service'
import {vehicleAlt,type Vehicle} from '@/lib/site-data'
import {useSite} from '../site-provider'
import {carLabels} from '../shared'
import {BottomSheet} from './bottom-sheet'
import {TripFields} from './trip-fields'
import {ClientVehicleCard} from './vehicle-card'

export function ClientVehicleDetail({vehicle}:{vehicle:Vehicle}){
 const {locale,t,trip,setTrip,vehicles,content}=useSite(),{agency,rentalOptions}=content
 const labels=carLabels(vehicle,t),issue=validateTrip(trip),calc=issue?null:estimate(vehicle,trip,[],content)
 const [datesOpen,setDatesOpen]=useState(false),[imageIndex,setImageIndex]=useState(0),[retry,setRetry]=useState(0)
 const dialog=useRef<HTMLDialogElement>(null),galleryTouch=useRef<number|null>(null),gallerySwiped=useRef(false)
 const editorial=content.vehicles.find(item=>item.slug===vehicle.slug)
 const gallery=editorial?.gallery?.length?editorial.gallery:vehicle.gallery.length?vehicle.gallery:[vehicle.image]
 const image=gallery[imageIndex]||gallery[0]||vehicle.image||'/icon.svg'
 const key=JSON.stringify([vehicle.slug,trip.start,trip.end,retry])
 const [availability,setAvailability]=useState<{key:string;status:'ready'|'error';values:Record<string,boolean>}|null>(null)
 const status=issue?'unknown':availability?.key!==key?'checking':availability.status
 const values=status==='ready'?availability!.values:{},unavailable=status==='ready'&&values[vehicle.slug]===false,available=status==='ready'&&values[vehicle.slug]===true
 const unknown=status==='error'||status==='ready'&&typeof values[vehicle.slug]!=='boolean'
 useEffect(()=>{
  if(issue)return
  let active=true
  const timer=window.setTimeout(async()=>{
   try{
    const response=await checkAvailability(new Date(trip.start).toISOString(),new Date(trip.end).toISOString()),map=response.availability
    if(!map||typeof map!=='object'||Array.isArray(map)||Object.values(map).some(value=>typeof value!=='boolean'))throw new Error('Invalid availability response')
    if(active)setAvailability({key,status:'ready',values:map})
   }catch{if(active)setAvailability({key,status:'error',values:{}})}
  },300)
  return()=>{active=false;window.clearTimeout(timer)}
 },[issue,key,trip.start,trip.end])
 const date=(value:string)=>Number.isFinite(new Date(value).getTime())?new Date(value).toLocaleString(locale==='ar'?'ar-MA':locale==='en'?'en-GB':'fr-MA',{dateStyle:'medium',timeStyle:'short'}):'—'
 const similar=vehicles.filter(item=>item.slug!==vehicle.slug&&item.category===vehicle.category).slice(0,3)
 const whatsApp=t('clientVehicleWhatsappMessage').replace('{vehicle}',`${vehicle.brand} ${vehicle.model}`)
 return <div className="client-vehicle-detail">
  <div className="container client-detail-breadcrumb"><Link href="/vehicules">{t('vehicles')}</Link><ChevronRight size={16} aria-hidden="true"/><span>{vehicle.brand} {vehicle.model}</span></div>
  <div className="container">
   <header className="client-detail-heading"><div><p>{labels.category}</p><h1>{vehicle.brand} {vehicle.model}</h1></div><p className="client-detail-daily"><strong><bdi>{money(vehicle.price)}</bdi></strong> <span>{t('clientPerDay')}</span></p></header>
   <ul className="client-detail-specs">
    <li><Settings2 aria-hidden="true"/><span>{t('transmission')}<strong>{labels.transmission}</strong></span></li><li><Fuel aria-hidden="true"/><span>{t('fuel')}<strong>{labels.fuel}</strong></span></li>
    <li><Users aria-hidden="true"/><span>{t('seatCount')}<strong>{vehicle.seats}</strong></span></li><li><BriefcaseBusiness aria-hidden="true"/><span>{t('bags')}<strong>{vehicle.luggage}</strong></span></li>
    <li><CarFront aria-hidden="true"/><span>{t('doors')}<strong>{vehicle.doors}</strong></span></li><li><ShieldCheck aria-hidden="true"/><span>{t('air')}<strong>{t(vehicle.airConditioning?'yes':'clientNo')}</strong></span></li>
   </ul>
   <div className="client-detail-layout">
    <section className="client-detail-gallery" aria-label={t('gallery')}>
     <button type="button" className="client-gallery-main" onClick={()=>{if(gallerySwiped.current){gallerySwiped.current=false;return}dialog.current?.showModal()}} aria-label={t('enlarge')}
      onTouchStart={event=>{gallerySwiped.current=false;galleryTouch.current=event.changedTouches[0]?.clientX??null}}
      onTouchEnd={event=>{const start=galleryTouch.current,end=event.changedTouches[0]?.clientX;galleryTouch.current=null;if(start!==null&&end!==undefined&&Math.abs(end-start)>45&&gallery.length>1){gallerySwiped.current=true;setImageIndex(index=>(index+(end<start?1:-1)*(locale==='ar'?-1:1)+gallery.length)%gallery.length)}}}>
      <Image src={image} alt={vehicleAlt(vehicle,locale)} width={1100} height={690} sizes="(max-width:1023px) 92vw,60vw" priority unoptimized={image.startsWith('http')}/><span>{t('enlarge')}</span>
     </button>
     <div className="client-gallery-thumbs" aria-label={t('gallery')}>{gallery.map((src,index)=><button key={src+index} type="button" aria-pressed={index===imageIndex} aria-label={`${t('gallery')} ${index+1}`} onClick={()=>setImageIndex(index)}><Image src={src} alt="" width={140} height={95} sizes="96px" unoptimized={src.startsWith('http')}/></button>)}</div>
     <p className="client-photo-note">{agency.photosNote[locale]}</p><p>{vehicle.description[locale]}</p>
    </section>
    <section className="client-detail-trip" aria-label={t('clientSelectedPeriod')}>
     <h2>{t('clientSelectedPeriod')}</h2><p>{trip.start&&trip.end?<><bdi>{date(trip.start)}</bdi><span aria-hidden="true"> · </span><bdi>{date(trip.end)}</bdi></>:t('chooseDatesFirst')}</p>
     <button type="button" className="btn btn-ghost" onClick={()=>setDatesOpen(true)}>{t(unavailable?'clientChangeDates':'clientEditDates')}</button>
     <div className={`client-detail-status ${unavailable||unknown?'client-detail-warning':''}`} role="status" aria-live="polite">
      {issue?trip.start&&trip.end?t(issue):t('clientDatesUnknown'):status==='checking'?t('availabilityChecking'):unavailable?t('clientVehicleUnavailable'):available?t('clientAvailableDates'):t('clientAvailabilityError')}
      {unknown&&<button type="button" className="client-text-button" onClick={()=>setRetry(value=>value+1)}>{t('clientRetryAvailability')}</button>}
     </div>
     {calc&&<div className="client-detail-estimate"><h3>{t('clientTripEstimate')}</h3><dl><div><dt>{t('duration')}</dt><dd>{calc.days} {t('days')}</dd></div><div><dt>{t('dailyPrice')}</dt><dd><bdi>{money(calc.base)}</bdi></dd></div>{calc.discountDh>0&&<div><dt>{t('discount')}</dt><dd><bdi>−{money(calc.discountDh)}</bdi></dd></div>}<div><dt>{t('deliveryFees')}</dt><dd><bdi>{money(calc.delivery)}</bdi></dd></div><div><dt>{t('total')}</dt><dd className="client-estimate-total"><bdi>{money(calc.total)}</bdi></dd></div></dl><p>{t('estimateNote')}</p></div>}
    </section>
   </div>
   <section className="client-detail-conditions" aria-labelledby="client-vehicle-conditions"><h2 id="client-vehicle-conditions">{t('conditions')}</h2><div className="client-detail-conditions-grid"><dl><div><dt>{t('mileage')}</dt><dd>{vehicle.includedKm} {t('clientKmPerDay')}</dd></div><div><dt>{t('extraKm')}</dt><dd><bdi>{money(vehicle.extraKm)}</bdi></dd></div><div><dt>{t('insurance')}</dt><dd>{t('insuranceText')}</dd></div><div><dt>{t('specialTerms')}</dt><dd>{vehicle.conditions[locale]}</dd></div></dl><div className="client-detail-excess"><h3>{t('clientExcessTitle')}</h3><strong><bdi>{money(vehicle.deposit)}</bdi></strong><p>{t('clientExcessSeparate')}</p></div></div></section>
   {rentalOptions.length>0&&<section className="client-detail-options"><h2>{t('options')}</h2><ul>{rentalOptions.map(option=><li key={option.id}>{option.name[locale]} · {money(option.price)} {t(option.unit==='day'?'optionPerDay':'optionPerBooking')}</li>)}</ul></section>}
   <section className="client-detail-help"><h2>{t('clientNeedHelp')}</h2><a className="btn btn-ghost client-detail-whatsapp" href={`https://wa.me/${agency.whatsapp}?text=${encodeURIComponent(whatsApp)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden="true"/>{t('clientWhatsappNoBooking')}</a><p>{t('clientWhatsappInformationOnly')}</p></section>
   {similar.length>0&&<section className="client-detail-similar"><h2>{t('similar')}</h2><div className="client-cards-grid">{similar.map(item=><ClientVehicleCard key={item.slug} vehicle={item} availability={!issue&&status==='ready'&&values[item.slug]===true?'available':'unknown'}/>)}</div></section>}
  </div>
  <div className="client-detail-action-bar"><div className="container"><div><span>{t(calc?'clientTripEstimate':'clientDailyRate')}</span><strong><bdi>{money(calc?calc.total:vehicle.price)}</bdi>{!calc&&<small> {t('clientPerDay')}</small>}</strong><small id="client-reserve-note">{t('clientReserveRequest')}</small></div>{unavailable?<button className="btn btn-red" type="button" onClick={()=>setDatesOpen(true)}>{t('clientChangeDates')}</button>:<Link className="btn btn-red" href={`/reservation?vehicle=${encodeURIComponent(vehicle.slug)}`} aria-describedby="client-reserve-note">{t('clientReserve')}<ArrowRight size={18} aria-hidden="true"/></Link>}</div></div>
  <BottomSheet open={datesOpen} title={t('clientEditDates')} onClose={()=>setDatesOpen(false)}><TripFields initial={trip} action={t('clientApplyDates')} onSubmit={next=>{setTrip(next);setDatesOpen(false)}}/></BottomSheet>
  <dialog ref={dialog} className="client-gallery-dialog" aria-label={t('gallery')} onClick={event=>{if(event.target===dialog.current){const rect=event.currentTarget.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.current?.close()}}}>
   <button type="button" className="client-icon-button" aria-label={t('close')} onClick={()=>dialog.current?.close()} autoFocus><X aria-hidden="true"/></button><Image src={image} alt={vehicleAlt(vehicle,locale)} width={1100} height={690} sizes="90vw" unoptimized={image.startsWith('http')}/>
  </dialog>
 </div>
}
