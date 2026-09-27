import type { Metadata } from 'next'
import { LegalPage } from '@/components/info-pages'
export const metadata:Metadata={title:'Politique de confidentialité'}
export default function Page(){return <LegalPage kind="privacy"/>}
