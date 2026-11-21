'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { adminClient } from '@/lib/admin-client'
import type { StaffUser } from '@/lib/admin-types'

export function AdminLoginPanel({ contracts = false, configurationError, onAuthenticated }: {
  contracts?: boolean
  configurationError?: string
  onAuthenticated: (user: StaffUser) => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      const { user } = await adminClient.login(String(fields.get('email')).trim(), String(fields.get('password')))
      onAuthenticated(user)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Connexion impossible.')
      setPending(false)
    }
  }

  return <main className="admin-login-page">
    <div className="admin-login-card">
      {contracts ? <div className="admin-login-brand contract-login-brand">
        <Image src="/btm-drive-logo.jpg" alt="" width={84} height={84} priority unoptimized />
        <span>BTM <b>DRIVE</b><small>ESPACE CONTRATS</small></span>
      </div> : <Link href="/" className="admin-login-brand">BTM <b>DRIVE</b><small>ESPACE DE GESTION</small></Link>}
      <span className="admin-eyebrow">ACCÈS ÉQUIPE</span>
      <h1>Bienvenue à l’agence.</h1>
      <p>{contracts ? 'Connectez-vous avec votre compte pour créer et consulter les contrats de location.' : 'Connectez-vous avec le compte fourni par le propriétaire. Votre rôle détermine les actions disponibles.'}</p>
      {configurationError && <p className="admin-message" role="alert">{configurationError}</p>}
      {error && <p className="admin-message" role="alert">{error}</p>}
      <form onSubmit={submit}>
        <label>Adresse de connexion<input name="email" type="email" autoComplete="username" required /></label>
        <label>Mot de passe<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn btn-red full-width" type="submit" disabled={pending}>
          {pending ? 'Connexion en cours…' : 'Se connecter'} <ArrowRight size={17} aria-hidden="true" />
        </button>
      </form>
      {!contracts && <Link className="admin-back-link" href="/">← Retour au site public</Link>}
    </div>
    <div className="admin-login-aside">
      <span>BTM DRIVE</span>
      <h2>{contracts ? 'Vos contrats, au même endroit.' : 'Vos opérations, au même endroit.'}</h2>
      <p>{contracts ? 'Remplissez, enregistrez et imprimez vos contrats de location.' : 'Demandes, réservations, véhicules et paiements selon vos autorisations.'}</p>
      <div><ShieldCheck size={18} aria-hidden="true" /> {contracts ? 'Accès réservé à l’équipe' : 'Accès contrôlé par le backend'}</div>
    </div>
  </main>
}
