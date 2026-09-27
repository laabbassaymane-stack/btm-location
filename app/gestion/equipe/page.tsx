import type { Metadata } from 'next'
import { AdminTeam } from '@/components/admin-views'

export const metadata: Metadata = { title:'Équipe · Gestion' }
export default function Page(){return <AdminTeam/>}
