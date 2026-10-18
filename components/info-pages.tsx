'use client'
import Link from 'next/link'
import { ArrowRight, CarFront, Clock3, Camera, MapPin, MessageCircle, Phone, ShieldCheck } from 'lucide-react'
import { useSite } from './site-provider'
import { ContactCta, Faq } from './shared'
import { PageIntro } from './public-pages'
import type { TranslationKey } from '@/lib/i18n'
import {rentalConditionsIntro} from '@/lib/rental-conditions'
import {RentalConditions} from './rental-conditions'

export function ServicesPage(){const {t}=useSite();const icons=[Clock3,MapPin,CarFront,ShieldCheck,Phone];return <><PageIntro eyebrow={t('services')} title={t('servicesTitle')} text={t('servicesIntro')}/><section className="section"><div className="container service-grid">{[1,2,3,4,5].map((n,i)=>{const Icon=icons[i];return <article className="service-card" key={n}><span className="icon-box"><Icon/></span><span className="service-index">0{n}</span><h2>{t(`service${n}` as TranslationKey)}</h2><p>{t(`service${n}Text` as TranslationKey)}</p><Link className="text-link" href="/contact">{t('contact')} <ArrowRight size={17}/></Link></article>})}</div></section><Faq/><ContactCta/></>}

export function AboutPage(){const {t,locale,content}=useSite();return <><PageIntro eyebrow={t('about')} title={t('aboutTitle')} text={t('aboutIntro')}/><section className="section"><div className="container about-grid"><div className="about-logo"><img src={content.agency.aboutImageUrl} alt={content.agency.brand}/></div><div><span className="eyebrow">{content.agency.brand} · {content.agency.city}</span><h2>{t('aboutPromise')}</h2><p className="lead">{t('aboutPromiseText')}</p><p>{t('photoPlaceholder')}</p><Link className="btn btn-red" href="/vehicules">{t('seeVehicles')} <ArrowRight size={17}/></Link></div></div></section><ContactCta/></>}

export function ContactPage(){
 const {locale,t,content}=useSite(),agency=content.agency
 return <><PageIntro eyebrow={t('contact')} title={t('contactTitle')} text={t('contactIntro')}/>
  <section className="section"><div className="container contact-grid">
   <div className="contact-panel"><h2>{t('contact')}</h2>
    <a className="contact-row" href={`tel:+${agency.phoneE164}`}><Phone aria-hidden="true"/><span><small>{t('call')}</small><strong>{agency.phoneDisplay}</strong></span><ArrowRight aria-hidden="true"/></a>
    <a className="contact-row" href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden="true"/><span><small>WhatsApp</small><strong>{agency.phoneDisplay}</strong></span><ArrowRight aria-hidden="true"/></a>
    <a className="contact-row" href={agency.instagram} target="_blank" rel="noopener noreferrer"><Camera aria-hidden="true"/><span><strong>{t('instagram')}</strong></span><ArrowRight aria-hidden="true"/></a>
    <div className="contact-row static"><Clock3 aria-hidden="true"/><span><small>{t('hours')}</small><strong>{agency.hours[locale]}</strong></span></div>
   </div>
   <div className="contact-panel map-panel"><span className="map-pin"><MapPin size={36} aria-hidden="true"/></span><h2>{t('contactAddress')}</h2><p>{agency.address}</p><p className="muted">{t('mapPlaceholder')}</p><a className="btn btn-red" href={agency.mapsUrl} target="_blank" rel="noopener noreferrer">{t('route')} <ArrowRight size={17} aria-hidden="true"/></a><a className="btn btn-dark" href={agency.reviewsUrl} target="_blank" rel="noopener noreferrer">{t('reviews')} <ArrowRight size={17} aria-hidden="true"/></a></div>
  </div></section>
 </>
}

export function LegalPage({kind}:{kind:'conditions'|'privacy'|'legal'}){
 const {t,locale,content}=useSite()
 const titleKey={conditions:'termsTitle',privacy:'privacyTitle',legal:'legalTitle'} as const
 const draftKey={conditions:'termsDraft',privacy:'privacyDraft',legal:'legalDraft'} as const
 const bodyKey={conditions:'termsBody',privacy:'privacyBody',legal:'legalBody'} as const
 const isConditions=kind==='conditions',isDraft=!isConditions&&!content.legalApproved
 return <><PageIntro eyebrow={t('legal')} title={t(titleKey[kind])} text={isConditions?rentalConditionsIntro[locale]:isDraft?t(draftKey[kind]):''}/><section className="section"><div className="container narrow prose-panel">{isDraft&&<strong className="demo-label">{t('demoBadge')}</strong>}{isConditions?<RentalConditions/>:<p>{t(bodyKey[kind])}</p>}<Link className="text-link" href="/contact">{t('contact')} <ArrowRight size={17}/></Link></div></section></>
}


