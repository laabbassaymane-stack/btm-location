import type { Metadata } from 'next'
import { FinancialNotifications } from '@/components/financial-notifications'

export const metadata:Metadata={title:'Alertes financières · Gestion'}
export default function Page(){return <FinancialNotifications/>}
