import type { Metadata } from 'next'
import { AdminClients } from '@/components/admin-views'

export const metadata: Metadata = { title:'Clients · Gestion' }
export default function Page(){return <AdminClients/>}
