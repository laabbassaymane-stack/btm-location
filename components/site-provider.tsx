'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { initialTrip, type Trip } from '@/lib/rental'
import { type TranslationKey } from '@/lib/i18n'
import type { Locale, Vehicle } from '@/lib/site-data'
import { contentText, type SiteContent } from '@/lib/site-content'

type SiteContextValue = { locale:Locale; setLocale:(locale:Locale)=>void; t:(key:TranslationKey)=>string; trip:Trip; setTrip:(trip:Trip)=>void; vehicles:Vehicle[]; content:SiteContent }
const SiteContext = createContext<SiteContextValue | null>(null)

export function SiteProvider({ children, content }: { children:ReactNode; content:SiteContent }) {
  const [locale,setLocaleState] = useState<Locale>('fr')
  const [trip,setTripState] = useState<Trip>(initialTrip)
  const [vehicles,setVehicles] = useState<Vehicle[]>(content.vehicles)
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
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/vehicles', { cache:'no-store', signal:controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(data => {
        if (!Array.isArray(data)) return
        setVehicles(data.map((vehicle:Vehicle) => {
          const editorial = content.vehicles.find(item => item.slug === vehicle.slug)
          return editorial ? {
            ...vehicle,
            image: editorial.image,
            gallery: editorial.gallery,
            description: editorial.description,
            conditions: editorial.conditions,
          } : vehicle
        }))
      })
      .catch(() => { /* keep the editorial fallback when the operational API is unavailable */ })
    return () => controller.abort()
  }, [content.vehicles])
  useEffect(() => { document.documentElement.lang = locale; document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'; sessionStorage.setItem('btm-locale',locale) }, [locale])
  const setLocale = (value:Locale) => setLocaleState(value)
  const setTrip = (value:Trip) => {
    setTripState(value)
    const { start,end,pickup,dropoff } = value
    sessionStorage.setItem('btm-trip',JSON.stringify({ start,end,pickup,dropoff }))
  }
  return <SiteContext.Provider value={{ locale,setLocale,t:(key)=>contentText(content,locale,key),trip,setTrip,vehicles,content }}>{children}</SiteContext.Provider>
}
export function useSite() { const context=useContext(SiteContext); if (!context) throw new Error('SiteProvider missing'); return context }
