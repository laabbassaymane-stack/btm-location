import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { VehicleDetailPage } from '@/components/public-pages'
import { catalogService } from '@/lib/catalog-service'
const vehicles = catalogService.list()
export function generateStaticParams(){return vehicles.map(v=>({slug:v.slug}))}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}):Promise<Metadata>{const {slug}=await params;const v=vehicles.find(x=>x.slug===slug);return {title:v?`${v.brand} ${v.model}`:'Véhicule',description:v?`Découvrez la ${v.brand} ${v.model} chez BTM DRIVE à Casablanca. Tarif indicatif et demande à confirmer.`:undefined}}
export default async function Page({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const v=vehicles.find(x=>x.slug===slug);if(!v)notFound();return <VehicleDetailPage vehicle={v}/>}
