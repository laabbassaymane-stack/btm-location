import type { Metadata } from 'next'
import { AdminHistory } from '@/components/admin-history'
export const metadata:Metadata={title:'Historique sécurisé · Gestion'}
export default function Page(){return <AdminHistory/>}
