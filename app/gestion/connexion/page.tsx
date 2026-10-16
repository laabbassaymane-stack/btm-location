import type { Metadata } from 'next'
import { AdminLogin } from '@/components/admin-views'

export const metadata: Metadata = { title:'Connexion · Gestion' }
export default function Page(){return <AdminLogin/>}
