'use client'
import {useEffect,useMemo,useState} from 'react'
import {useSearchParams} from 'next/navigation'
import {CalendarDays,SlidersHorizontal,X} from 'lucide-react'
import {checkAvailability} from '@/lib/payment-service'
import {money,type Trip} from '@/lib/rental'
import type {Vehicle} from '@/lib/site-data'
import type {TranslationKey} from '@/lib/i18n'
import {useSite} from '../site-provider'
import {BottomSheet} from './bottom-sheet'
import {TripFields,tripDatesIssue} from './trip-fields'
import {ClientVehicleCard} from './vehicle-card'

type Filters={category:string;budget:string;transmission:string;fuel:string;seats:string;q:string;sort:string}
const emptyFilters:Filters={category:'',budget:'',transmission:'',fuel:'',seats:'',q:'',sort:'asc'}
const filterKeys=['category','budget','transmission','fuel','seats','q'] as const
const categoryKeys:Record<string,TranslationKey>={Citadine:'city',Berline:'sedan',SUV:'suv',Premium:'premium',Utilitaire:'utility'}
const enumKeys:Record<string,TranslationKey>={Manuelle:'manual',Automatique:'automatic',Essence:'petrol',Diesel:'diesel',Hybride:'hybrid'}
function readFilters(params:URLSearchParams):Filters{
 const choice=(key:string,values:string[])=>values.includes(params.get(key)||'')?params.get(key)!:''
 return {category:(params.get('category')||'').slice(0,60),budget:choice('budget',['350','500','700','1000']),transmission:choice('transmission',['Manuelle','Automatique']),fuel:choice('fuel',['Essence','Diesel','Hybride']),seats:choice('seats',['2','4','5']),q:(params.get('q')||'').slice(0,80),sort:params.get('sort')==='desc'?'desc':'asc'}
}
function matches(vehicle:Vehicle,filters:Filters){return (!filters.category||vehicle.category===filters.category)&&(!filters.budget||vehicle.price<=Number(filters.budget))&&(!filters.transmission||vehicle.transmission===filters.transmission)&&(!filters.fuel||vehicle.fuel===filters.fuel)&&(!filters.seats||vehicle.seats>=Number(filters.seats))&&(!filters.q||`${vehicle.brand} ${vehicle.model}`.toLocaleLowerCase().includes(filters.q.trim().toLocaleLowerCase()))}

export function ClientCataloguePage(){
 const {locale,t,trip,setTrip,vehicles}=useSite(),params=useSearchParams(),serialized=params.toString()
 const filters=useMemo(()=>readFilters(new URLSearchParams(serialized)),[serialized])
 const [sheet,setSheet]=useState<'filters'|'trip'|null>(null),[draft,setDraft]=useState(filters),[retry,setRetry]=useState(0)
 const datesKey=JSON.stringify([trip.start,trip.end,retry]),issue=tripDatesIssue(trip),hasDates=Boolean(trip.start&&trip.end)
 const [availability,setAvailability]=useState<{key:string;status:'ready'|'error';values:Record<string,boolean>}|null>(null)
 const status=!hasDates?'empty':issue?'invalid':availability?.key!==datesKey?'checking':availability.status
 const values=status==='ready'?availability!.values:{}
 useEffect(()=>{
  if(!hasDates||issue)return
  let active=true
  const timer=window.setTimeout(async()=>{
   try{
    const response=await checkAvailability(new Date(trip.start).toISOString(),new Date(trip.end).toISOString()),map=response.availability
    if(!map||typeof map!=='object'||Array.isArray(map)||Object.values(map).some(value=>typeof value!=='boolean'))throw new Error('Invalid availability response')
    if(active)setAvailability({key:datesKey,status:'ready',values:map})
   }catch{if(active)setAvailability({key:datesKey,status:'error',values:{}})}
  },300)
  return()=>{active=false;window.clearTimeout(timer)}
 },[datesKey,hasDates,issue,trip.start,trip.end])
 const selected=vehicles.filter(vehicle=>matches(vehicle,filters)),shown=selected.filter(vehicle=>values[vehicle.slug]!==false).sort((a,b)=>filters.sort==='desc'?b.price-a.price:a.price-b.price)
 const draftCount=vehicles.filter(vehicle=>matches(vehicle,draft)&&values[vehicle.slug]!==false).length
 const unknown=status==='error'||status==='ready'&&selected.some(vehicle=>typeof values[vehicle.slug]!=='boolean')
 function update(next:Filters,replace=false){
  const query=new URLSearchParams()
  for(const key of filterKeys)if(next[key])query.set(key,next[key])
  if(next.sort==='desc')query.set('sort','desc')
  const url='/vehicules'+(query.size?'?'+query.toString():'')
  if(replace)window.history.replaceState(null,'',url);else window.history.pushState(null,'',url)
 }
 function applyTrip(next:Trip){setTrip(next);setSheet(null)}
 const date=(value:string)=>Number.isFinite(new Date(value).getTime())?new Date(value).toLocaleString(locale==='ar'?'ar-MA':locale==='en'?'en-GB':'fr-MA',{dateStyle:'medium',timeStyle:'short'}):'—'
 const active=filterKeys.filter(key=>filters[key])
 const label=(key:typeof filterKeys[number],value:string)=>key==='category'?(categoryKeys[value]?t(categoryKeys[value]):value):key==='budget'?`${t('budget')}: ${money(Number(value))}`:key==='seats'?`${value}+ ${t('clientSeats')}`:enumKeys[value]?t(enumKeys[value]):value
 const noAvailability=selected.length>0&&status==='ready'&&selected.every(vehicle=>values[vehicle.slug]===false)
 return <div className="client-catalogue container">
  <div className="client-catalogue-heading"><p className="eyebrow">{t('vehicles')}</p><h1>{t('clientCatalogueTitle')}</h1><p>{t('clientCatalogueIntro')}</p></div>
  <section className="client-trip-summary" aria-label={t('clientSelectedPeriod')}><div><strong>{t('clientSelectedPeriod')}</strong><p>{hasDates?<><bdi>{date(trip.start)}</bdi><span aria-hidden="true"> · </span><bdi>{date(trip.end)}</bdi></>:t('chooseDatesFirst')}</p></div><button className="btn btn-ghost" type="button" onClick={()=>setSheet('trip')}><CalendarDays size={18} aria-hidden="true"/>{t('clientEditDates')}</button></section>
  <div className={`client-catalogue-status client-status-${status}`} role="status" aria-live="polite">
   {status==='empty'?t('clientDatesUnknown'):status==='invalid'?t(issue!):status==='checking'?t('availabilityChecking'):unknown?t('clientAvailabilityError'):t('clientAvailabilityChecked')}
   {unknown&&<button type="button" className="client-text-button" onClick={()=>setRetry(value=>value+1)}>{t('clientRetryAvailability')}</button>}
  </div>
  <div className="client-catalogue-toolbar">
   <label>{t('searchModel')}<input type="search" maxLength={80} value={filters.q} onChange={event=>update({...filters,q:event.target.value},true)} placeholder={t('searchPlaceholder')}/></label>
   <button className="btn btn-dark" type="button" aria-haspopup="dialog" onClick={()=>{setDraft(filters);setSheet('filters')}}><SlidersHorizontal size={18} aria-hidden="true"/>{t('filters')} <span className="client-filter-count">{active.length}</span><span className="sr-only">{t('clientActiveFilters')}</span></button>
   <label>{t('sort')}<select value={filters.sort} onChange={event=>update({...filters,sort:event.target.value})}><option value="asc">{t('sortAsc')}</option><option value="desc">{t('sortDesc')}</option></select></label>
  </div>
  {active.length>0&&<ul className="client-active-filters" aria-label={t('clientActiveFilters')}>{active.map(key=><li key={key}><button type="button" onClick={()=>update({...filters,[key]:''})} aria-label={`${t('clientRemoveFilter')} ${label(key,filters[key])}`}><bdi>{label(key,filters[key])}</bdi><X size={16} aria-hidden="true"/></button></li>)}</ul>}
  <p className="client-result-count" role="status" aria-live="polite" aria-atomic="true"><strong>{shown.length}</strong> {t('clientVehicleResults')}</p>
  {shown.length>0?<div className="client-cards-grid">{shown.map(vehicle=><ClientVehicleCard key={vehicle.slug} vehicle={vehicle} availability={status==='ready'&&values[vehicle.slug]===true?'available':'unknown'}/>)}</div>:<div className="client-empty-state"><h2>{t(noAvailability?'clientNoAvailability':'clientNoFilterResults')}</h2><p>{t(noAvailability?'clientChangePeriod':'clientChangeFilters')}</p><button type="button" className="btn btn-red" onClick={()=>noAvailability?setSheet('trip'):update({...emptyFilters,sort:filters.sort})}>{t(noAvailability?'clientEditDates':'reset')}</button></div>}
  <BottomSheet open={sheet==='trip'} title={t('clientEditDates')} onClose={()=>setSheet(null)}><TripFields initial={trip} action={t('clientApplyDates')} onSubmit={applyTrip}/></BottomSheet>
  <BottomSheet open={sheet==='filters'} title={t('filters')} onClose={()=>setSheet(null)}>
   <div className="client-filter-fields">
    <label>{t('category')}<select value={draft.category} onChange={event=>setDraft({...draft,category:event.target.value})}><option value="">{t('all')}</option>{[...new Set(vehicles.map(vehicle=>vehicle.category))].map(category=><option key={category} value={category}>{categoryKeys[category]?t(categoryKeys[category]):category}</option>)}</select></label>
    <label>{t('budget')}<select value={draft.budget} onChange={event=>setDraft({...draft,budget:event.target.value})}><option value="">{t('all')}</option>{[350,500,700,1000].map(value=><option key={value} value={value}>{money(value)}</option>)}</select></label>
    <label>{t('transmission')}<select value={draft.transmission} onChange={event=>setDraft({...draft,transmission:event.target.value})}><option value="">{t('all')}</option>{['Manuelle','Automatique'].map(value=><option key={value} value={value}>{t(enumKeys[value])}</option>)}</select></label>
    <label>{t('fuel')}<select value={draft.fuel} onChange={event=>setDraft({...draft,fuel:event.target.value})}><option value="">{t('all')}</option>{['Essence','Diesel','Hybride'].map(value=><option key={value} value={value}>{t(enumKeys[value])}</option>)}</select></label>
    <label>{t('seats')}<select value={draft.seats} onChange={event=>setDraft({...draft,seats:event.target.value})}><option value="">{t('all')}</option>{[2,4,5].map(value=><option key={value} value={value}>{value}+</option>)}</select></label>
   </div>
   <div className="client-sheet-actions"><button className="btn btn-ghost" type="button" onClick={()=>setDraft({...emptyFilters,sort:draft.sort})}>{t('reset')}</button><button className="btn btn-red" type="button" onClick={()=>{update(draft);setSheet(null)}}>{t('clientSeeVehicles')} {draftCount} {t('clientVehiclesUnit')}</button></div>
  </BottomSheet>
 </div>
}
