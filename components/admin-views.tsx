'use client'
import {FilterSheet} from './carbone/filter-sheet'
import {ContactAction} from './carbone/contact-action'
import {DataTable} from './carbone/data-table'
import {PlanningRail} from './carbone/planning-rail'
import { AgencyAlerts } from './agency-dashboard'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, CalendarDays, CarFront, CreditCard, Search, ShieldCheck, Users } from 'lucide-react'
import { adminClient } from '@/lib/admin-client'
import { createActivationClient } from '@/lib/supabase/client'
import { bookingStatusLabel, dateTime, moneyDh, paymentStatusLabel, vehicleStatusLabel, type BookingStatus, type StaffAccount, type StaffClient, type StaffPayment, type StaffReservation, type StaffVehicle, type VehicleFormInput } from '@/lib/admin-types'
import { AdminHeading, AdminMessage, useAdmin } from './admin-shell'
import { ContractLink } from './contract-link'
import { useContentReveal } from '@/lib/use-content-reveal'
import { AdminReservationCreate } from './admin-reservation-create'
import { AdminReservationAmend } from './admin-reservation-amend'
import { FranchiseAssurancePanel } from './franchise-assurance-panel'
import { Badge, Card, EmptyState, StatCard, Table } from './carbone/ui'

function useAdminList<T>(load: () => Promise<T[]>, enabled = true) {
  const [items,setItems]=useState<T[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  async function refresh() {
    setLoading(true)
    try { setItems(await load()); setError('') }
    catch (cause) { setItems([]); setError(cause instanceof Error ? cause.message : 'Chargement impossible.') }
    finally { setLoading(false) }
  }
  useEffect(() => { if (enabled) void refresh() }, [enabled])
  return { items,setItems,loading,error,refresh }
}

function Status({ value, label }: { value:string; label:string }) { return <Badge tone={['unpaid','failed','rejected'].includes(value)?'danger':['paid','completed','available'].includes(value)?'success':['requested','partial','pending','maintenance'].includes(value)?'warning':['confirmed','active','rented','reserved'].includes(value)?'info':'neutral'}>{label}</Badge> }
function Empty({ text }: { text:string }) { return <EmptyState>{text}</EmptyState> }
function Loading(){return <div className="cb-empty-screen" role="status">Chargement des données…</div>}

export function AdminLogin() {
  const router=useRouter()
  const { user, loading, error:configurationError, acceptSession }=useAdmin()
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  useEffect(() => { if (!loading && user) router.replace(user.source==='cms'?'/gestion/contenu':'/gestion') }, [loading,user,router])
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault(); setPending(true); setError('')
    try { const result=await adminClient.login(email.trim(),password); setPassword(''); acceptSession(result.user); window.location.assign(result.user.source==='cms'?'/gestion/contenu':'/gestion') }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Connexion impossible.') }
    finally { setPending(false) }
  }
  return <div className="admin-login-page"><div className="admin-login-card"><Link href="/" className="admin-login-brand">BTM <b>DRIVE</b><small>ESPACE DE GESTION</small></Link><span className="admin-eyebrow">ACCÈS ÉQUIPE</span><h1>Bienvenue à l’agence.</h1><p>Connectez-vous avec le compte fourni par le propriétaire. Votre rôle détermine les actions disponibles.</p>{configurationError&&<AdminMessage>{configurationError}</AdminMessage>}{error&&<AdminMessage>{error}</AdminMessage>}<form onSubmit={submit}><label>Adresse de connexion<input type="email" autoComplete="username" required value={email} onChange={event=>setEmail(event.target.value)}/></label><label>Mot de passe<input type="password" autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)}/></label><button className="btn btn-red full-width" type="submit" disabled={pending}>{pending?'Connexion en cours…':'Se connecter'} <ArrowRight size={17}/></button></form><Link className="admin-back-link" href="/">← Retour au site public</Link></div><div className="admin-login-aside"><span>BTM DRIVE</span><h2>Vos opérations, au même endroit.</h2><p>Demandes, réservations, véhicules et paiements selon vos autorisations.</p><div><ShieldCheck size={18}/> Accès contrôlé par le backend</div></div></div>
}

export function AdminActivation() {
  const sessionSetup=useRef<Promise<void> | null>(null)
  const [password,setPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [ready,setReady]=useState(false)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')

  useEffect(() => {
    let disposed=false
    // Share initialization across React's development effect replay: never
    // consume the callback twice or fall back to a different logged-in account.
    sessionSetup.current ??= (async () => {
      const callback=new URLSearchParams(window.location.hash.slice(1))
      const supabase=createActivationClient()
      try {
        if(callback.has('error') || callback.has('error_code')) throw new Error('Invalid callback')
        const accessToken=callback.get('access_token')
        const refreshToken=callback.get('refresh_token')
        if(accessToken || refreshToken){
          if(!accessToken || !refreshToken) throw new Error('Incomplete callback')
          const result=await supabase.auth.setSession({access_token:accessToken,refresh_token:refreshToken})
          if(result.error || !result.data.session) throw new Error('Invalid session')
        }
        const result=await supabase.auth.getUser()
        if(result.error || !result.data.user) throw new Error('Missing user')
      } finally {
        // Tokens must not remain in the address bar or browser history.
        if(window.location.hash) window.history.replaceState(null,'',window.location.pathname+window.location.search)
      }
    })()
    void sessionSetup.current.then(() => {
      if(!disposed) setReady(true)
    }).catch(() => {
      if(!disposed) setError('Ce lien est invalide ou a expiré. Demandez un nouveau lien au propriétaire.')
    })
    return () => { disposed=true }
  }, [])

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();setError('')
    if(password!==confirmation){setError('Les mots de passe ne correspondent pas.');return}
    setPending(true)
    try{await adminClient.activateStaff(password);window.location.assign('/gestion')}
    catch(cause){setError(cause instanceof Error?cause.message:'Activation impossible.')}
    finally{setPending(false)}
  }

  return <div className="admin-login-page"><div className="admin-login-card"><Link href="/" className="admin-login-brand">BTM <b>DRIVE</b><small>ACTIVATION DU COMPTE</small></Link><span className="admin-eyebrow">ACCÈS SÉCURISÉ</span><h1>Choisissez votre mot de passe.</h1><p>Ce lien est personnel. Votre mot de passe ne sera jamais visible par le propriétaire.</p>{error&&<AdminMessage>{error}</AdminMessage>}<form onSubmit={submit}><label>Nouveau mot de passe<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={password} onChange={event=>setPassword(event.target.value)}/></label><label>Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={12} maxLength={128} required value={confirmation} onChange={event=>setConfirmation(event.target.value)}/></label><p className="admin-hint">Utilisez au moins 12 caractères et évitez un mot de passe déjà employé ailleurs.</p><button className="btn btn-red full-width" type="submit" disabled={!ready||pending||Boolean(error&& !password)}>{pending?'Activation…':'Activer mon compte'} <ArrowRight size={17}/></button></form></div><div className="admin-login-aside"><span>BTM DRIVE</span><h2>Votre accès professionnel.</h2><p>L’activation est personnelle, limitée dans le temps et contrôlée par le serveur.</p><div><ShieldCheck size={18}/> Mot de passe privé et chiffré</div></div></div>
}

export function AdminDashboard() {
  const { user }=useAdmin()
  const reservations=useAdminList(adminClient.reservations,user?.source!=='cms')
  const vehicles=useAdminList(adminClient.vehicles,user?.source!=='cms')
  const pending=reservations.items.filter(item=>item.status==='requested').length
  const active=reservations.items.filter(item=>item.status==='active').length
  const balance=reservations.items.filter(item=>['confirmed','active','completed'].includes(item.status)).reduce((sum,item)=>sum+Math.max(0,item.totalDh-item.paidDh),0)
  const latest=[...reservations.items].sort((a,b)=>new Date(b.startAt).getTime()-new Date(a.startAt).getTime()).slice(0,5)
  return <div className="cb-dashboard">
    <div className="cb-heading"><div><span className="cb-eyebrow">VUE D’ENSEMBLE</span><h1>{`Bonjour ${user?.name.split(' ')[0] ?? ''}.`}</h1><p>Retrouvez les opérations prioritaires de l’agence.</p></div><span className="cb-heading-decoration" aria-hidden="true"/></div>
    <div className="cb-dashboard-stats">
      <StatCard icon={<CalendarDays/>} label="Demandes à traiter" value={reservations.loading||reservations.error?'—':pending.toString()} loading={reservations.loading}/>
      <StatCard icon={<CarFront/>} label="Locations actives" value={reservations.loading||reservations.error?'—':active.toString()} loading={reservations.loading}/>
      <StatCard icon={<CreditCard/>} label="Soldes à encaisser" value={reservations.loading||reservations.error?'—':moneyDh(balance)} loading={reservations.loading}/>
      <StatCard icon={<Users/>} label="Véhicules" value={vehicles.loading||vehicles.error?'—':vehicles.items.length.toString()} loading={vehicles.loading}/>
    </div>
    {reservations.error&&<AdminMessage>{reservations.error}</AdminMessage>}{vehicles.error&&<AdminMessage>{vehicles.error}</AdminMessage>}
    <div className="cb-quick-actions"><Link className="cb-button cb-button-secondary" href="/gestion/reservations"><CalendarDays size={16}/>Réservations<ArrowRight size={14}/></Link><Link className="cb-button cb-button-secondary" href="/gestion/paiements"><CreditCard size={16}/>Encaisser<ArrowRight size={14}/></Link><Link className="cb-button cb-button-secondary" href="/gestion/planning"><CalendarDays size={16}/>Planning<ArrowRight size={14}/></Link></div>
    <div className="cb-dashboard-body">
      <Card className="cb-dashboard-latest"><div className="cb-card-head"><div><span className="cb-eyebrow">SUIVI</span><h2>Réservations récentes</h2></div><Link href="/gestion/reservations" className="cb-text-link">Tout voir <ArrowRight size={15}/></Link></div>
        {reservations.loading?<EmptyState>Chargement des données…</EmptyState>:reservations.error?<EmptyState>Réservations indisponibles pour le moment.</EmptyState>:latest.length===0?<EmptyState icon={<CalendarDays size={24}/>}>Aucune réservation à afficher.</EmptyState>:<>
          <div className="cb-desktop-table"><Table><thead><tr><th>Référence</th><th>Client</th><th>Véhicule</th><th>Départ</th><th>Statut</th><th>Solde</th></tr></thead><tbody>{latest.map(item=><tr key={item.id}><td><strong>{item.reference}</strong></td><td>{item.clientName}</td><td>{item.vehicleName}</td><td>{item.startLabel}</td><td><DashboardStatus value={item.status} label={bookingStatusLabel[item.status]}/></td><td>{moneyDh(Math.max(0,item.totalDh-item.paidDh))}</td></tr>)}</tbody></Table></div>
          <div className="cb-reservation-cards">{latest.map(item=><article className="cb-reservation-card" key={item.id}><div><strong>{item.reference}</strong><DashboardStatus value={item.status} label={bookingStatusLabel[item.status]}/></div><p>{item.clientName}</p><small>{item.vehicleName}</small><footer><small>{item.startLabel}</small><span><small>Solde</small><br/><strong className="cb-amount">{moneyDh(Math.max(0,item.totalDh-item.paidDh))}</strong></span></footer></article>)}</div>
        </>}
      </Card>
      <div className="cb-dashboard-alerts"><AgencyAlerts compact/></div>
    </div>
    <div className="cb-note"><ShieldCheck size={17}/><p>Une demande ne devient confirmée qu’après contrôle de disponibilité et validation par le serveur. Le statut du paiement est distinct de celui de la réservation.</p></div>
  </div>

}

function DashboardStatus({value,label}:{value:string;label:string}){return <Badge tone={value==='completed'?'success':value==='active'?'info':value==='requested'?'warning':'neutral'}>{label}</Badge>}

function casablancaDay(value: string | Date) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-US', { timeZone:'Africa/Casablanca', year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(date)
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? ''
  return `${part('year')}-${part('month')}-${part('day')}`
}

function moveDay(value: string, count: number) {
  const date = new Date(`${value}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export function AdminPlanning() {
  const { items, loading, error } = useAdminList(adminClient.reservations)
  const [firstDay, setFirstDay] = useState('')
  useEffect(() => { setFirstDay(casablancaDay(new Date())) }, [])
  const days = firstDay ? Array.from({ length:7 }, (_, index) => moveDay(firstDay, index)) : []

  return <>
    <AdminHeading eyebrow="EXPLOITATION" title="Planning des départs et retours" description="Suivez les mouvements prévus sur sept jours." action={<Link className="cb-text-link" href="/gestion/reservations">Voir les réservations <ArrowRight size={17}/></Link>}/>
    {error && <AdminMessage>{error}</AdminMessage>}
    <div className="cb-panel">
      <div className="cb-planning-controls">
        <button className="cb-row-action" type="button" disabled={!firstDay} onClick={() => setFirstDay(moveDay(firstDay, -7))}>← Semaine précédente</button>
        <FilterSheet label="À partir du"><label className="cb-filter">À partir du <input type="date" value={firstDay} onChange={event => setFirstDay(event.target.value)}/></label></FilterSheet>
        <button className="cb-row-action" type="button" disabled={!firstDay} onClick={() => setFirstDay(moveDay(firstDay, 7))}>Semaine suivante →</button>
      </div>
      {loading ? <Loading/> : error ? <Empty text="Planning indisponible pour le moment."/> : !firstDay ? <Empty text="Choisissez une date de départ pour afficher le planning."/> :
        <PlanningRail>{days.map(day => {
          const events = items.flatMap(item => [
            ...(item.startDay === day ? [{ type:'Départ', at:item.startAt, item }] : []),
            ...(item.endDay === day ? [{ type:'Retour', at:item.endAt, item }] : []),
          ]).sort((a,b) => new Date(a.at).getTime() - new Date(b.at).getTime())
          const label = new Intl.DateTimeFormat('fr-MA', { weekday:'long', day:'numeric', month:'long', timeZone:'UTC' }).format(new Date(`${day}T12:00:00Z`))
          return <section className="cb-planning-day" key={day}>
            <h2>{label}<small>{events.length} mouvement(s)</small></h2>
            {events.length === 0 ? <p>Aucun départ ni retour prévu.</p> : <ul>{events.map((event, index) => <li key={`${event.item.id}-${event.type}-${index}`}><span className="cb-planning-type">{event.type}</span><strong>{event.item.reference} · {event.item.vehicleName}</strong><span>{event.item.clientName} · {event.type === 'Départ' ? event.item.startLabel : event.item.endLabel}</span><Status value={event.item.status} label={bookingStatusLabel[event.item.status] ?? event.item.status}/></li>)}</ul>}
          </section>
        })}</PlanningRail>}
    </div>
    <div className="cb-note"><ShieldCheck size={19}/><p>Ce planning reprend les départs et retours des réservations transmis par l’API. Le backend doit contrôler la disponibilité et les conflits avant toute confirmation.</p></div>
  </>
}

export function AdminReservations() {
  const [creating,setCreating]=useState(false)
  const [creationMessage,setCreationMessage]=useState('')
  const [createdId,setCreatedId]=useState<string|null>(null)
  return <>
    {creationMessage&&<AdminMessage kind="success">{creationMessage}</AdminMessage>}
    {!creating&&<div className="cb-panel-head"><span/><button className="cb-button cb-button-primary" type="button" onClick={()=>{setCreationMessage('');setCreating(true)}}>Créer une réservation</button></div>}
    {creating?<AdminReservationCreate onCancel={()=>setCreating(false)} onCreated={async(id,reference)=>{setCreatedId(id);setCreationMessage(`Réservation ${reference} créée. Aucun paiement enregistré.`);setCreating(false)}}/>:<ReservationList key={createdId??'initial'} createdId={createdId}/>}
  </>
}

function ReservationList({createdId}:{createdId:string|null}) {
  const [editing,setEditing]=useState(false)
  const detail=useContentReveal()
  const {items,loading,error,refresh}=useAdminList(adminClient.reservations)
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('all')
  const [selectedId,setSelectedId]=useState<string|null>(createdId)
  const [status,setStatus]=useState<BookingStatus>('requested')
  const [notes,setNotes]=useState('')
  const [saving,setSaving]=useState(false)
  const [message,setMessage]=useState('')
  const selected=items.find(item=>item.id===selectedId)
  const selectedStatus=selected?.status,selectedNotes=selected?.notes
  useEffect(()=>{
    const reservation=new URLSearchParams(window.location.search).get('reservation')
    if(reservation)setSelectedId(reservation)
  },[])
  useEffect(()=>{if(selectedStatus){setStatus(selectedStatus);setNotes(selectedNotes||'')}},[selectedId,selectedStatus,selectedNotes])
  useEffect(()=>{const applied=()=>void refresh();window.addEventListener('btm:extension-applied',applied);return()=>window.removeEventListener('btm:extension-applied',applied)},[refresh])
  useEffect(()=>{
    const reservation=new URLSearchParams(window.location.search).get('reservation')
    if(selected&&reservation===selected.id)detail.reveal()
  },[selected,detail.reveal])
  const filtered=useMemo(()=>items.filter(item=>(filter==='all'||item.status===filter)&&`${item.reference} ${item.clientName} ${item.vehicleName}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())),[items,query,filter])
  function select(item:StaffReservation){setSelectedId(item.id);setStatus(item.status);setNotes(item.notes||'');setMessage('');detail.reveal()}
  async function save(){if(!selected)return;setSaving(true);setMessage('');try{await adminClient.updateReservation(selected.id,{status,notes});await refresh();window.dispatchEvent(new CustomEvent('btm:reservation-updated',{detail:{reservationId:selected.id}}));setMessage('Réservation mise à jour.')}catch(cause){setMessage(cause instanceof Error?cause.message:'Mise à jour impossible.')}finally{setSaving(false)}}
return <><AdminHeading eyebrow="EXPLOITATION" title="Réservations" description="Traitez les demandes, suivez les locations et vérifiez les soldes."/>{error&&<AdminMessage>{error}</AdminMessage>}<div className="cb-panel"><div className="cb-toolbar"><label className="cb-search"><Search size={18}/><span className="sr-only">Rechercher une réservation</span><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Référence, client, véhicule…"/></label><FilterSheet label="Statut"><label className="cb-filter">Statut<select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Tous</option>{Object.entries(bookingStatusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></FilterSheet><span className="cb-count">{filtered.length} résultat(s)</span></div>{loading?<Loading/>:filtered.length===0?<Empty text="Aucune réservation ne correspond à votre recherche."/>:<div className="cb-data-wrap"><DataTable><thead><tr><th>Référence</th><th>Client</th><th>Véhicule</th><th>Période</th><th>Statut</th><th>Paiement</th><th></th></tr></thead><tbody>{filtered.map(item=><tr key={item.id}><td><strong>{item.reference}</strong></td><td>{item.clientName}</td><td>{item.vehicleName}</td><td>{item.startLabel}<small>→ {item.endLabel}</small></td><td><Status value={item.status} label={bookingStatusLabel[item.status]}/></td><td><Status value={item.paymentStatus} label={paymentStatusLabel[item.paymentStatus]}/></td><td><button className="cb-row-action" type="button" onClick={()=>select(item)}>Ouvrir</button></td></tr>)}</tbody></DataTable></div>}</div>{selected&&editing&&<AdminReservationAmend key={selected.id} id={selected.id} onCancel={()=>setEditing(false)} onSaved={async()=>{await refresh();setEditing(false);setMessage('Réservation modifiée. Paiements inchangés.')}}/>}{selected&&!editing&&<div className="cb-panel cb-detail" id="reservation-detail" ref={detail.ref} tabIndex={-1} role="region" aria-label={`Dossier ${selected.reference}`}><div className="cb-reservation-top"><div><span className="cb-eyebrow">DOSSIER {selected.reference}</span><h2>{selected.clientName}</h2></div><button className="cb-row-action" type="button" onClick={()=>setSelectedId(null)}>Fermer</button></div><div className="cb-detail-grid"><div><small>Téléphone</small><a href={`tel:${selected.clientPhone}`}>{selected.clientPhone}</a><ContactAction phone={selected.clientPhone}/></div><div><small>Véhicule</small><strong>{selected.vehicleName}</strong></div><div><small>Départ</small><strong>{selected.startLabel}</strong></div><div><small>Retour</small><strong>{selected.endLabel}</strong></div><div><small>Prise en charge</small><strong>{selected.pickupLocation}</strong></div><div><small>Restitution</small><strong>{selected.returnLocation}</strong></div><div><small>Total</small><strong>{moneyDh(selected.totalDh)}</strong></div><div><small>Payé</small><strong>{moneyDh(selected.paidDh)}</strong></div><div><small>Solde restant</small><strong>{moneyDh(Math.max(0,selected.totalDh-selected.paidDh))}</strong></div><div><small>Paiement</small><Status value={selected.paymentStatus} label={paymentStatusLabel[selected.paymentStatus]}/></div></div>{['requested','confirmed'].includes(selected.status)&&new Date(selected.startAt).getTime()>Date.now()&&<button className="cb-button cb-button-secondary" type="button" onClick={()=>{setMessage('');setEditing(true)}}>Modifier la réservation</button>}<details className="cb-accordion" open><summary>Franchise assurance</summary><div className="cb-accordion-content"><FranchiseAssurancePanel key={`guarantee-${selected.id}`} reservationId={selected.id} /></div></details><details className="cb-accordion" open><summary>Contrat et signature du client</summary><div className="cb-accordion-content"><ContractLink key={selected.id} reservation={selected.id}/></div></details><div className="cb-inline" style={{marginBottom:18}}><Link className="cb-button cb-button-ghost" href="/gestion/operations/inspection">État des lieux départ / retour</Link><Link className="cb-button cb-button-ghost" href="/gestion/operations/incident">Accident / amende</Link></div><div className="cb-form-grid"><label>Statut de la réservation<select value={status} onChange={event=>setStatus(event.target.value as BookingStatus)}>{Object.entries(bookingStatusLabel).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Note interne<textarea value={notes} onChange={event=>setNotes(event.target.value)} rows={3}/></label></div><p className="cb-help">La confirmation réserve le véhicule. Avant la remise (En location), le solde de location et la franchise assurance doivent être intégralement reçus et vérifiés. Le serveur contrôle ces conditions.</p>{message&&<AdminMessage kind={message.startsWith('Réservation')?'success':'error'}>{message}</AdminMessage>}<button className="cb-button cb-button-primary" type="button" onClick={save} disabled={saving}>{saving?'Enregistrement…':'Enregistrer les modifications'}</button></div>}</>

}

function VehicleForm({ vehicle, saving, error, onSave, onCancel }: {
  vehicle?: StaffVehicle
  saving: boolean
  error: string
  onSave: (input: VehicleFormInput) => Promise<void>
  onCancel: () => void
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    const text = (name: keyof VehicleFormInput) => String(data.get(name) ?? '').trim()
    const number = (name: keyof VehicleFormInput) => Number(text(name))
    // Explicitly pick writable fields: the displayed status belongs to the server.
    const input: VehicleFormInput = {
      brand: text('brand'),
      model: text('model'),
      registration: text('registration'),
      category: text('category'),
      dailyPriceDh: number('dailyPriceDh'),
      securityDepositDh: number('securityDepositDh'),
      includedKm: number('includedKm'),
      extraKmPriceDh: number('extraKmPriceDh'),
      transmission: text('transmission') as VehicleFormInput['transmission'],
      fuel: text('fuel') as VehicleFormInput['fuel'],
      seats: number('seats'),
      doors: number('doors'),
      luggage: number('luggage'),
      airConditioning: data.has('airConditioning'),
      productionYear: text('productionYear') === '' ? null : number('productionYear'),
      color: text('color'),
      imageUrl: text('imageUrl'),
      descriptionFr: text('descriptionFr'),
      descriptionEn: text('descriptionEn'),
      conditionsFr: text('conditionsFr'),
      conditionsEn: text('conditionsEn'),
      operationalStatus: text('operationalStatus') as VehicleFormInput['operationalStatus'],
    }
    void onSave(input)
  }

  return <form className="cb-form" onSubmit={submit} aria-busy={saving} aria-labelledby="vehicle-form-title">
    <div className="cb-panel-head">
      <h2 id="vehicle-form-title">{vehicle ? `Modifier ${vehicle.brand} ${vehicle.model}` : 'Ajouter un véhicule'}</h2>
      <button className="cb-row-action" type="button" onClick={onCancel} disabled={saving}>Annuler</button>
    </div>
    <p className="cb-help">Les champs marqués d’un astérisque (*) sont obligatoires.</p>
    <fieldset disabled={saving}>
      <legend>Identification</legend>
      <div className="cb-form-grid">
        <label>Marque *<input name="brand" required pattern=".*\S.*" title="Indiquez la marque du véhicule." defaultValue={vehicle?.brand ?? ''} autoFocus/></label>
        <label>Modèle *<input name="model" required pattern=".*\S.*" title="Indiquez le modèle du véhicule." defaultValue={vehicle?.model ?? ''}/></label>
        <label>Immatriculation *<input name="registration" required pattern=".*\S.*" title="Indiquez l’immatriculation du véhicule." defaultValue={vehicle?.registration ?? ''}/></label>
        <label>Catégorie *<input name="category" required pattern=".*\S.*" title="Indiquez la catégorie du véhicule." placeholder="Citadine, Berline, SUV…" defaultValue={vehicle?.category ?? ''}/></label>
        <label>Année de production<input name="productionYear" type="number" min="1950" max={new Date().getFullYear() + 1} step="1" defaultValue={vehicle?.productionYear ?? ''}/></label>
        <label>Couleur<input name="color" defaultValue={vehicle?.color ?? ''}/></label>
        <label>État opérationnel *<select name="operationalStatus" required defaultValue={vehicle?.operationalStatus ?? 'active'} aria-describedby="vehicle-status-hint">
          <option value="active">Actif</option><option value="maintenance">Maintenance</option><option value="inactive">Inactif</option>
        </select></label>
      </div>
      <p className="cb-help" id="vehicle-status-hint">La disponibilité affichée (disponible, réservé ou loué) est calculée à partir des réservations.</p>
    </fieldset>
    <fieldset disabled={saving}>
      <legend>Tarifs et kilométrage</legend>
      <div className="cb-form-grid">
        <label>Tarif journalier (DH) *<input name="dailyPriceDh" type="number" required min="0.01" step="0.01" defaultValue={vehicle?.dailyPriceDh ?? ''}/></label>
        <label>Franchise assurance (DH) *<input name="securityDepositDh" type="number" required min="0.01" step="0.01" defaultValue={vehicle?.securityDepositDh ?? ''}/></label>
        <label>Kilométrage inclus (km) *<input name="includedKm" type="number" required min="0" step="1" defaultValue={vehicle?.includedKm ?? 0}/></label>
        <label>Prix du km supplémentaire (DH) *<input name="extraKmPriceDh" type="number" required min="0" step="0.01" defaultValue={vehicle?.extraKmPriceDh ?? 0}/></label>
      </div>
    </fieldset>
    <fieldset disabled={saving}>
      <legend>Caractéristiques</legend>
      <div className="cb-form-grid">
        <label>Transmission *<select name="transmission" required defaultValue={vehicle?.transmission ?? 'manual'}>
          <option value="manual">Manuelle</option><option value="automatic">Automatique</option>
        </select></label>
        <label>Carburant *<select name="fuel" required defaultValue={vehicle?.fuel ?? 'gasoline'}>
          <option value="gasoline">Essence</option><option value="diesel">Diesel</option><option value="hybrid">Hybride</option><option value="electric">Électrique</option>
        </select></label>
        <label>Nombre de places *<input name="seats" type="number" required min="1" max="9" step="1" defaultValue={vehicle?.seats ?? 5}/></label>
        <label>Nombre de portes *<input name="doors" type="number" required min="2" max="6" step="1" defaultValue={vehicle?.doors ?? 5}/></label>
        <label>Capacité des bagages *<input name="luggage" type="number" required min="0" max="10" step="1" defaultValue={vehicle?.luggage ?? 0}/></label>
        <label className="cb-checkline"><input name="airConditioning" type="checkbox" defaultChecked={vehicle?.airConditioning ?? true}/>Climatisation</label>
      </div>
    </fieldset>
    <fieldset disabled={saving}>
      <legend>Photo et présentation</legend>
      <div className="cb-form-grid">
        <label className="cb-full">URL de l’image<input name="imageUrl" type="url" placeholder="https://…" defaultValue={vehicle?.imageUrl ?? ''} aria-describedby="vehicle-image-hint"/></label>
      </div>
      <p className="cb-help" id="vehicle-image-hint">Renseignez l’URL d’une image déjà hébergée.</p>
      <div className="cb-form-grid">
        <label>Description en français<textarea name="descriptionFr" rows={4} defaultValue={vehicle?.descriptionFr ?? ''}/></label>
        <label>Description en anglais<textarea name="descriptionEn" lang="en" rows={4} defaultValue={vehicle?.descriptionEn ?? ''}/></label>
        <label>Conditions en français<textarea name="conditionsFr" rows={4} defaultValue={vehicle?.conditionsFr ?? ''}/></label>
        <label>Conditions en anglais<textarea name="conditionsEn" lang="en" rows={4} defaultValue={vehicle?.conditionsEn ?? ''}/></label>
      </div>
    </fieldset>
    {error && <AdminMessage>{error}</AdminMessage>}
    <div className="cb-actions">
      <button className="cb-button cb-button-primary" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : vehicle ? 'Enregistrer les modifications' : 'Ajouter le véhicule'}</button>
      <button className="cb-row-action" type="button" onClick={onCancel} disabled={saving}>Annuler</button>
    </div>
  </form>
}

export function AdminVehicles() {
  const formTarget=useContentReveal()
  const { user } = useAdmin()
  const { items, loading, error, refresh } = useAdminList(adminClient.vehicles)
  const [editor, setEditor] = useState<{ vehicle?: StaffVehicle } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [message, setMessage] = useState('')
  const owner = user?.role === 'owner'

  function openForm(vehicle?: StaffVehicle) {
    if (!owner || saving || editor) return
    setEditor({ vehicle })
    formTarget.reveal()
    setSaveError('')
    setMessage('')
  }

  async function save(input: VehicleFormInput) {
    if (!owner || !editor || saving) return
    setSaving(true)
    setSaveError('')
    setMessage('')
    try {
      if (editor.vehicle) await adminClient.updateVehicle(editor.vehicle.id, input)
      else await adminClient.createVehicle(input)
      await refresh()
      setEditor(null)
      setMessage(editor.vehicle ? 'Véhicule mis à jour.' : 'Véhicule ajouté.')
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return <>
    <AdminHeading eyebrow="FLOTTE" title="Véhicules"
      description={owner ? 'Gérez les véhicules, leurs tarifs et leur état opérationnel.' : 'Consultez les véhicules et leur état actuel.'}
      action={owner && <button className="cb-button cb-button-primary" type="button" onClick={() => openForm()} disabled={saving || Boolean(editor)}>Ajouter un véhicule</button>}/>
    {error && <AdminMessage>{error}</AdminMessage>}
    {message && <AdminMessage kind="success">{message}</AdminMessage>}
    {owner && editor && <div className="cb-panel cb-detail" ref={formTarget.ref} tabIndex={-1} role="region" aria-label="Formulaire véhicule">
      <VehicleForm key={editor.vehicle?.id ?? 'new'} vehicle={editor.vehicle} saving={saving} error={saveError} onSave={save} onCancel={() => setEditor(null)}/>
    </div>}
    <div className="cb-panel">
      {loading ? <Loading/> : items.length === 0 ? <Empty text="Aucun véhicule enregistré."/> : <div className="cb-data-wrap">
        <DataTable>
          <thead><tr><th>Véhicule</th><th>Immatriculation</th><th>Catégorie</th><th>Tarif / jour</th><th>État</th>{owner && <th>Actions</th>}</tr></thead>
          <tbody>{items.map(item => <tr key={item.id}>
            <td><strong>{item.brand} {item.model}</strong></td><td>{item.registration || '—'}</td><td>{item.category}</td><td>{moneyDh(item.dailyPriceDh)}</td>
            <td><Status value={item.status} label={vehicleStatusLabel[item.status]}/></td>
            {owner && <td><button className="cb-row-action" type="button" onClick={() => openForm(item)} disabled={saving || Boolean(editor)} aria-label={`Modifier ${item.brand} ${item.model} (${item.registration})`}>Modifier</button></td>}
          </tr>)}</tbody>
        </DataTable>
      </div>}
    </div>
  </>
}

export function AdminClients(){const {items,loading,error}=useAdminList(adminClient.clients);const [query,setQuery]=useState('');const filtered=items.filter(item=>`${item.name} ${item.phone} ${item.email??''}`.toLowerCase().includes(query.toLowerCase()));return <><AdminHeading eyebrow="RELATION CLIENT" title="Clients" description="Coordonnées et historique de location, selon vos autorisations."/>{error&&<AdminMessage>{error}</AdminMessage>}<div className="cb-panel"><div className="cb-toolbar"><label className="cb-search"><Search size={18}/><span className="sr-only">Rechercher un client</span><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nom, téléphone, email…"/></label><span className="cb-count">{filtered.length} client(s)</span></div>{loading?<Loading/>:filtered.length===0?<Empty text="Aucun client à afficher."/>:<div className="cb-data-wrap"><DataTable><thead><tr><th>Nom</th><th>Téléphone</th><th>Email</th><th>Locations</th></tr></thead><tbody>{filtered.map(item=><tr key={item.id}><td><strong>{item.name}</strong></td><td><a href={`tel:${item.phone}`}>{item.phone}</a></td><td>{item.email||'—'}</td><td>{item.reservationCount}</td></tr>)}</tbody></DataTable></div>}</div></>}


export function AdminTeam(){
  const invitation=useContentReveal()
  const invitationLink=useContentReveal()
  const {user}=useAdmin()
  const {items,loading,error,refresh}=useAdminList(adminClient.accounts)
  const [showForm,setShowForm]=useState(false)
  const [name,setName]=useState('')
  const [email,setEmail]=useState('')
  const [pending,setPending]=useState(false)
  const [message,setMessage]=useState('')
  const [messageKind,setMessageKind]=useState<'error'|'success'|'info'>('info')
  const [setupUrl,setSetupUrl]=useState('')

  if(user?.role!=='owner')return <AdminMessage>Accès réservé au propriétaire.</AdminMessage>

  async function invite(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setPending(true);setMessage('');setSetupUrl('')
    try{
      const result=await adminClient.inviteStaff(name.trim(),email.trim())
      setName('');setEmail('');setShowForm(false);setSetupUrl(result.setupUrl)
      invitationLink.reveal()
      setMessage('Invitation créée pour une heure. Copiez le lien et transmettez-le uniquement à la personne concernée.');setMessageKind('success')
      await refresh()
    }catch(cause){setMessage(cause instanceof Error?cause.message:'Invitation impossible.');setMessageKind('error')}
    finally{setPending(false)}
  }

  async function act(item:StaffAccount,action:'suspend'|'reactivate'|'revoke_invitation'|'renew_invitation'|'reset_access'){
    let reason=''
    if(action==='suspend'||action==='revoke_invitation'){
      reason=window.prompt(action==='suspend'?'Motif de la suspension :':'Motif de la révocation :')?.trim()??''
      if(reason.length<3)return
    }else if(action==='reactivate'&&!window.confirm(`Réactiver le compte de ${item.name} ?`)){return}
    setPending(true);setMessage('');setSetupUrl('')
    try{
      const result=await adminClient.updateStaff(item.id,action,reason)
      if(result.setupUrl){setSetupUrl(result.setupUrl);setMessage('Lien sécurisé créé. Copiez-le et transmettez-le uniquement à la personne concernée.');invitationLink.reveal()}
      else setMessage('Le compte a été mis à jour.')
      setMessageKind('success');await refresh()
    }catch(cause){setMessage(cause instanceof Error?cause.message:'Modification impossible.');setMessageKind('error')}
    finally{setPending(false)}
  }

  async function copySetupLink(){
    try{await navigator.clipboard.writeText(setupUrl);setMessage('Lien copié.');setMessageKind('success')}
    catch{setMessage('Copie automatique impossible. Sélectionnez le lien manuellement.');setMessageKind('error')}
  }

  const labels:Record<StaffAccount['status'],string>={invited:'Invité',active:'Actif',suspended:'Suspendu',expired:'Invitation expirée',revoked:'Invitation révoquée'}
  const statusClass:Record<StaffAccount['status'],string>={invited:'pending',active:'available',suspended:'cancelled',expired:'refused',revoked:'cancelled'}

  return <><AdminHeading eyebrow="ADMINISTRATION" title="Équipe" description="Invitez les réceptionnistes et contrôlez leurs accès." action={<button className="cb-button cb-button-primary" type="button" onClick={()=>{setShowForm(!showForm);if(!showForm)invitation.reveal()}} disabled={pending}>{showForm?'Annuler':'Ajouter un membre'}</button>}/>{error&&<AdminMessage>{error}</AdminMessage>}{message&&<AdminMessage kind={messageKind}>{message}</AdminMessage>}{setupUrl&&<div className="cb-panel cb-panel-link" ref={invitationLink.ref} tabIndex={-1} role="region" aria-label="Lien d’activation"><label>Lien personnel à usage unique<input readOnly value={setupUrl} onFocus={event=>event.currentTarget.select()}/></label><button className="cb-button cb-button-primary" type="button" onClick={copySetupLink}>Copier le lien</button><p className="cb-help">Ce lien donne accès au compte. Ne le publiez pas et ne l’envoyez qu’au membre concerné.</p></div>}{showForm&&<div className="cb-panel" ref={invitation.ref} tabIndex={-1} role="region" aria-label="Inviter un réceptionniste"><div className="cb-panel-head"><h2>Inviter un réceptionniste</h2></div><form className="cb-form" onSubmit={invite}><label>Nom complet<input required minLength={2} maxLength={120} value={name} onChange={event=>setName(event.target.value)}/></label><label>Adresse email<input required type="email" autoComplete="off" value={email} onChange={event=>setEmail(event.target.value)}/></label><button className="cb-button cb-button-primary" type="submit" disabled={pending}>{pending?'Création…':'Créer l’invitation'}</button></form><p className="cb-help">Le compte reste bloqué jusqu’à ce que le membre choisisse son mot de passe avec le lien sécurisé.</p></div>}<div className="cb-panel">{loading?<Loading/>:items.length===0?<Empty text="Aucun membre de l’équipe à afficher."/>:<div className="cb-data-wrap"><DataTable><thead><tr><th>Nom</th><th>Connexion</th><th>Rôle</th><th>Compte</th><th>Actions</th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.email}</td><td>{item.role==='owner'?'Propriétaire':'Réceptionniste'}</td><td><Status value={statusClass[item.status]} label={labels[item.status]}/>{item.invitationExpiresAt&&item.status==='invited'&&<small>Expire le {dateTime(item.invitationExpiresAt)}</small>}</td><td className="cb-inline">{item.status==='active'&&item.id!==user.id&&<button className="cb-row-action" type="button" disabled={pending} onClick={()=>void act(item,'suspend')}>Suspendre</button>}{item.status==='suspended'&&<button className="cb-row-action" type="button" disabled={pending} onClick={()=>void act(item,'reactivate')}>Réactiver</button>}{item.status==='invited'&&<button className="cb-row-action" type="button" disabled={pending} onClick={()=>void act(item,'revoke_invitation')}>Révoquer</button>}{(item.status==='expired'||item.status==='revoked')&&<button className="cb-row-action" type="button" disabled={pending} onClick={()=>void act(item,'renew_invitation')}>Nouveau lien</button>}{item.status==='active'&&<button className="cb-row-action" type="button" disabled={pending} onClick={()=>void act(item,'reset_access')}>Réinitialiser l’accès</button>}</td></tr>)}</tbody></DataTable></div>}</div><div className="cb-note"><ShieldCheck size={19}/><p>Les comptes sont activés par un lien personnel, les suspensions sont appliquées côté serveur et toutes les modifications sont auditées. Aucun mot de passe n’est visible par l’agence.</p></div></>
}
