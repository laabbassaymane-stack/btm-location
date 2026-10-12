'use client'
import {useId,useState,type FormEvent} from 'react'
import {MIN_RENTAL_MS,validateTrip,type Trip} from '@/lib/rental'
import type {TranslationKey} from '@/lib/i18n'
import {useSite} from '../site-provider'

export function tripDatesIssue(trip:Trip){return validateTrip({...trip,pickup:'agency',dropoff:'agency',address:''})}
function minimumReturn(start:string){const date=new Date(start);if(!Number.isFinite(date.getTime()))return '';const end=new Date(date.getTime()+MIN_RENTAL_MS);return new Date(end.getTime()-end.getTimezoneOffset()*60000).toISOString().slice(0,16)}

export function TripFields({initial,action,onSubmit}:{initial:Trip;action:string;onSubmit:(trip:Trip)=>void}){
 const {locale,t}=useSite(),id=useId(),[trip,setTrip]=useState(initial),[error,setError]=useState<TranslationKey|null>(null),[adjusted,setAdjusted]=useState('')
 function start(value:string){const minimum=minimumReturn(value),changed=Boolean(trip.end&&minimum&&trip.end<minimum);setTrip({...trip,start:value,end:changed?minimum:trip.end});setAdjusted(changed?minimum:'');setError(null)}
 function submit(event:FormEvent){event.preventDefault();const issue=tripDatesIssue(trip);setError(issue);if(!issue)onSubmit(trip)}
 const dateLabel=(value:string)=>new Date(value).toLocaleString(locale==='ar'?'ar-MA':locale==='en'?'en-GB':'fr-MA',{dateStyle:'medium',timeStyle:'short'})
 return <form className="client-trip-form" onSubmit={submit} noValidate>
  <p id={id+'-help'} className="client-minimum">{t('clientMinimumDays')}</p>
  <div className="client-date-fields">
   <label>{t('start')}<input type="datetime-local" value={trip.start} aria-describedby={id+'-help'+(error?' '+id+'-error':'')} aria-invalid={error?true:undefined} onChange={event=>start(event.target.value)}/></label>
   <label>{t('end')}<input type="datetime-local" value={trip.end} min={minimumReturn(trip.start)||undefined} aria-describedby={id+'-help'+(error?' '+id+'-error':'')} aria-invalid={error?true:undefined} onChange={event=>{setTrip({...trip,end:event.target.value});setAdjusted('');setError(null)}}/></label>
  </div>
  <div role="status" aria-live="polite">{adjusted&&<p className="client-date-adjusted">{t('clientReturnAdjusted')} <bdi>{dateLabel(adjusted)}</bdi></p>}</div>
  {error&&<p id={id+'-error'} className="form-error" role="alert">{t(error)}</p>}
  <button type="submit" className="btn btn-red">{action}</button>
 </form>
}
