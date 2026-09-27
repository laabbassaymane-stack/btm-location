import type { Metadata } from 'next'
import { LegalPage } from '@/components/info-pages'
export const metadata:Metadata={title:'Conditions de location'}
export default function Page(){return <LegalPage kind="conditions"/>}
