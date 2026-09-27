import type { Metadata } from 'next'
import { BookingPage } from '@/components/booking-page'
export const metadata:Metadata={title:'Demande de réservation',description:'Préparez une demande de location et simulez le parcours de paiement BTM DRIVE.'}
export default async function Page({searchParams}:{searchParams:Promise<{vehicle?:string}>}){const {vehicle}=await searchParams;return <BookingPage vehicleSlug={vehicle}/>}
