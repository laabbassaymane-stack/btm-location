'use client'
import Link from 'next/link'
import {useRouter} from 'next/navigation'
import type {TranslationKey} from '@/lib/i18n'
import {useSite} from '../site-provider'
import {Faq} from '../shared'
import {TripFields} from './trip-fields'
import {ClientVehicleCard} from './vehicle-card'

const categories:Record<string,TranslationKey>={Citadine:'city',Berline:'sedan',SUV:'suv',Premium:'premium',Utilitaire:'utility'}
export function ClientHomePage(){
 const {locale,t,trip,setTrip,vehicles,content}=useSite(),router=useRouter(),agency=content.agency
 return <div className="client-home">
  <section className="client-home-hero"><div className="container client-home-hero-grid">
   <div><p className="eyebrow">{t('heroEyebrow')}</p><h1>{content.copy[locale]?.heroTitle||t('clientHomeTitle')}</h1><p>{t('heroText')}</p></div>
   <div className="client-home-search"><h2>{t('searchTitle')}</h2><TripFields initial={trip} key={trip.start+trip.end} action={t('clientChooseCar')} onSubmit={next=>{setTrip(next);router.push('/vehicules')}}/><p>{t('searchNote')}</p></div>
  </div></section>
  <section className="section"><div className="container"><div className="client-section-heading"><h2>{t('featuredTitle')}</h2><Link href="/vehicules">{t('allVehicles')}</Link></div><p>{t('featuredText')}</p><div className="client-cards-grid">{vehicles.slice(0,3).map(vehicle=><ClientVehicleCard key={vehicle.slug} vehicle={vehicle}/>)}</div></div></section>
  <section className="section client-home-categories"><div className="container"><h2>{t('categoriesTitle')}</h2><div className="client-category-links">{[...new Set(vehicles.map(vehicle=>vehicle.category))].map(category=><Link key={category} href={`/vehicules?category=${encodeURIComponent(category)}`}>{categories[category]?t(categories[category]):category}</Link>)}</div></div></section>
  <section className="section"><div className="container"><details className="client-home-more"><summary>{t('clientAboutServices')}</summary><div className="client-home-info">
   <div><h2>{t('benefitsTitle')}</h2><p>{t('aboutIntro')}</p>{([1,2,3] as const).map(n=><div key={n}><h3>{t(`benefit${n}` as TranslationKey)}</h3><p>{t(`benefit${n}Text` as TranslationKey)}</p></div>)}<Link href="/a-propos">{t('about')}</Link></div>
   <div><h2>{t('stepsTitle')}</h2>{([1,2,3] as const).map(n=><div key={n}><h3>{t(`step${n}` as TranslationKey)}</h3><p>{t(`step${n}Text` as TranslationKey)}</p></div>)}<h3>{t('servicesTitle')}</h3><p>{t('servicesIntro')}</p><ul>{([1,2,3,4,5] as const).map(n=><li key={n}>{t(`service${n}` as TranslationKey)}</li>)}</ul><Link href="/services">{t('services')}</Link></div>
  </div></details></div></section>
  {content.reviews.length>0&&<section className="section"><div className="container"><h2>{t('reviews')}</h2><div className="review-grid">{content.reviews.map((review,index)=><blockquote key={index}>{review.quote[locale]}<cite>{review.name}</cite></blockquote>)}</div></div></section>}
  <Faq/>
  <section className="section"><div className="container client-home-support"><h2>{t('clientNeedHelp')}</h2><p>{t('ctaText')}</p><a href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer">{t('whatsapp')}</a><a href={`tel:+${agency.phoneE164}`}>{t('call')}</a></div></section>
 </div>
}
