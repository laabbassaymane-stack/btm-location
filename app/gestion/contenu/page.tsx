import type { Metadata } from 'next'
import { SiteEditor } from '@/components/site-editor'

export const metadata: Metadata = { title:'Contenu du site · Gestion' }
export default function Page() { return <SiteEditor/> }
