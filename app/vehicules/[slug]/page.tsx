import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { VehicleDetailPage } from '@/components/public-pages'
import { publicContent } from '@/lib/cms-store'
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const {slug}=await params;const content=await publicContent();const v=content.vehicles.find(x=>x.slug===slug);return {title:v?`${v.brand} ${v.model}`:'Véhicule',description:v?`Découvrez la ${v.brand} ${v.model} chez ${content.agency.brand} à ${content.agency.city}. Tarif indicatif et demande à confirmer.`:undefined}}
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const v=(await publicContent()).vehicles.find(x=>x.slug===slug);if(!v)notFound();return <VehicleDetailPage vehicle={v}/>}
