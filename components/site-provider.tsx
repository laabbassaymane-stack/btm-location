'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { initialTrip, type Trip } from '@/lib/rental'
import { translate, type TranslationKey } from '@/lib/i18n'
import type { Locale } from '@/lib/site-data'

type SiteContextValue = { locale:Locale; setLocale:(locale:Locale)=>void; t:(key:TranslationKey)=>string; trip:Trip; setTrip:(trip:Trip)=>void }
const SiteContext = createContext<SiteContextValue | null>(null)

export function SiteProvider({ children }: { children:ReactNode }) {
  const [locale,setLocaleState] = useState<Locale>('fr')
  const [trip,setTripState] = useState<Trip>(initialTrip)
  useEffect(() => {
    const savedLocale = sessionStorage.getItem('btm-locale') as Locale | null
    if (savedLocale === 'fr' || savedLocale === 'en' || savedLocale === 'ar') setLocaleState(savedLocale)
    try {
      const savedTrip = sessionStorage.getItem('btm-trip')
      if (savedTrip) {
        const saved = JSON.parse(savedTrip)
        const safeTrip = { start:saved.start ?? '', end:saved.end ?? '', pickup:saved.pickup ?? 'agency', dropoff:saved.dropoff ?? 'agency' }
        setTripState({ ...initialTrip, ...safeTrip })
        sessionStorage.setItem('btm-trip',JSON.stringify(safeTrip))
      }
    } catch { /* ignore invalid session data */ }
  }, [])
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'; sessionStorage.setItem('btm-locale',locale) }, [locale])
  const setLocale = (value:Locale) => setLocaleState(value)
  const setTrip = (value:Trip) => {
    setTripState(value)
    const { start,end,pickup,dropoff } = value
    sessionStorage.setItem('btm-trip',JSON.stringify({ start,end,pickup,dropoff }))
  }
  return <SiteContext.Provider value={{ locale,setLocale,t:(key)=>translate(locale,key),trip,setTrip }}>{children}</SiteContext.Provider>
}
export function useSite() { const context=useContext(SiteContext); if (!context) throw new Error('SiteProvider missing'); return context }
