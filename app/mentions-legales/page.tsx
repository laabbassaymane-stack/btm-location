import type { Metadata } from 'next'
import { LegalPage } from '@/components/info-pages'
export const metadata:Metadata={title:'Mentions légales'}
export default function Page(){return <LegalPage kind="legal"/>}
