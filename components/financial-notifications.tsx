'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AdminHeading, AdminMessage } from './admin-shell'
import { financialNotificationLabels, type FinancialNotificationFeed } from '@/lib/financial-notifications'

export function FinancialNotifications(){
  const [data,setData]=useState<FinancialNotificationFeed|null>(null)
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0)
  const [filter,setFilter]=useState<'all'|'verification'|'owner'>('all')
  useEffect(()=>{
    const controller=new AbortController()
    setLoading(true);setError('')
    void fetch('/api/gestion/financial-notifications',{credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.message||'Alertes indisponibles.');return body as FinancialNotificationFeed})
      .then(body=>{if(!controller.signal.aborted)setData(body)})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Alertes indisponibles.')})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[revision])
  const items=(data?.items??[]).filter(item=>filter==='all'||(filter==='owner'?item.ownerOnly:!item.ownerOnly))
  return <>
    <AdminHeading eyebrow="SUIVI FINANCIER" title="Alertes financières" description="Virements à vérifier et décisions financières encore en attente." action={<button className="btn btn-dark" type="button" disabled={loading} onClick={()=>setRevision(value=>value+1)}>Actualiser</button>}/>
    {error&&<AdminMessage>{error}</AdminMessage>}
    <div className="admin-stats">
      <div className="admin-stat"><small>Total en attente</small><strong>{loading?'—':data?.counts.total??0}</strong></div>
      <div className="admin-stat"><small>Vérifications équipe</small><strong>{loading?'—':data?.counts.verification??0}</strong></div>
      <div className="admin-stat"><small>Décisions propriétaire</small><strong>{loading?'—':data?.counts.ownerDecision??0}</strong></div>
    </div>
    <div className="admin-card">
      <div className="admin-toolbar"><label className="admin-filter">Afficher<select value={filter} onChange={event=>setFilter(event.target.value as typeof filter)}><option value="all">Toutes les alertes</option><option value="verification">Virements à vérifier</option><option value="owner">Décisions propriétaire</option></select></label><span className="admin-count">{items.length} alerte(s)</span></div>
      {loading?<p role="status">Chargement des alertes financières…</p>:!items.length?<p>Aucune action financière en attente pour ce filtre.</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Date · Casablanca</th><th>Dossier</th><th>Type</th><th>Action attendue</th><th></th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td>{item.dateLabel}</td><td><strong>{item.reservationReference}</strong></td><td>{financialNotificationLabels[item.kind]}</td><td><strong>{item.title}</strong><small>{item.description}</small></td><td><Link className="admin-row-button" href={item.href}>Ouvrir les paiements</Link></td></tr>)}</tbody></table></div>}
    </div>
    <p className="admin-hint">Cette page est une liste de suivi en lecture seule. La vérification ou la décision reste effectuée dans Paiements avec les contrôles existants.</p>
  </>
}
