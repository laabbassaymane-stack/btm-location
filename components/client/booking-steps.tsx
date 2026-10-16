'use client'
import {clientDateBounds,clientMinimumStart} from './trip-time'
import {useClientClock} from './use-client-clock'
import {useSite} from '../site-provider'
import {money, type Client, type Trip} from '@/lib/rental'
import type {TranslationKey} from '@/lib/i18n'

export const wizardStages = ['wizardTrip','wizardPlaces','wizardClient','wizardReview'] as const
export const wizardErrorField = (error:TranslationKey|null) => ({errVehicle:'wizard-vehicle',errDates:'wizard-start',errPast:'wizard-start',errOrder:'wizard-end',errMinDays:'wizard-end',clientErrMaxDays:'wizard-end',clientErrClockTime:'wizard-start',clientAvailabilityError:'wizard-vehicle',errUnavailable:'wizard-vehicle',errAddress:'wizard-address',errName:'wizard-name',errPhone:'wizard-phone',errEmail:'wizard-email',errTerms:'wizard-terms'} as Record<string,string>)[error??'']

function FieldError({field,error}:{field:string;error:TranslationKey|null}){
 const {t}=useSite()
 return wizardErrorField(error)===field&&error?<span className="wizard-field-error" id={field+'-error'}>{t(error)}</span>:null
}
function errorProps(field:string,error:TranslationKey|null){return {'aria-invalid':wizardErrorField(error)===field||undefined,'aria-describedby':wizardErrorField(error)===field?field+'-error':undefined}}

export function BookingTripStep({slug,onSlug,trip,onTrip,error,availability,availabilityText,checking,availabilityGood,canRetry,onRetry}:{slug:string;onSlug:(slug:string)=>void;trip:Trip;onTrip:(trip:Trip)=>void;error:TranslationKey|null;availability:Record<string,boolean>|null;availabilityText:string;checking:boolean;availabilityGood:boolean;canRetry:boolean;onRetry:()=>void}){
 const {t,vehicles}=useSite()
 const now=useClientClock()
 return <><div className="form-grid">
  <label className="span-2" htmlFor="wizard-vehicle">{t('selectCar')}<select id="wizard-vehicle" value={slug} onChange={e=>onSlug(e.target.value)} {...errorProps('wizard-vehicle',error)}><option value="">{t('chooseCar')}</option>{vehicles.map(v=><option key={v.slug} value={v.slug}>{v.brand} {v.model} · {money(v.price)} / {t('clientPerDay')}{availability?.[v.slug]===false?' · '+t('unavailableForDates'):''}</option>)}</select><FieldError field="wizard-vehicle" error={error}/></label>
  <label htmlFor="wizard-start">{t('start')}<input id="wizard-start" type="datetime-local" min={now===null?undefined:clientMinimumStart(now)} value={trip.start} onChange={e=>onTrip({...trip,start:e.target.value})} {...errorProps('wizard-start',error)}/><FieldError field="wizard-start" error={error}/></label>
  <label htmlFor="wizard-end">{t('end')}<input id="wizard-end" type="datetime-local" value={trip.end} min={clientDateBounds(trip.start).min||undefined} max={clientDateBounds(trip.start).max||undefined} onChange={e=>onTrip({...trip,end:e.target.value})} {...errorProps('wizard-end',error)}/><FieldError field="wizard-end" error={error}/></label>
 </div><p className="muted">{t('clientDateRules')}</p><p className={`availability-note ${availabilityGood?'':'unavailable'}`} role="status">{availabilityText}</p>{!checking&&canRetry&&<button type="button" className="btn btn-ghost" onClick={onRetry}>{t('clientRetryAvailability')}</button>}</>
}

export function BookingPlacesStep({trip,onTrip,optionIds,onOptions,error}:{trip:Trip;onTrip:(trip:Trip)=>void;optionIds:string[];onOptions:(ids:string[])=>void;error:TranslationKey|null}){
 const {t,locale,content:{pickupLocations,rentalOptions}}=useSite()
 return <><div className="form-grid">
  <label htmlFor="wizard-pickup">{t('pickup')}<select id="wizard-pickup" value={trip.pickup} onChange={e=>onTrip({...trip,pickup:e.target.value})}>{pickupLocations.map(p=><option key={p.id} value={p.id}>{p.name[locale]}{p.fee?' · '+money(p.fee):''}</option>)}</select></label>
  <label htmlFor="wizard-dropoff">{t('returnPlace')}<select id="wizard-dropoff" value={trip.dropoff} onChange={e=>onTrip({...trip,dropoff:e.target.value})}>{pickupLocations.map(p=><option key={p.id} value={p.id}>{p.name[locale]}{p.fee?' · '+money(p.fee):''}</option>)}</select></label>
  {(trip.pickup==='delivery'||trip.dropoff==='delivery')&&<label className="span-2" htmlFor="wizard-address">{t('address')}<input id="wizard-address" autoComplete="street-address" value={trip.address} onChange={e=>onTrip({...trip,address:e.target.value})} {...errorProps('wizard-address',error)}/><FieldError field="wizard-address" error={error}/></label>}
 </div><fieldset className="wizard-options"><legend>{t('options')}</legend><div className="checkbox-list">{rentalOptions.map(option=><label className="check-option" key={option.id}><input type="checkbox" checked={optionIds.includes(option.id)} onChange={e=>onOptions(e.target.checked?[...optionIds,option.id]:optionIds.filter(id=>id!==option.id))}/><span><strong>{option.name[locale]}</strong><small>{money(option.price)} {option.unit==='day'?t('optionPerDay'):t('optionPerBooking')}</small></span></label>)}</div></fieldset><aside className="licence-guidance" role="note"><strong>{t('wizardLicenceTitle')}</strong><p>{t('wizardLicence')}</p></aside></>
}

export function BookingClientStep({client,onClient,airport,error}:{client:Client;onClient:(client:Client)=>void;airport:boolean;error:TranslationKey|null}){
 const {t}=useSite()
 return <><div className="form-grid">
  <label htmlFor="wizard-name">{t('fullName')}<input id="wizard-name" autoComplete="name" value={client.name} onChange={e=>onClient({...client,name:e.target.value})} {...errorProps('wizard-name',error)}/><FieldError field="wizard-name" error={error}/></label>
  <label htmlFor="wizard-phone">{t('phone')}<input id="wizard-phone" type="tel" inputMode="tel" autoComplete="tel" value={client.phone} onChange={e=>onClient({...client,phone:e.target.value})} {...errorProps('wizard-phone',error)}/><FieldError field="wizard-phone" error={error}/></label>
  <label htmlFor="wizard-email">{t('email')}<input id="wizard-email" type="email" inputMode="email" autoComplete="email" value={client.email} onChange={e=>onClient({...client,email:e.target.value})} {...errorProps('wizard-email',error)}/><FieldError field="wizard-email" error={error}/></label>
  {airport&&<label htmlFor="wizard-flight">{t('flight')}<input id="wizard-flight" autoComplete="off" value={client.flight} onChange={e=>onClient({...client,flight:e.target.value})}/></label>}
  <label className="span-2" htmlFor="wizard-comment">{t('comment')}<textarea id="wizard-comment" autoComplete="off" rows={4} value={client.comment} onChange={e=>onClient({...client,comment:e.target.value})}/></label>
 </div><p className="muted wizard-privacy">{t('wizardPrivacy')}</p></>
}

export function BookingTerms({accepted,onAccepted,error}:{accepted:boolean;onAccepted:(value:boolean)=>void;error:TranslationKey|null}){
 const {t}=useSite()
 return <><label className="terms-check" htmlFor="wizard-terms"><input id="wizard-terms" type="checkbox" checked={accepted} onChange={e=>onAccepted(e.target.checked)} {...errorProps('wizard-terms',error)}/><span>{t('wizardTerms')}</span></label><a className="wizard-conditions" href="/conditions" target="_blank" rel="noopener noreferrer">{t('conditions')}</a><FieldError field="wizard-terms" error={error}/></>
}
