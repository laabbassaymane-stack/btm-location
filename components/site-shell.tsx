'use client'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { ArrowRight, Camera, MapPin, Menu, Phone, X } from 'lucide-react'
import { type Locale } from '@/lib/site-data'
import { useSite } from './site-provider'

const nav = [ ['/', 'home'], ['/vehicules','vehicles'], ['/services','services'], ['/a-propos','about'], ['/contact','contact'] ] as const
export function SiteHeader() {
  const { locale,setLocale,t,content }=useSite(); const agency=content.agency; const [open,setOpen]=useState(false); const path=usePathname()
  return <header className="site-header"><div className="header-inner container">
    <Link className="brand" href="/" aria-label={`${agency.brand} accueil`} onClick={()=>setOpen(false)}><Image className="brand-logo" src={agency.logoUrl} alt={`Logo ${agency.brand}`} width={150} height={72} priority /></Link>
    <nav aria-label="Navigation principale" className="desktop-nav">{nav.map(([href,key])=><Link key={href} className={path===href?'active':''} href={href}>{t(key)}</Link>)}</nav>
    <div className="header-actions"><label className="sr-only" htmlFor="site-language">{t('language')}</label><select id="site-language" aria-label={t('language')} value={locale} onChange={e=>setLocale(e.target.value as Locale)}><option value="fr">FR</option><option value="en">EN</option><option value="ar">عربي</option></select><Link className="btn btn-red header-cta" href="/vehicules">{t('seeVehicles')} <ArrowRight size={17}/></Link><button className="mobile-menu-button" type="button" aria-label={open?t('close'):t('menu')} aria-expanded={open} aria-controls="mobile-nav" onClick={()=>setOpen(!open)}>{open?<X/>:<Menu/>}</button></div>
  </div>{open&&<nav className="mobile-nav" id="mobile-nav" aria-label="Navigation mobile">{nav.map(([href,key])=><Link key={href} href={href} onClick={()=>setOpen(false)}>{t(key)}</Link>)}<Link href="/reservation" onClick={()=>setOpen(false)}>{t('request')}</Link><a className="btn btn-red" href={`https://wa.me/${agency.whatsapp}`} target="_blank" rel="noopener noreferrer" onClick={()=>setOpen(false)}>{t('whatsapp')}</a></nav>}</header>
}

export function SiteFooter(){const {locale,t,content}=useSite();const agency=content.agency;return <footer className="site-footer"><div className="container footer-grid"><div><Link className="brand brand-footer" href="/" aria-label={`${agency.brand} accueil`}><Image className="footer-logo" src={agency.logoUrl} alt={`Logo ${agency.brand}`} width={164} height={164} /></Link><p className="muted">{t('heroText')}</p><p className="micro muted">{t('demoNotice')}</p></div><div><h3>{t('links')}</h3><Link href="/vehicules">{t('vehicles')}</Link><Link href="/services">{t('services')}</Link><Link href="/a-propos">{t('about')}</Link><Link href="/contact">{t('contact')}</Link></div><div><h3>{t('contact')}</h3><a href={`tel:+${agency.phoneE164}`}><Phone size={16}/> {agency.phoneDisplay}</a><a href={agency.mapsUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16}/> {agency.address}</a>{agency.email&&<a href={`mailto:${agency.email}`}>{agency.email}</a>}<a href={agency.instagram} target="_blank" rel="noopener noreferrer"><Camera size={16}/> {t('instagram')}</a><p className="muted">{t('hours')} : {agency.hours[locale]}</p></div><div><h3>{t('conditions')}</h3><Link href="/conditions">{t('conditions')}</Link><Link href="/confidentialite">{t('privacy')}</Link><Link href="/mentions-legales">{t('legal')}</Link><a href={agency.reviewsUrl} target="_blank" rel="noopener noreferrer">{t('reviews')}</a></div></div><div className="container footer-bottom"><span>© {new Date().getFullYear()} {agency.name} · {agency.city}</span><span>{t('demoNotice')}</span></div></footer>}


