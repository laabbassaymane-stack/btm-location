'use client'

import Image from 'next/image'
import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Archive as ArchiveIcon, Download, FilePlus2, LockKeyhole, LogOut, Moon, Printer, Sun } from 'lucide-react'
import { adminClient } from '@/lib/admin-client'
import { formatCasablanca } from '@/lib/casablanca-time'
import { contractFields, contractPaperFields } from '@/lib/contract-details'
import { AdminLoginPanel } from './admin-login-panel'
import { Avatar, BottomNav, Button } from './carbone/ui'

const endpoint = '/api/gestion/issued-contracts'
type SavedContract = { id: string; reference: string; customer: string; issuedAt: string; issuedBy?: string; legacy?: boolean }

function pdfUrl(item: SavedContract, preview = false) {
  const params = new URLSearchParams({ id: item.id })
  if (item.legacy) params.set('legacy', '1')
  if (preview) params.set('view', '1')
  return `${endpoint}?${params}`
}

function isIOSHomeScreenApp() {
  const iosNavigator = navigator as Navigator & { standalone?: boolean }
  if (iosNavigator.standalone) return true
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  return isIOS && window.matchMedia('(display-mode: standalone)').matches
}

function PdfActions({ item }: { item: SavedContract }) {
  const [showFilesHelp, setShowFilesHelp] = useState(false)
  const [preparedPdf, setPreparedPdf] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [downloadError, setDownloadError] = useState('')
  const download = pdfUrl(item)
  const preview = pdfUrl(item, true)
  const filename = `Contrat-${item.reference.replace(/[^a-z0-9_-]/gi, '-').slice(0, 80)}.pdf`

  async function sharePdf() {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      setDownloadError('Le partage de fichiers est indisponible dans ce navigateur. Téléchargez le PDF pour le joindre.')
      return
    }
    setBusy(true)
    setDownloadError('')
    let file = preparedPdf
    try {
      if (!file) {
        const response = await fetch(download, { cache: 'no-store' })
        if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
          throw new Error('Téléchargement indisponible. Actualisez la page, puis réessayez.')
        }
        file = new File([await response.blob()], filename, { type: 'application/pdf' })
      }
      const shareData = { files: [file] }
      if (!navigator.canShare(shareData)) {
        setDownloadError('Le partage de fichiers est indisponible dans ce navigateur. Téléchargez le PDF pour le joindre.')
        return
      }
      setPreparedPdf(file)
      // A slow fetch can consume the user gesture. The prepared file can be shared on the next tap.
      if (!preparedPdf && navigator.userActivation?.isActive === false) return
      await navigator.share(shareData)
      setPreparedPdf(null)
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        setPreparedPdf(null)
        return
      }
      if (file && !preparedPdf && error instanceof DOMException && error.name === 'NotAllowedError') return
      setDownloadError(error instanceof Error && !(error instanceof DOMException)
        ? error.message
        : 'Le partage est indisponible. Téléchargez le PDF pour le joindre.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <div className="contract-actions">
      <a className="cb-button cb-button-primary" href={`${download}&download=1`} download={filename}
        onClick={() => setShowFilesHelp(isIOSHomeScreenApp())}>
        <Download size={16} aria-hidden="true" /> Télécharger le PDF
      </a>
      <button type="button" className="cb-button cb-button-secondary" disabled={busy} onClick={sharePdf}>
        {busy ? 'Préparation du PDF…' : 'Partager le PDF'}
      </button>
      <a className="cb-button cb-button-secondary" href={preview} target="_blank" rel="noopener noreferrer">
        <Printer size={16} aria-hidden="true" /> Ouvrir pour imprimer
      </a>
    </div>
    {preparedPdf && !busy && !downloadError && <p className="contract-download-help" role="status">
      PDF prêt. Appuyez de nouveau sur Partager le PDF.
    </p>}
    {showFilesHelp && !preparedPdf && !busy && !downloadError && <p className="contract-download-help">
      Si nécessaire, choisissez Enregistrer dans Fichiers depuis le menu de partage.
    </p>}
    {downloadError && <p className="contract-download-help" role="alert">{downloadError}</p>}
  </>
}

function Field({ name, label, type = 'text', required = false, defaultValue }: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string
}) {
  return <label className="cb-field">{label}
    <input name={name} type={type} required={required} defaultValue={defaultValue}
      maxLength={type === 'text' || type === 'tel' || type === 'email' ? 160 : undefined}
      min={type === 'number' ? '0' : undefined} step={type === 'number' ? '0.01' : undefined} />
  </label>
}

function ContractForm({ onSaved }: { onSaved: (item: SavedContract) => void }) {
  const requestId = useRef('')
  const canvas = useRef<HTMLCanvasElement>(null)
  const pointer = useRef<number | null>(null)
  const submitting = useRef(false)
  const [ink, setInk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function draw(event: PointerEvent<HTMLCanvasElement>, start = false) {
    if (busy || (start ? pointer.current !== null : pointer.current !== event.pointerId)) return
    const pad = event.currentTarget
    const context = pad.getContext('2d')
    if (!context) return
    const bounds = pad.getBoundingClientRect()
    const x = (event.clientX - bounds.left) * pad.width / bounds.width
    const y = (event.clientY - bounds.top) * pad.height / bounds.height
    if (start) {
      pointer.current = event.pointerId
      pad.setPointerCapture(event.pointerId)
      context.beginPath()
      context.moveTo(x, y)
      context.strokeStyle = '#172231'
      context.lineWidth = 4
      context.lineCap = 'round'
      context.lineJoin = 'round'
      setInk(true)
    }
    context.lineTo(x, y)
    context.stroke()
  }

  function stop(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerId === pointer.current) pointer.current = null
  }

  function clearInk() {
    const pad = canvas.current
    pad?.getContext('2d')?.clearRect(0, 0, pad.width, pad.height)
    setInk(false)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const form = new FormData(event.currentTarget)
    setError('')
    if (ink && form.get('consent') !== 'on') {
      setError('Confirmez la signature dessinée ou effacez-la pour signer sur papier.')
      return
    }
    if (ink && canvas.current) form.set('signature', canvas.current.toDataURL('image/png'))
    requestId.current ||= crypto.randomUUID()
    form.set('requestId', requestId.current)
    submitting.current = true
    setBusy(true)
    try {
      const response = await fetch(endpoint, { method: 'POST', body: form })
      const item = await response.json()
      if (!response.ok) throw new Error(item.message)
      onSaved(item)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Enregistrement indisponible. Réessayez.')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return <form onSubmit={save}>
    <fieldset className="contract-form" disabled={busy}>
      <section className="cb-card contract-panel" aria-labelledby="renter-label">
        <h2 id="renter-label">Locataire</h2>
        <div className="contract-grid">
          <Field name="customer" label="Nom et prénom" required />
          <Field name="phone" label="Téléphone" type="tel" required />
          <Field name="driverIdentity" label="CIN" />
          <Field name="driverLicense" label="Numéro de permis" />
        </div>
      </section>
      <section className="cb-card contract-panel" aria-labelledby="rental-label">
        <h2 id="rental-label">Location</h2>
        <div className="contract-grid">
          <Field name="vehicleName" label="Marque et modèle" required />
          <Field name="registration" label="Immatriculation" required />
          <Field name="pickupAt" label="Départ (heure du Maroc)" type="datetime-local" required />
          <Field name="returnAt" label="Retour (heure du Maroc)" type="datetime-local" required />
          <Field name="pickupLocation" label="Lieu de départ" defaultValue="Agence à Casablanca" required />
          <Field name="returnLocation" label="Lieu de retour" defaultValue="Agence à Casablanca" required />
          <Field name="dailyRate" label="Tarif par jour (DH)" type="number" required />
          <Field name="total" label="Total (DH)" type="number" required />
          <Field name="insuranceExcess" label="Franchise assurance (DH)" type="number" required />
        </div>
      </section>
      <details className="cb-card contract-panel contract-disclosure">
        <summary>Informations complémentaires</summary>
        <div className="contract-grid">
          <Field name="email" label="E-mail du locataire" type="email" />
          <Field name="includedKm" label="Kilométrage inclus par jour" type="number" />
          <Field name="extraKm" label="Kilomètre supplémentaire (DH)" type="number" />
          {Object.entries(contractFields).filter(([key]) =>
            !['vehicleName', 'registration', 'insuranceExcess', 'driverIdentity', 'driverLicense', 'fuel'].includes(key)
            && !key.startsWith('partner')).map(([key, label]) => (
              <Field key={key} name={key} label={label}
                type={/^extension[12]$/.test(key) ? 'datetime-local' : /Km$|^(advance|balance)\d$/.test(key) ? 'number' :
                  /Date$|Expiry$|^paymentDate\d$/.test(key) ? 'date' : 'text'} />
            ))}
          <label className="cb-field">Carburant
            <select name="fuel" defaultValue=""><option value="">Choisir</option>
              {['0', '1/4', '1/2', '3/4', '4/4'].map(level => <option key={level}>{level}</option>)}
            </select>
          </label>
        </div>
        <div className="contract-checks">
          {Object.entries(contractPaperFields).map(([key, label]) =>
            <label className="cb-check" key={key}><input type="checkbox" name={key} />{label}</label>)}
        </div>
      </details>
      <details className="cb-card contract-panel contract-disclosure">
        <summary>Signature du locataire (facultative)</summary>
        <p>Le locataire peut signer ici ou sur le contrat imprimé.</p>
        <canvas ref={canvas} width={640} height={190} aria-label="Zone de signature du locataire"
          onPointerDown={event => draw(event, true)} onPointerMove={event => draw(event)}
          onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} />
        {ink && <div className="contract-checks">
          <label className="cb-check"><input type="checkbox" name="consent" /> J’accepte d’apposer ma signature sur ce contrat.</label>
          <Button onClick={clearInk}>Effacer la signature</Button>
        </div>}
      </details>
      <div className="contract-save">
        {error && <p className="contract-error" role="alert">{error}</p>}
        <p id="contract-save-note">Après enregistrement, le contrat ne peut plus être modifié.</p>
        <Button variant="primary" type="submit" aria-describedby="contract-save-note">
          <LockKeyhole size={17} aria-hidden="true" />{busy ? 'Enregistrement…' : 'Enregistrer le contrat'}
        </Button>
      </div>
    </fieldset>
  </form>
}

function Archive({ saved, canRemove, onRemoveSaved }: {
  saved: SavedContract | null; canRemove: boolean; onRemoveSaved: () => void
}) {
  const [items, setItems] = useState<SavedContract[] | null>(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [removed, setRemoved] = useState(false)
  const [pending, setPending] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(removed ? `${endpoint}?removed=1` : endpoint, { cache: 'no-store', signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.message)
        setItems(data.items)
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Archives indisponibles.')
      }
    }
    void load()
    return () => controller.abort()
  }, [removed, retry])

  async function changeArchive(item: SavedContract) {
    if (pending) return
    if (!removed && !window.confirm(`Retirer le contrat n° ${item.reference} de la liste ? Vous pourrez le restaurer.`)) return
    setPending(true)
    setActionError('')
    try {
      const params = new URLSearchParams({ id: item.id, action: removed ? 'restore' : 'remove' })
      const result = await fetch(`${endpoint}?${params}`, { method: 'PATCH' })
      if (!result.ok) throw new Error((await result.json()).message)
      setItems(values => values?.filter(value => value.id !== item.id) ?? null)
      if (item.id === saved?.id) onRemoveSaved()
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Action indisponible. Réessayez.')
    } finally {
      setPending(false)
    }
  }

  function archiveAction(item: SavedContract) {
    return canRemove && <Button variant="ghost" disabled={pending} onClick={() => void changeArchive(item)}>
      {removed ? 'Restaurer' : 'Supprimer de la liste'}
    </Button>
  }
  return <>
    {canRemove && <Button variant="ghost" disabled={pending} onClick={() => {
      setItems(null); setError(''); setActionError(''); setRemoved(value => !value)
    }}>{removed ? 'Voir les contrats enregistrés' : 'Voir les contrats supprimés'}</Button>}
    {actionError && <p role="alert" className="contract-error">{actionError}</p>}
    {saved && !removed && <section className="cb-card contract-panel contract-saved">
      <h2 role="status"><LockKeyhole size={17} aria-hidden="true" /> Contrat enregistré et verrouillé</h2>
      <p>{saved.customer} · {saved.reference}</p>
      <PdfActions key={saved.id} item={saved} />
      {archiveAction(saved)}
    </section>}
    {error && <div className="cb-card contract-panel">
      <p role="alert" className="contract-error">{error}</p>
      <Button onClick={() => { setError(''); setRetry(retry + 1) }}>Réessayer</Button>
    </div>}
    {!items && !error && <p role="status">Chargement des contrats…</p>}
    {items?.length === 0 && <p>{removed ? 'Aucun contrat supprimé.' : 'Aucun contrat enregistré.'}</p>}
    {items && <ul className="contract-archive">
      {items.filter(item => item.id !== saved?.id).map(item => <li className="cb-card contract-panel" key={item.id}>
        <h2>{item.customer}</h2>
        <p>{item.reference} · {formatCasablanca(item.issuedAt)}{item.issuedBy && ` · ${item.issuedBy}`}</p>
        <PdfActions item={item} />
        {archiveAction(item)}
      </li>)}
    </ul>}
  </>
}

export function ContractWorkspace({ staff }: { staff: { name: string; role: string } | null }) {
  const [page, setPage] = useState<'new' | 'archive'>('new')
  const [saved, setSaved] = useState<SavedContract | null>(null)
  const [logoutError, setLogoutError] = useState('')
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  useEffect(() => {
    try {
      if (localStorage.getItem('btm:carbone:theme') === 'light') setTheme('light')
    } catch { /* Storage is optional. */ }
  }, [])

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try { localStorage.setItem('btm:carbone:theme', next) } catch { /* Storage is optional. */ }
  }

  async function logout() {
    setLogoutError('')
    try {
      await adminClient.logout()
      window.location.replace('/')
    } catch {
      setLogoutError('Déconnexion indisponible. Réessayez.')
    }
  }

  function navigate(next: 'new' | 'archive') {
    setPage(next)
    window.scrollTo(0, 0)
  }

  if (!staff) return <AdminLoginPanel contracts onAuthenticated={() => window.location.replace('/')} />

  const sections = [
    { id: 'new', label: 'Nouveau contrat', icon: FilePlus2 },
    { id: 'archive', label: 'Contrats enregistrés', icon: ArchiveIcon },
  ] as const
  const navigation = sections.map(({ id, label, icon: Icon }) => (
    <button type="button" className="cb-nav-link contract-nav-link" key={id}
      aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
      <Icon size={17} aria-hidden="true" /><span>{label}</span>
    </button>
  ))
  const title = page === 'new' ? sections[0].label : sections[1].label
  const brand = <>
    <Image src="/btm-drive-logo.jpg" alt="" width={48} height={48} unoptimized />
    <span className="cb-brand-copy"><strong>BTM DRIVE</strong><small>ESPACE CONTRATS</small></span>
  </>

  return <div className="cb-app contract-app" data-carbone-theme={theme}>
    <aside className="cb-sidebar">
      <div className="cb-brand">{brand}</div>
      <nav aria-label="Contrats"><div className="cb-nav-group">{navigation}</div></nav>
      <div className="cb-sidebar-footer">
        <button type="button" onClick={logout}><LogOut size={16} aria-hidden="true" /><span>Se déconnecter</span></button>
      </div>
    </aside>
    <div className="cb-content">
      <header className="cb-topbar">
        <div className="contract-brand-mobile">{brand}</div>
        <div className="cb-breadcrumb"><span>Contrats</span></div>
        <div className="cb-header-tools">
          <Button variant="ghost" className="cb-icon-button" onClick={toggleTheme} aria-label={`Mode ${theme === 'dark' ? 'clair' : 'sombre'}`}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </Button>
          <Button variant="ghost" className="cb-icon-button contract-logout-mobile" onClick={logout} aria-label="Se déconnecter"><LogOut size={18} /></Button>
          <span className="cb-profile-copy">{staff.name}<small>{staff.role === 'owner' ? 'Propriétaire' : 'Réceptionniste'}</small></span>
          <Avatar name={staff.name} role={staff.role} />
        </div>
      </header>
      <main className="cb-page contracts-main">
        {logoutError && <p className="contract-error" role="alert">{logoutError}</p>}
        <div className="cb-heading"><h1>{title}</h1></div>
        <div hidden={page !== 'new'}>
          <ContractForm key={saved?.id ?? 'first'} onSaved={item => { setSaved(item); navigate('archive') }} />
        </div>
        {page === 'archive' && <Archive saved={saved} canRemove={staff.role === 'owner'} onRemoveSaved={() => setSaved(null)} />}
      </main>
    </div>
    <BottomNav aria-label="Contrats">{navigation}</BottomNav>
  </div>
}
