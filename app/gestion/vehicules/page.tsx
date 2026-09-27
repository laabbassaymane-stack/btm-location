import type { Metadata } from 'next'
import { AdminVehicles } from '@/components/admin-views'

export const metadata: Metadata = { title:'Véhicules · Gestion' }
export default function Page(){return <AdminVehicles/>}
