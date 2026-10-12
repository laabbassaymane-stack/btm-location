import type { Metadata } from 'next'
import { BookingPage } from '@/components/booking-page'
export const metadata:Metadata={title:'Demande de réservation',description:'Préparez votre demande de location BTM DRIVE. Confirmation et règlement auprès de l’agence.'}
export default async function Page({searchParams}:{searchParams:Promise<{vehicle?:string}>}){const {vehicle}=await searchParams;return <BookingPage vehicleSlug={vehicle}/>}
