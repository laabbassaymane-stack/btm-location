import type { Metadata, Viewport } from 'next'
import { SiteProvider } from '@/components/site-provider'
import { SiteHeader, SiteFooter, PublicSurface } from '@/components/site-shell'
import { publicContent } from '@/lib/cms-store'
import './globals.css'
import localFont from 'next/font/local'
import './ui/design.css'
import './ui/shell.css'
import './ui/home.css'
import './ui/catalogue.css'
import './ui/vehicle.css'
import './ui/booking.css'
import './ui/documents.css'
import './ui/secondary.css'

const displayFont=localFont({src:'../node_modules/@fontsource/manrope/files/manrope-latin-800-normal.woff2',variable:'--font-display',display:'swap'})
const bodyFont=localFont({src:[{path:'../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2',weight:'400'},{path:'../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2',weight:'600'}],variable:'--font-body',display:'swap'})
const arabicFont=localFont({src:[{path:'../node_modules/@fontsource/cairo/files/cairo-arabic-400-normal.woff2',weight:'400'},{path:'../node_modules/@fontsource/cairo/files/cairo-arabic-700-normal.woff2',weight:'700'}],variable:'--font-arabic',display:'swap',preload:false})

export const dynamic = 'force-dynamic'
export async function generateMetadata():Promise<Metadata>{const {agency}=await publicContent();return {title:{default:`${agency.name} | Location de voitures à ${agency.city}`,template:`%s | ${agency.name}`},description:`${agency.name} à ${agency.city} : consultez des véhicules, estimez votre location et préparez une demande à confirmer par notre agence.`,robots:{index:false,follow:false},icons:{icon:'/icon.svg'}}}
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#0B0B0D'}
export default async function RootLayout({children}:{children:React.ReactNode}){const content=await publicContent();return <html lang="fr" className={`${displayFont.variable} ${bodyFont.variable} ${arabicFont.variable}`} data-scroll-behavior="smooth"><body><SiteProvider content={content}><PublicSurface><SiteHeader/><main id="main-content" tabIndex={-1}>{children}</main><SiteFooter/></PublicSurface></SiteProvider></body></html>}
