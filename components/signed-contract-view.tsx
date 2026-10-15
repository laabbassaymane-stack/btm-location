'use client'

import { useEffect, useState } from 'react'
import { dateTime } from '@/lib/admin-types'
import { AdminMessage } from './admin-shell'

export function SignedContractView({ reservation }: { reservation: string }) {
  const [state, setState] = useState<{ loading: boolean; signedAt?: string; method?:string; error?: string }>({ loading: true })
  const endpoint = `/api/gestion/contracts/signed?reservation=${encodeURIComponent(reservation)}`

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(endpoint, { cache: 'no-store', signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(data.message || 'Contrat indisponible.')
        if (!controller.signal.aborted) setState({ loading: false, signedAt: data.signedContract?.signedAt,method:data.signedContract?.method })
      } catch (error) {
        if (!controller.signal.aborted) setState({ loading: false, error: error instanceof Error ? error.message : 'Contrat indisponible.' })
      }
    }
    void load()
    return () => controller.abort()
  }, [endpoint])

  return <section className="cb-subpanel" aria-label="Contrat signé">
    <h3>Contrat signé</h3>
    {state.loading ? <p role="status">Chargement du contrat…</p> : state.error ? <AdminMessage>{state.error}</AdminMessage> : state.signedAt ? <>
      <p>{state.method==='paper'?'Signé sur papier — enregistré':'Signé électroniquement'} le {dateTime(state.signedAt)}. Consultation uniquement : ce contrat ne peut plus être modifié.</p>
      <div className="cb-toolbar">
        <a className="cb-button cb-button-secondary" href={`${endpoint}&pdf=1&preview=1`} target="_blank" rel="noopener noreferrer">Consulter le contrat signé</a>
        <a className="cb-button cb-button-secondary" href={`${endpoint}&pdf=1`}>Télécharger le PDF signé</a>
      </div>
    </> : <p>Aucun contrat signé disponible. Contactez le propriétaire pour sa préparation et sa signature.</p>}
  </section>
}
