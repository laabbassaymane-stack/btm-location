'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Compass, CalendarDays, CarFront, CheckCircle2, ClipboardList, ArrowRight } from 'lucide-react'
import type { StaffUser } from '@/lib/admin-types'
import { adminLessons } from '@/lib/admin-onboarding'
import { Button, Modal } from './carbone/ui'
import { GuidedTour, type TourStep } from './admin-guided-tour'

function storageRead(key: string) { try { return localStorage.getItem(key) } catch { return null } }
function storageWrite(key: string, value: string) { try { localStorage.setItem(key, value) } catch { /* Optional storage. */ } }
function userKey(user: StaffUser) { return `btm:first-steps:v2:${user.id}:${user.source ?? 'backend'}:${user.role}` }

export function AdminOnboarding({ user, pathname, pages, onCreate }: { user: StaffUser; pathname: string; pages: { href: string; label: string }[]; onCreate: () => void }) {
  const lesson = adminLessons[pathname]
  const page = pages.find(item => item.href === pathname)
  const available = Boolean(lesson && (page || pathname === '/gestion/sauvegardes' && user.role === 'owner' && user.source !== 'cms'))
  const [welcome, setWelcome] = useState(false)
  const [slide, setSlide] = useState(0)
  const [tour, setTour] = useState(false)
  const [checklist, setChecklist] = useState(false)
  const [checked, setChecked] = useState<string[]>([])
  const entry = useRef<HTMLDivElement>(null)
  const base = userKey(user), key = `${base}:${pathname}`
  useEffect(() => {
    if (!available) return
    let values: unknown = []
    try { values = JSON.parse(storageRead(`${base}:checklist`) ?? '[]') } catch { /* Ignore invalid preferences. */ }
    setChecked(Array.isArray(values) ? values.filter((value): value is string => typeof value === 'string') : [])
    const first = storageRead(`${base}:welcome`) !== 'seen'
    setWelcome(first); setTour(!first && storageRead(key) !== 'seen')
  }, [available, base, key])
  const steps = useMemo<TourStep[]>(() => {
    if (!lesson) return []
    const result: TourStep[] = [
      { title: 'Se déplacer dans votre espace', text: 'Cliquez sur une page dans le menu. Sur mobile, les raccourcis sont en bas ; Plus ouvre les autres rubriques autorisées.', selector: '.cb-sidebar nav a[aria-current="page"], .cb-bottom-nav' },
      { title: page?.label ?? 'Votre page', text: lesson.purpose, selector: '.cb-page-heading h1, .cb-page h1' },
      { title: 'Votre première action', text: lesson.steps[0], selector: '.cb-page .cb-search input, .cb-page .cb-toolbar input, .cb-page-heading .cb-button, .cb-page .cb-panel' },
      { title: 'Choisir et vérifier', text: lesson.steps[1], selector: '.cb-page .cb-toolbar button, .cb-page .cb-toolbar select, .cb-page .cb-data-wrap, .cb-page .cb-panel, .cb-page details' },
    ]
    if (pages.some(item => item.href === '/gestion/reservations') && ['/gestion', '/gestion/reservations'].includes(pathname)) result.push({ title: 'Créer votre premier dossier', text: 'Cliquez sur Nouvelle réservation pour ouvrir le formulaire. L’aide vous montrera ensuite quoi choisir et quoi renseigner, champ par champ.', selector: '.cb-header-create, .cb-fab', action: { label: 'Ouvrir le formulaire guidé', run: () => { storageWrite(key, 'seen'); setTour(false); onCreate() } } })
    return result
  }, [lesson, page?.label, pathname, pages, key, onCreate])
  const tasks = [
    { href: '/gestion/planning', label: 'Repérer les départs et retours dans le planning' },
    { href: '/gestion/vehicules', label: 'Vérifier les véhicules et leurs informations' },
    { href: '/gestion/reservations', label: 'Découvrir le formulaire de réservation' },
    { href: '/gestion/paiements', label: 'Comprendre les paiements et la garantie' },
    ...(user.role === 'owner' ? [{ href: '/gestion/signature', label: 'Vérifier la signature de l’agence' }, { href: '/gestion/equipe', label: 'Vérifier les accès de l’équipe' }] : [{ href: '/gestion/operations/inspection', label: 'Découvrir les états des lieux' }]),
  ].filter(task => pages.some(item => item.href === task.href))
  function finish() { storageWrite(key, 'seen'); setTour(false) }
  function startTour() { storageWrite(`${base}:welcome`, 'seen'); setWelcome(false); setTour(true) }
  function closeWelcome() { storageWrite(`${base}:welcome`, 'seen'); storageWrite(key, 'seen'); setWelcome(false) }
  function toggle(href: string) { const next = checked.includes(href) ? checked.filter(item => item !== href) : [...checked, href]; setChecked(next); storageWrite(`${base}:checklist`, JSON.stringify(next)) }
  if (!available || !lesson) return null
  return <>
    <div ref={entry} className="btm-tour-entry"><span><Compass size={18} aria-hidden="true"/>Découvrez cette page, étape par étape.</span><Button variant="ghost" onClick={() => setTour(true)}>Premiers pas</Button><Button variant="ghost" aria-expanded={checklist} onClick={() => setChecklist(!checklist)}><ClipboardList size={16}/>Ma checklist ({tasks.filter(task => checked.includes(task.href)).length}/{tasks.length})</Button><Button variant="ghost" onClick={() => { setSlide(0); setWelcome(true) }}>Revoir l’accueil</Button></div>
    {checklist && <section className="btm-checklist" aria-label="Checklist de prise en main"><h2>Vos premières étapes</h2><p>Cochez les étapes quand vous vous sentez prêt. Vous pouvez revenir dessus à tout moment.</p>{tasks.map(task => <div key={task.href}><label><input type="checkbox" checked={checked.includes(task.href)} onChange={() => toggle(task.href)}/>{task.label}</label><Link href={task.href}>Découvrir<ArrowRight size={14} aria-hidden="true"/></Link></div>)}{tasks.length > 0 && tasks.every(task => checked.includes(task.href)) && <p role="status"><CheckCircle2 size={18}/>Prise en main terminée. Les visites restent disponibles sur chaque page.</p>}</section>}
    <Modal open={welcome} onClose={closeWelcome} title="Bienvenue chez BTM DRIVE">
      <div className="btm-welcome"><span className="btm-tour-progress">Découverte {slide + 1} / 2 · {user.role === 'owner' ? 'Propriétaire' : 'Réceptionniste'}</span><div className="btm-welcome-visual" aria-hidden="true">{slide === 0 ? <><CalendarDays/><ArrowRight/><CarFront/></> : <><Compass/><ArrowRight/><CheckCircle2/></>}</div><h3>{slide === 0 ? 'Votre journée, au même endroit' : 'Apprenez directement sur les pages'}</h3><p>{slide === 0 ? 'Retrouvez vos locations, votre planning et les tâches à traiter. Votre menu présente les pages accessibles à votre rôle.' : 'Les bulles montrent où cliquer et comment remplir les champs. Une checklist vous aide à préparer vos premières étapes.'}</p><div className="btm-tour-actions"><Button variant="ghost" onClick={closeWelcome}>Plus tard</Button>{slide > 0 && <Button variant="secondary" onClick={() => setSlide(0)}>Précédent</Button>}<Button variant="primary" onClick={() => slide === 0 ? setSlide(1) : startTour()}>{slide === 0 ? 'Continuer' : 'Commencer la visite'}<ArrowRight size={16}/></Button></div></div>
    </Modal>
    {tour && entry.current?.closest<HTMLElement>('.cb-app') && <GuidedTour host={entry.current.closest<HTMLElement>('.cb-app')!} label="Visite guidée de la page" steps={steps} onClose={finish}/>}
  </>
}

const reservationSteps: TourStep[] = [
  { title: 'Choisir l’origine', text: 'Sélectionnez Téléphone pour une demande reçue par appel, ou À l’agence si le client est présent.', selector: '[data-tour="booking-origin"]' },
  { title: 'Choisir le client', text: 'Choisissez un client existant dans la liste, ou laissez Nouveau client pour saisir ses coordonnées. Cela évite de recréer une fiche existante.', selector: '[data-tour="booking-customer"]' },
  { title: 'Écrire le nom complet', text: 'Saisissez le prénom et le nom du client, par exemple « Amine El Idrissi ». Pour un client existant, le nom est déjà renseigné.', selector: '[data-tour="booking-name"]' },
  { title: 'Renseigner les coordonnées', text: 'Écrivez le numéro de téléphone réel du client. L’adresse email est facultative. Vérifiez ces informations avec lui.', selector: '[data-tour="booking-phone"]' },
  { title: 'Sélectionner les dates', text: 'Choisissez les heures de départ et de retour, en heure de Casablanca. Prévoyez entre 3 et 90 jours complets. La disponibilité est vérifiée après une période valide.', selector: '[data-tour="booking-dates"]' },
  { title: 'Choisir le retour', text: 'Renseignez la date et l’heure de retour après le départ. Une fois la période valide, le site vérifie les disponibilités.', selector: '[data-tour="booking-return"]' },
  { title: 'Choisir la prise en charge', text: 'Sélectionnez le lieu où le client prend le véhicule. Si vous choisissez une livraison, renseignez aussi l’adresse demandée.', selector: '[data-tour="booking-pickup"]' },
  { title: 'Choisir la restitution', text: 'Sélectionnez le lieu où le client rendra le véhicule. Vérifiez avec lui si ce lieu diffère du départ.', selector: '[data-tour="booking-dropoff"]' },
  { title: 'Choisir le véhicule', text: 'Sélectionnez un véhicule disponible pour ces dates. Les véhicules indisponibles ne peuvent pas être choisis après vérification.', selector: '[data-tour="booking-vehicle"]' },
  { title: 'Choisir le montant prévu', text: 'Choisissez acompte ou totalité selon les options proposées. Ce choix indique le montant prévu ; aucun paiement n’est encaissé dans ce formulaire.', selector: '[data-tour="booking-payment"]' },
  { title: 'Choisir le statut', text: 'Une Demande ne bloque pas la voiture ; Confirmée réserve les dates. Choisissez le statut qui correspond à votre accord avec le client.', selector: '[data-tour="booking-status"]' },
  { title: 'Écrire une note utile', text: 'Ajoutez si nécessaire une consigne dans la note interne, par exemple une heure d’arrivée annoncée par le client.', selector: '[data-tour="booking-note"]' },
  { title: 'Relire avant la création', text: 'Vérifier le récapitulatif affiche le prix lorsque les dates et le véhicule sont valides. Relisez ensuite les informations avant de créer. Terminer ferme seulement cette aide.', selector: '[data-tour="booking-review"]' },
]
export function ReservationFormHelp({ user }: { user: StaffUser | null }) {
  const entry = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const key = user ? `${userKey(user)}:reservation-form` : ''
  useEffect(() => { if (key) setOpen(storageRead(key) !== 'seen') }, [key])
  function finish() { storageWrite(key, 'seen'); setOpen(false) }
  const host = entry.current?.closest<HTMLElement>('dialog') ?? entry.current?.closest<HTMLElement>('.cb-app')
  return <><div ref={entry} className="btm-form-help"><Button variant="ghost" onClick={() => setOpen(true)}><Compass size={16}/>Me guider dans le formulaire</Button></div>{open && host && <GuidedTour host={host} label="Visite guidée du formulaire" steps={reservationSteps} onClose={finish}/>}</>
}
