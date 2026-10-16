import type { Metadata } from 'next'
import { AdminDashboard } from '@/components/admin-views'

export const metadata: Metadata = { title:'Tableau de bord · Gestion' }
export default function Page(){return <AdminDashboard/>}
