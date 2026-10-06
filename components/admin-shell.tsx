'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { BookOpen, Bell, CalendarDays, CalendarRange, CarFront, CreditCard, LayoutDashboard, LogOut, Menu, Settings2, Users, UserRound, X } from 'lucide-react'
import { adminClient, AdminRequestError } from '@/lib/admin-client'
import type { StaffUser } from '@/lib/admin-types'
import { useContentReveal } from '@/lib/use-content-reveal'

type AdminContextValue = { user: StaffUser | null; loading: boolean; error: string; refresh: () => Promise<void> }
const AdminContext = createContext<AdminContextValue | null>(null)
export function useAdmin() { const value = useContext(AdminContext); if (!value) throw new Error('AdminProvider manquant'); return value }

const links = [
  { href:'/gestion', label:'Tableau de bord', icon:LayoutDashboard },
  { href:'/gestion/aide', label:'Guide et aide', icon:BookOpen },
  { href:'/gestion/contenu', label:'Contenu du site', icon:Settings2, ownerOnly:true },
  { href:'/gestion/signature', label:'Signature de l’agence', icon:Settings2, ownerOnly:true },
  { href:'/gestion/planning', label:'Planning', icon:CalendarRange },
  { href:'/gestion/reservations', label:'Réservations', icon:CalendarDays },
  { href:'/gestion/clients', label:'Clients', icon:UserRound },
  { href:'/gestion/paiements', label:'Paiements', icon:CreditCard },
  { href:'/gestion/notifications-financieres', label:'Alertes financières', icon:Bell },
  { href:'/gestion/vehicules', label:'Véhicules', icon:CarFront },
  { href:'/gestion/alertes', label:'Alertes', icon:CalendarDays },
  { href:'/gestion/operations/inspection', label:'Départs et retours', icon:CarFront },
  { href:'/gestion/operations/maintenance', label:'Entretien / échéances', icon:Settings2 },
  { href:'/gestion/operations/incident', label:'Accidents / amendes', icon:CarFront },
  { href:'/gestion/operations/document', label:'Documents clients', icon:UserRound, ownerOnly:true },
  { href:'/gestion/operations/partner', label:'Agences partenaires', icon:Users, ownerOnly:true },
  { href:'/gestion/operations/expense', label:'Dépenses', icon:CreditCard, ownerOnly:true },
  { href:'/gestion/rentabilite', label:'Rentabilité / exports', icon:LayoutDashboard, ownerOnly:true },
  { href:'/gestion/operations/invoice', label:'Factures', icon:CreditCard, ownerOnly:true },
  { href:'/gestion/operations/extraPayment', label:'Frais de retour : règlements', icon:CreditCard, ownerOnly:true },
  { href:'/gestion/equipe', label:'Équipe', icon:Users, ownerOnly:true },
  { href:'/gestion/historique', label:'Historique sécurisé', icon:CalendarRange, ownerOnly:true },
]

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [user,setUser] = useState<StaffUser | null>(null)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const [menuOpen,setMenuOpen] = useState(false)
  const pageTarget = useContentReveal()
  useEffect(() => { if (!loading && user) pageTarget.reveal() }, [pathname,loading,user,pageTarget.reveal])
  async function refresh() {
    setLoading(true)
    try { const session = await adminClient.session(); setUser(session.user); setError('') }
    catch (cause) {
      setUser(null)
      setError(cause instanceof AdminRequestError && cause.status === 503 ? cause.message : '')
    } finally { setLoading(false) }
  }
  useEffect(() => {
    // An invited user is intentionally inactive. The management session check
    // signs inactive users out, so let setup finish before running that check.
    if (pathname === '/gestion/activation') { setLoading(false); return }
    void refresh()
  }, [pathname])
  useEffect(() => { if (!loading && !user && pathname !== '/gestion/connexion' && pathname !== '/gestion/activation') router.replace('/gestion/connexion') }, [loading,user,pathname,router])
  useEffect(() => { setMenuOpen(false) }, [pathname])

  async function logout() {
    try { await adminClient.logout() } finally { setUser(null); router.replace('/gestion/connexion'); router.refresh() }
  }

  const isLogin = pathname === '/gestion/connexion' || pathname === '/gestion/activation'
  return <AdminContext.Provider value={{ user, loading, error, refresh }}>
    {isLogin ? children : loading ? <div className="admin-loading" role="status">Chargement de l’espace de gestion…</div> : !user ? <div className="admin-loading" role="status">Redirection vers la connexion…</div> :
    <div className="admin-app">
      <aside className={`admin-sidebar ${menuOpen ? 'open' : ''}`}>
        <Link href="/gestion" className="admin-brand" aria-label="BTM DRIVE · Gestion"><Image src="/btm-drive-logo.jpg" alt="" width={56} height={56}/><span>BTM DRIVE<small>ESPACE DE GESTION</small></span></Link>
        <nav aria-label="Navigation de gestion">{links.filter(link=>user.source==='cms' ? link.href==='/gestion/contenu' : !link.ownerOnly || user.role==='owner').map(({ href,label,icon:Icon })=><Link href={href} key={href} className={pathname===href?'active':''}><Icon size={18}/>{label}</Link>)}</nav>
        <div className="admin-sidebar-bottom"><Link href="/">Voir le site public</Link><button type="button" onClick={logout}><LogOut size={17}/> Se déconnecter</button></div>
      </aside>
      {menuOpen && <button className="admin-sidebar-backdrop" type="button" onClick={()=>setMenuOpen(false)} aria-label="Fermer le menu"/>}
      <div className="admin-content">
        <header className="admin-topbar"><button className="admin-menu-button" type="button" onClick={()=>setMenuOpen(!menuOpen)} aria-label={menuOpen?'Fermer le menu':'Ouvrir le menu'} aria-expanded={menuOpen}>{menuOpen?<X/>:<Menu/>}</button><span className="admin-topbar-title">BTM DRIVE <em>/ Gestion</em></span><div className="admin-profile"><span>{user.name}<small>{user.role==='owner'?'Propriétaire':'Réceptionniste'}</small></span><b>{user.name.charAt(0).toUpperCase()}</b></div></header>
        <div className="admin-page" ref={pageTarget.ref} tabIndex={-1} role="region" aria-label="Page de gestion">{children}</div>
      </div>
    </div>}
  </AdminContext.Provider>
}

export function AdminHeading({ eyebrow, title, description, action }: { eyebrow:string; title:string; description?:string; action?:ReactNode }) {
  return <div className="admin-heading"><div><span className="admin-eyebrow">{eyebrow}</span><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</div>
}

export function AdminMessage({ children, kind='error' }: { children:ReactNode; kind?:'error'|'info'|'success' }) {
  const context=useContext(AdminContext)
  return <p className={`admin-message ${kind}`} role={kind==='error'?'alert':'status'}>{children}{kind==='error'&&context?.user&&context.user.source!=='cms'&&<><br/><Link href="/gestion/aide#erreurs" className="admin-text-link">Consulter le guide pour résoudre ce problème</Link></>}</p>
}
