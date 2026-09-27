import type { Metadata } from 'next'
import { AdminPayments } from '@/components/admin-views'

export const metadata: Metadata = { title:'Paiements · Gestion' }
export default function Page(){return <AdminPayments/>}
