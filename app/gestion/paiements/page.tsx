import type { Metadata } from 'next'
import { PaymentsView } from '@/components/admin-payments'

export const metadata: Metadata = { title:'Paiements · Gestion' }
export default function Page(){return <PaymentsView/>}
