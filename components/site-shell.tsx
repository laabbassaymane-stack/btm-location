'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { ArrowRight, Camera, MapPin, Menu, Phone, X, MessageCircle, Home, CarFront, CalendarDays } from 'lucide-react'
import { PwaRegistration } from './client/pwa-registration'
import { NetworkNotice } from './client/network-notice'
import { type Locale } from '@/lib/site-data'
import { useSite } from './site-provider'

export function PublicSurface({children}:{children:ReactNode}) {
 const path=usePathname()
 const {t}=useSite()
 const isPublic=isPublicPath(path)
 return <div className={isPublic?`public-surface ${path==='/reservation'?'reservation-surface':''}`:'management-surface'}>{isPublic&&<a href="#main-content" className="skip-link">{t('clientSkip')}</a>}{isPublic&&<NetworkNotice/>}{children}{isPublic&&<PwaRegistration/>}{isPublic&&path!=='/reservation'&&<ClientNavigation mobile/>}</div>
}

function isPublicPath(path:string){return !(path.startsWith('/gestion')||path.startsWith('/agency'))}
const clientNav=[
 {href:'/',key:'clientHome',Icon:Home},
 {href:'/vehicules',key:'clientVehicles',Icon:CarFront},
 {href:'/reservation',key:'clientRequest',Icon:CalendarDays},
 {href:'/contact',key:'clientContact',Icon:MessageCircle},
] as const

function ClientNavigation({mobile=false}:{mobile?:boolean}){
 const path=usePathname(),{t}=useSite()
 return <nav className={mobile?'client-tab-bar':'desktop-nav client-desktop-nav'} aria-label={t('clientNavigation')}>
  {clientNav.map(({href,key,Icon})=>{
   const active=href==='/'?path==='/':path===href||path.startsWith(href+'/')
   return <Link key={href} href={href} className={active?'active':undefined} aria-current={active?'page':undefined}>
    {mobile&&<Icon size={22} aria-hidden="true"/>}<span>{t(key)}</span>
   </Link>
  })}
 </nav>
}

const nav = [ ['/', 'home'], ['/vehicules','vehicles'], ['/services','services'], ['/a-propos','about'], ['/contact','contact'] ] as const
export function SiteHeader() {
 const path=usePathname(),{locale,setLocale,t,content}=useSite()
 if(!isPublicPath(path))return <LegacySiteHeader/>
 const agency=content.agency
 return <header className="site-header client-header"><div className="header-inner container">
  <Link className="brand" href="/" aria-label={`${agency.brand} · ${t('clientHome')}`}><Image className="brand-logo" src={agency.logoUrl} alt={`${t('clientLogo')} ${agency.brand}`} width={150} height={72} unoptimized={agency.logoUrl.startsWith('http')} priority/></Link>
  <ClientNavigation/>
  <div className="header-actions">
   <label className="sr-only" htmlFor="client-language">{t('clientLanguage')}</label>
   <select id="client-language" aria-label={t('clientLanguage')} value={locale} onChange={event=>setLocale(event.target.value as Locale)}>
    <option value="fr" lang="fr">FR</option><option value="en" lang="en">EN</option><option value="ar" lang="ar">عربي</option>
   </select>
   <a className="header-whatsapp" aria-label={t('clientWhatsapp')} href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={22} aria-hidden="true"/></a>
  </div>
 </div></header>
}

function LegacySiteHeader() {
  const { locale,setLocale,t,content }=useSite(); const agency=content.agency; const [open,setOpen]=useState(false); const path=usePathname()
  return <header onKeyDown={event=>{if(event.key==='Escape')setOpen(false)}} className="site-header"><div className="header-inner container">
    <Link className="brand" href="/" aria-label={`${agency.brand} accueil`} onClick={()=>setOpen(false)}><Image className="brand-logo" src={agency.logoUrl} alt={`Logo ${agency.brand}`} width={150} height={72} unoptimized={agency.logoUrl.startsWith('http')} priority /></Link>
    <nav aria-label={t('menu')} className="desktop-nav">{nav.map(([href,key])=><Link key={href} className={path===href?'active':''} aria-current={path===href?'page':undefined} href={href}>{t(key)}</Link>)}</nav>
    <div className="header-actions"><a className="header-whatsapp" aria-label={t('whatsapp')} href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={18}/></a><label className="sr-only" htmlFor="site-language">{t('language')}</label><select id="site-language" aria-label={t('language')} value={locale} onChange={e=>setLocale(e.target.value as Locale)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">عربي</option></select><Link className="btn btn-red header-cta" href="/vehicules">{t('request')} <ArrowRight size={17}/></Link><button className="mobile-menu-button" type="button" aria-label={open?t('close'):t('menu')} aria-expanded={open} aria-controls="mobile-nav" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div>
  </div>{open&&<nav className="mobile-nav" id="mobile-nav" aria-label={t('menu')}>{nav.map(([href,key])=><Link key={href} href={href} onClick={()=>setOpen(false)}>{t(key)}</Link>)}<Link href="/reservation" onClick={()=>setOpen(false)}>{t('request')}</Link><a className="btn btn-red" href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer" onClick={()=>setOpen(false)}>{t('whatsapp')}</a></nav>}</header>
}

export function SiteFooter(){
 const {locale,t,content}=useSite(),agency=content.agency
 return <footer className="site-footer">
  <div className="container footer-grid">
   <div><Link className="brand brand-footer" href="/" aria-label={`${agency.brand} · ${t('clientHome')}`}><Image className="footer-logo" src={agency.logoUrl} alt={`Logo ${agency.brand}`} width={164} height={164} unoptimized={agency.logoUrl.startsWith('http')}/></Link></div>
   <div><h3>{t('links')}</h3><Link href="/vehicules">{t('vehicles')}</Link><Link href="/services">{t('services')}</Link><Link href="/a-propos">{t('about')}</Link><Link href="/contact">{t('contact')}</Link></div>
   <div><h3>{t('contact')}</h3><a href={`tel:+${agency.phoneE164}`}><Phone size={16} aria-hidden="true"/> {agency.phoneDisplay}</a><a href={agency.mapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden="true"/> {agency.address}</a>{agency.email&&<a href={`mailto:${agency.email}`}>{agency.email}</a>}<a href={agency.instagram} target="_blank" rel="noopener noreferrer"><Camera size={16} aria-hidden="true"/> {t('instagram')}</a><p className="muted">{t('hours')} : {agency.hours[locale]}</p></div>
   <div><h3>{t('conditions')}</h3><Link href="/conditions">{t('conditions')}</Link><Link href="/confidentialite">{t('privacy')}</Link><Link href="/mentions-legales">{t('legal')}</Link><a href={agency.reviewsUrl} target="_blank" rel="noopener noreferrer">{t('reviews')}</a></div>
  </div>
  <div className="container footer-bottom"><span>© {new Date().getFullYear()} {agency.name} · {agency.city}</span><span>{t('demoNotice')}</span></div>
 </footer>
}


