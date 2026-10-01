import type { Metadata } from 'next'
import { AdminActivation } from '@/components/admin-views'

export const metadata: Metadata = { title:'Activation du compte · Gestion' }
export default function Page(){return <AdminActivation/>}
