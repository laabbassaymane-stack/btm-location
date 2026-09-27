import type { Metadata } from 'next'
import { CataloguePage } from '@/components/public-pages'
export const metadata:Metadata={title:'Nos véhicules',description:'Explorez les véhicules de démonstration BTM DRIVE à Casablanca et préparez votre demande.'}
export default async function Page({searchParams}:{searchParams:Promise<{category?:string}>}){const {category}=await searchParams;return <CataloguePage initialCategory={category??''}/>}
