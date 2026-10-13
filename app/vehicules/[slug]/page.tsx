import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ClientVehicleDetail } from '@/components/client/vehicle-detail'
import { mapPublicVehicle, publicVehicleSelect, type PublicVehicleRow } from '@/lib/public-vehicle'
import { createAdminClient } from '@/lib/supabase/admin'
import { publicContent } from '@/lib/cms-store'

async function getVehicle(slug:string){
  const {data,error}=await createAdminClient().from('vehicles').select(publicVehicleSelect).eq('slug',slug).eq('status','active').maybeSingle()
  if(error||!data)return null
  return mapPublicVehicle(data as unknown as PublicVehicleRow)
}

export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const {slug}=await params;const [v,content]=await Promise.all([getVehicle(slug),publicContent()]);return {title:v?`${v.brand} ${v.model}`:'Véhicule',description:v?`Découvrez la ${v.brand} ${v.model} chez ${content.agency.brand} à ${content.agency.city}.`:undefined}}
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const v=await getVehicle(slug);if(!v)notFound();return <ClientVehicleDetail vehicle={v}/>}
