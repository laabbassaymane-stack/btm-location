import type { Metadata } from 'next'
import { AdminReservations } from '@/components/admin-views'

export const metadata: Metadata = { title:'Réservations · Gestion' }
export default function Page(){return <AdminReservations/>}
