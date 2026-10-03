import type { Metadata } from 'next'
import { AdminArchiveExport } from '@/components/admin-archive-export'

export const metadata:Metadata={title:'Archive administrative · Gestion'}
export default function Page(){return <AdminArchiveExport/>}
