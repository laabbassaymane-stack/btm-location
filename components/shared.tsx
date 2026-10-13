'use client'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Fuel, Settings2, Users, BriefcaseBusiness, MessageCircle, Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { vehicleAlt, type Vehicle } from '@/lib/site-data'
import { useSite } from './site-provider'
import { money } from '@/lib/rental'
import {clientDateBounds,validateClientTrip} from './client/trip-time'
import type { TranslationKey } from '@/lib/i18n'

const categoryKey:Record<string,TranslationKey>={Citadine:'city',Berline:'sedan',SUV:'suv',Premium:'premium',Utilitaire:'utility'}
const transmissionKey:Record<Vehicle['transmission'],TranslationKey>={Manuelle:'manual',Automatique:'automatic'}
const fuelKey:Partial<Record<Vehicle['fuel'],TranslationKey>>={Essence:'petrol',Diesel:'diesel',Hybride:'hybrid'}
export function carLabels(v:Vehicle,t:(key:TranslationKey)=>string){return {category:categoryKey[v.category]?t(categoryKey[v.category]):v.category,transmission:t(transmissionKey[v.transmission]),fuel:fuelKey[v.fuel]?t(fuelKey[v.fuel]!):v.fuel}}

export function VehicleCard({vehicle}:{vehicle:Vehicle}){const {t,locale}=useSite();const labels=carLabels(vehicle,t);return <article className="vehicle-card"><Link href={`/vehicules/${vehicle.slug}`} className="vehicle-photo"><Image src={vehicle.image} alt={vehicleAlt(vehicle,locale)} width={700} height={440} sizes="(max-width:600px) 92vw, (max-width:1024px) 44vw, 30vw" unoptimized={vehicle.image.startsWith('http')}/><span className={`photo-tag ${vehicle.category==='Premium'?'premium':''}`}>{labels.category}</span></Link><div className="vehicle-content"><div className="vehicle-heading"><div><p className="eyebrow">{vehicle.brand}</p><h3>{vehicle.model}</h3></div><div className="vehicle-price"><span>{t('from')}</span><strong>{money(vehicle.price)}</strong><small>/ {t('perDay').replace('DH/','')}</small></div></div><div className="vehicle-specs"><span><Settings2 size={16}/>{labels.transmission}</span><span><Fuel size={16}/>{labels.fuel}</span><span><Users size={16}/>{vehicle.seats}</span><span><BriefcaseBusiness size={16}/>{vehicle.luggage}</span></div><p className="micro muted">{t('availability')}</p><div className="card-actions"><Link className="btn btn-ghost" href={`/vehicules/${vehicle.slug}`}>{t('details')}</Link><Link className="btn btn-red" href={`/reservation?vehicle=${vehicle.slug}`}>{t('request')} <ArrowRight size={16}/></Link></div></div></article>}

export function SearchForm({compact=false}:{compact?:boolean}){const {locale,t,trip,setTrip,content}=useSite();const {pickupLocations}=content;const router=useRouter();const [error,setError]=useState<TranslationKey|null>(null);const minimumReturn=(value:string)=>clientDateBounds(value).min;const minReturn=minimumReturn(trip.start);function changeStart(value:string){const minimum=minimumReturn(value);setTrip({...trip,start:value,end:trip.end&&trip.end<minimum?minimum:trip.end})}function submit(e:FormEvent){e.preventDefault();const issue=validateClientTrip(trip);if(issue){setError(issue);return}setError(null);router.push('/vehicules')}
  return <form onSubmit={submit} className={`search-panel ${compact?'search-compact':''}`}><div className="search-head"><div><span className="eyebrow">{content.agency.brand}</span><h2>{t('searchTitle')}</h2></div><Search aria-hidden size={27}/></div><div className="search-grid"><label>{t('pickup')}<select value={trip.pickup} onChange={e=>setTrip({...trip,pickup:e.target.value})}>{pickupLocations.map(p=><option key={p.id} value={p.id}>{p.name[locale]}</option>)}</select></label><label>{t('start')}<input type="datetime-local" value={trip.start} onChange={e=>changeStart(e.target.value)}/></label><label>{t('end')}<input type="datetime-local" min={minReturn||undefined} max={clientDateBounds(trip.start).max||undefined} value={trip.end} onChange={e=>setTrip({...trip,end:e.target.value})}/></label><button className="btn btn-red" type="submit">{t('seeVehicles')} <ArrowRight size={17}/></button></div>{trip.pickup==='delivery'&&<label className="search-address">{t('address')}<input value={trip.address} onChange={e=>setTrip({...trip,address:e.target.value})}/></label>}{error&&<p className="form-error" role="alert">{t(error)}</p>}<p className="micro muted">{t('searchNote')}</p></form>
}

export function Faq(){const {t}=useSite();return <section className="section section-soft"><div className="container narrow"><div className="section-heading centered"><span className="eyebrow">{t('faq')}</span><h2>{t('faqTitle')}</h2></div><div className="faq-list">{([1,2,3,4,5,6,7] as const).map(n=><details key={n}><summary>{t(`faq${n}` as TranslationKey)}</summary><p>{t(`faqa${n}` as TranslationKey)}</p></details>)}</div></div></section>}

export function ContactCta(){const {t,content}=useSite();return <section className="cta-band"><div className="container cta-inner"><div><span className="eyebrow">{content.agency.brand}</span><h2>{t('ctaTitle')}</h2><p>{t('ctaText')}</p></div><div className="cta-actions"><Link className="btn btn-light" href="/vehicules">{t('seeVehicles')} <ArrowRight size={18}/></Link><a className="btn btn-outline-light" href={`https://wa.me/${content.agency.whatsapp}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={17}/>{t('whatsapp')}</a></div></div></section>}

