import type { Metadata } from 'next'
import { AdminShell } from '@/components/admin-shell'
import './admin.css'
import './carbone.css'
import './carbone-screens.css'
import '@/components/admin-onboarding.css'

export const metadata: Metadata = { title:'Espace de gestion', robots:{ index:false, follow:false } }
export default function Layout({ children }: { children:React.ReactNode }) { return <div className="admin-root"><AdminShell>{children}</AdminShell></div> }
