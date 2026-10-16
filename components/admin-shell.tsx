'use client'
import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Bell, CalendarDays, CalendarRange, CarFront, CreditCard, LayoutDashboard, LogOut, Settings2, Users, UserRound, ChevronRight, PanelLeftClose, PanelLeftOpen, Plus, Search, Sun, Moon, MoreHorizontal, ArrowUpRight, AlertTriangle, CheckCircle2, Info, BookOpen } from 'lucide-react'
import { adminClient, AdminRequestError } from '@/lib/admin-client'
import type { StaffUser } from '@/lib/admin-types'
import { useContentReveal } from '@/lib/use-content-reveal'
import { Avatar, BottomNav, BottomSheet, Button, CommandPalette, CountsProvider, Drawer, FloatingActionButton, Skeleton, useCarboneCounts } from './carbone/ui'
import { AdminReservationCreate } from './admin-reservation-create'
import { AdminOnboarding } from './admin-onboarding'

type AdminContextValue = { user: StaffUser | null; loading: boolean; error: string; refresh: () => Promise<void>; acceptSession:(user:StaffUser)=>void }
const AdminContext = createContext<AdminContextValue | null>(null)
export function useAdmin() { const value = useContext(AdminContext); if (!value) throw new Error('AdminProvider manquant'); return value }

const links = [
  { href:'/gestion', label:'Tableau de bord', icon:LayoutDashboard },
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
  { href:'/gestion/operations/extraPayment', label:'Frais de retour : historique', icon:CreditCard, ownerOnly:true },
  { href:'/gestion/equipe', label:'Équipe', icon:Users, ownerOnly:true },
  { href:'/gestion/historique', label:'Historique sécurisé', icon:CalendarRange, ownerOnly:true },
  { href:'/gestion/guide', label:'Guide du propriétaire', icon:BookOpen, ownerOnly:true },
]

export function AdminShell({ children }: { children: ReactNode }) {
  return <CountsProvider><AdminShellContent>{children}</AdminShellContent></CountsProvider>
}

function AdminShellContent({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [user,setUser] = useState<StaffUser | null>(null)
  const [loading,setLoading] = useState(true)
  const [error,setError] = useState('')
  const sessionAttempt=useRef(0)
  function acceptSession(next:StaffUser){sessionAttempt.current++;setUser(next);setError('');setLoading(false)}
  const [menuOpen,setMenuOpen] = useState(false)
  const [theme,setTheme] = useState<'dark'|'light'>('dark')
  const [collapsed,setCollapsed] = useState(false)
  const [commandOpen,setCommandOpen] = useState(false)
  const [createOpen,setCreateOpen] = useState(false)
  const {counts,setCounts}=useCarboneCounts()
  useEffect(()=>{setCounts({})},[user?.id,user?.role,setCounts])
  useEffect(()=>{try{setTheme(localStorage.getItem('btm:carbone:theme')==='light'?'light':'dark');setCollapsed(localStorage.getItem('btm:carbone:collapsed')==='true')}catch{/* Storage is optional. */}},[])
  useEffect(()=>{function key(event:KeyboardEvent){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();setCommandOpen(value=>!value)}}window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
  function toggleTheme(){const next=theme==='dark'?'light':'dark';setTheme(next);try{localStorage.setItem('btm:carbone:theme',next)}catch{/* Storage is optional. */}}
  function toggleCollapsed(){setCollapsed(value=>!value);try{localStorage.setItem('btm:carbone:collapsed',String(!collapsed))}catch{/* Storage is optional. */}}
  const pageTarget = useContentReveal()
  useEffect(() => { if (!loading && user) pageTarget.reveal() }, [pathname,loading,user,pageTarget.reveal])
  async function refresh() {
    const attempt=++sessionAttempt.current
    setLoading(true)
    try { const session = await adminClient.session(); if(attempt!==sessionAttempt.current)return;setUser(session.user); setError('') }
    catch (cause) {
      if(attempt!==sessionAttempt.current)return
      setUser(null)
      setError(cause instanceof AdminRequestError && [401,403].includes(cause.status) ? '' : cause instanceof Error?cause.message:'Session indisponible. Réessayez.')
    } finally { if(attempt===sessionAttempt.current)setLoading(false) }
  }
  useEffect(() => {
    // An invited user is intentionally inactive. The management session check
    // signs inactive users out, so let setup finish before running that check.
    if (pathname === '/gestion/activation') { setLoading(false); return }
    void refresh()
  }, [pathname])
  useEffect(() => { if (!loading && !user && !error && pathname !== '/gestion/connexion' && pathname !== '/gestion/activation') router.replace('/gestion/connexion') }, [loading,user,error,pathname,router])
  useEffect(() => { setMenuOpen(false) }, [pathname])

  async function logout() {
    try { await adminClient.logout() } finally { setUser(null); router.replace('/gestion/connexion'); router.refresh() }
  }

  const isLogin = pathname === '/gestion/connexion' || pathname === '/gestion/activation'
  // Exactly the existing role/source filter; every presentation uses this same result.
  const visibleLinks=links.filter(link=>user?.source==='cms' ? link.href==='/gestion/contenu' : !link.ownerOnly || user?.role==='owner')
  const current=visibleLinks.find(link=>link.href===pathname)?.label??'Gestion'
  const groups=[
    {title:'Exploitation',hrefs:['/gestion','/gestion/reservations','/gestion/planning','/gestion/alertes','/gestion/operations/inspection','/gestion/operations/incident']},
    {title:'Finances',hrefs:['/gestion/paiements','/gestion/notifications-financieres','/gestion/operations/invoice','/gestion/operations/extraPayment','/gestion/operations/expense','/gestion/rentabilite']},
    {title:'Parc',hrefs:['/gestion/vehicules','/gestion/clients','/gestion/operations/maintenance','/gestion/operations/partner','/gestion/operations/document']},
    {title:'Administration',hrefs:['/gestion/contenu','/gestion/signature','/gestion/equipe','/gestion/historique','/gestion/guide']},
  ]
  const mobileHrefs=['/gestion','/gestion/reservations','/gestion/planning','/gestion/paiements']
  const canCreate=visibleLinks.some(link=>link.href==='/gestion/reservations')
  function countFor(href:string){return href==='/gestion/alertes'?counts.alerts:href==='/gestion/notifications-financieres'?counts.financial:undefined}
  function navigation(mobile=false){return groups.map(group=>{const items=visibleLinks.filter(link=>group.hrefs.includes(link.href));return items.length?<div className={mobile?'cb-more-group':'cb-nav-group'} key={group.title}><h3>{group.title}</h3>{items.map(({href,label,icon:Icon})=><Link href={href} key={href} className="cb-nav-link" title={collapsed?label:undefined} aria-label={collapsed?label:undefined} aria-current={pathname===href?'page':undefined}><Icon size={17} aria-hidden="true"/><span className="cb-nav-label">{label}</span>{countFor(href)!==undefined&&<span className="cb-nav-count">{countFor(href)}</span>}</Link>)}</div>:null})}
  return <AdminContext.Provider value={{ user, loading, error, refresh, acceptSession }}>
    {isLogin ? children : loading ? <div className="cb-loading" role="status"><Skeleton/>Chargement de l’espace de gestion…</div> : !user ? <div className="cb-loading">{error?<><p role="alert">{error}</p><button className="cb-button cb-button-primary" type="button" onClick={()=>void refresh()}>Réessayer</button><Link href="/gestion/connexion">Revenir à la connexion</Link></>:<p role="status">Redirection vers la connexion…</p>}</div> :
    <div className="cb-app" data-carbone-theme={theme} data-collapsed={collapsed}>
      <aside className="cb-sidebar">
        <Link href="/gestion" className="cb-brand" aria-label="BTM DRIVE · Gestion"><Image src="/btm-drive-logo.jpg" alt="" width={40} height={40}/><span className="cb-brand-copy"><strong>BTM DRIVE</strong><small>ESPACE DE GESTION</small></span></Link>
        <nav aria-label="Navigation de gestion">{navigation()}</nav>
        <div className="cb-sidebar-footer"><Link href="/"><ArrowUpRight size={16}/><span>Voir le site public</span></Link><button type="button" onClick={logout} title="Se déconnecter"><LogOut size={16}/><span>Se déconnecter</span></button><button className="cb-collapse" type="button" onClick={toggleCollapsed} aria-label={collapsed?'Développer le menu':'Réduire le menu'}>{collapsed?<PanelLeftOpen size={17}/>:<PanelLeftClose size={17}/>}<span>Réduire le menu</span></button></div>
      </aside>
      <div className="cb-content">
        <header className="cb-topbar"><nav className="cb-breadcrumb" aria-label="Fil d’Ariane"><Link href="/gestion">Gestion</Link><ChevronRight size={13}/><span>{current}</span></nav><span className="cb-topbar-title">{current}</span><div className="cb-header-tools"><Button variant="ghost" className="cb-icon-button cb-search-button" aria-label="Rechercher une page" onClick={()=>setCommandOpen(true)}><Search size={18}/><span className="cb-search-label">Rechercher<kbd>⌘ K</kbd></span></Button>{canCreate&&<Button variant="primary" className="cb-header-create" onClick={()=>setCreateOpen(true)}><Plus size={15}/>Nouvelle réservation</Button>}{visibleLinks.some(link=>link.href==='/gestion/alertes')&&<Link className="cb-button cb-button-ghost cb-icon-button cb-bell" href="/gestion/alertes" aria-label={`Alertes${counts.alerts!==undefined?` : ${counts.alerts}`:''}`}><Bell size={18}/>{counts.alerts!==undefined&&counts.alerts>0&&<span className="cb-count-dot">{counts.alerts}</span>}</Link>}<Button variant="ghost" className="cb-icon-button" onClick={toggleTheme} aria-label="Mode clair" aria-pressed={theme==='light'}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</Button><span className="cb-profile-copy">{user.name}<small>{user.role==='owner'?'Propriétaire':'Réceptionniste'}</small></span><Avatar name={user.name} role={user.role}/></div></header>
        <div className="cb-page" ref={pageTarget.ref} tabIndex={-1} role="region" aria-label="Page de gestion"><AdminOnboarding key={`${user.id}:${pathname}`} user={user} pathname={pathname} pages={visibleLinks} onCreate={()=>setCreateOpen(true)}/>{children}</div>
      </div>
      <BottomNav aria-label="Navigation mobile">{visibleLinks.filter(link=>mobileHrefs.includes(link.href)).sort((a,b)=>mobileHrefs.indexOf(a.href)-mobileHrefs.indexOf(b.href)).map(({href,label,icon:Icon})=><Link href={href} key={href} aria-current={pathname===href?'page':undefined}><Icon aria-hidden="true"/><span>{href==='/gestion'?'Accueil':label}</span></Link>)}<button type="button" onClick={()=>setMenuOpen(true)} aria-expanded={menuOpen}><MoreHorizontal/><span>Plus</span></button></BottomNav>
      {canCreate&&<FloatingActionButton onClick={()=>setCreateOpen(true)}><Plus size={18}/>Nouvelle réservation</FloatingActionButton>}
      <BottomSheet open={menuOpen} onClose={()=>setMenuOpen(false)} title="Gestion">{navigation(true)}<Button variant="ghost" onClick={logout}><LogOut size={17}/>Se déconnecter</Button><Link className="cb-button cb-button-ghost" href="/">Voir le site public</Link></BottomSheet>
      <CommandPalette open={commandOpen} onClose={()=>setCommandOpen(false)} items={visibleLinks} onNavigate={href=>router.push(href)}/>
      {canCreate&&<Drawer open={createOpen} onClose={()=>setCreateOpen(false)} title="Créer une réservation">{createOpen&&<AdminReservationCreate onCancel={()=>setCreateOpen(false)} onCreated={async(id)=>{setCreateOpen(false);router.push(`/gestion/reservations?reservation=${encodeURIComponent(id)}`)}}/>}</Drawer>}
    </div>}
  </AdminContext.Provider>
}

export function AdminHeading({ eyebrow, title, description, action }: { eyebrow:string; title:string; description?:string; action?:ReactNode }) {
  return <div className="cb-page-heading"><div><span className="cb-eyebrow">{eyebrow}</span><h1>{title}</h1>{description&&<p>{description}</p>}</div>{action}</div>
}

export function AdminMessage({ children, kind='error' }: { children:ReactNode; kind?:'error'|'info'|'success' }) {
  const Icon=kind==='error'?AlertTriangle:kind==='success'?CheckCircle2:Info
  return <div className={`cb-screen-message ${kind}`} role={kind==='error'?'alert':'status'}><Icon size={18} aria-hidden="true"/><div>{children}</div></div>
}
