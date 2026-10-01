import type { Metadata, Viewport } from 'next'
import { SiteProvider } from '@/components/site-provider'
import { SiteHeader, SiteFooter } from '@/components/site-shell'
import { publicContent } from '@/lib/cms-store'
import './globals.css'

export const dynamic = 'force-dynamic'
export async function generateMetadata():Promise<Metadata>{const {agency}=await publicContent();return {title:{default:`${agency.name} | Location de voitures à ${agency.city}`,template:`%s | ${agency.name}`},description:`${agency.name} à ${agency.city} : consultez des véhicules, estimez votre location et préparez une demande à confirmer par notre agence.`,robots:{index:false,follow:false},icons:{icon:'/icon.svg'}}}
export const viewport:Viewport={width:'device-width',initialScale:1,themeColor:'#0B0B0D'}
export default async function RootLayout({children}:{children:React.ReactNode}){const content=await publicContent();return <html lang="fr" data-scroll-behavior="smooth"><body><SiteProvider content={content}><SiteHeader/><main id="main-content">{children}</main><SiteFooter/></SiteProvider></body></html>}
