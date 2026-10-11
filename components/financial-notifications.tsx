'use client'
import {FilterSheet} from './carbone/filter-sheet'
import {DataTable} from './carbone/data-table'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { AdminHeading, AdminMessage } from './admin-shell'
import { financialNotificationLabels, type FinancialNotificationFeed } from '@/lib/financial-notifications'

export function FinancialNotifications(){
  const [data,setData]=useState<FinancialNotificationFeed|null>(null)
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[revision,setRevision]=useState(0)
  const [filter,setFilter]=useState<'all'|'verification'|'owner'>('all')
  const [page,setPage]=useState(1)
  useEffect(()=>{
    const controller=new AbortController()
    setLoading(true);setError('')
    const params=new URLSearchParams({filter,page:String(page)})
    void fetch(`/api/gestion/financial-notifications?${params}`,{credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.message||'Alertes indisponibles.');return body as FinancialNotificationFeed})
      .then(body=>{if(!controller.signal.aborted){setData(body);if(page>body.pagination.totalPages)setPage(body.pagination.totalPages)}})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Alertes indisponibles.')})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[filter,page,revision])
  const items=data?.items??[]
  const pagination=data?.pagination
  const first=pagination&&pagination.total?(pagination.page-1)*pagination.pageSize+1:0
  const last=pagination?Math.min(pagination.total,pagination.page*pagination.pageSize):0
  return <>
    <AdminHeading eyebrow="SUIVI FINANCIER" title="Alertes financières" description="Virements à vérifier et décisions financières encore en attente." action={<button className="cb-button cb-button-secondary" type="button" disabled={loading} onClick={()=>setRevision(value=>value+1)}>Actualiser</button>}/>
    {error&&<AdminMessage>{error}</AdminMessage>}
    <div className="cb-summary-grid">
      <div className="cb-summary-stat"><small>Total en attente</small><strong>{loading?'—':data?.counts.total??0}</strong></div>
      <div className="cb-summary-stat"><small>Vérifications équipe</small><strong>{loading?'—':data?.counts.verification??0}</strong></div>
      <div className="cb-summary-stat"><small>Décisions propriétaire</small><strong>{loading?'—':data?.counts.ownerDecision??0}</strong></div>
    </div>
    <div className="cb-panel">
      <div className="cb-toolbar"><FilterSheet label="Afficher"><label className="cb-filter">Afficher<select value={filter} onChange={event=>{setFilter(event.target.value as typeof filter);setPage(1)}}><option value="all">Toutes les alertes</option><option value="verification">Virements à vérifier</option><option value="owner">Décisions propriétaire</option></select></label></FilterSheet><span className="cb-count">{loading?'Chargement…':`${first}–${last} sur ${pagination?.total??0} alerte(s)`}</span></div>
      {loading?<p role="status">Chargement des alertes financières…</p>:!items.length?<p>Aucune action financière en attente pour ce filtre.</p>:<div className="cb-data-wrap"><DataTable paginate={false}><thead><tr><th>Date · Casablanca</th><th>Dossier</th><th>Type</th><th>Action attendue</th><th></th></tr></thead><tbody>{items.map(item=><tr key={item.id}><td>{item.dateLabel}</td><td><strong>{item.reservationReference}</strong></td><td>{financialNotificationLabels[item.kind]}</td><td><strong>{item.title}</strong><small>{item.description}</small></td><td><Link className="cb-row-action" href={item.href}>Ouvrir les paiements</Link></td></tr>)}</tbody></DataTable></div>}
      {!loading&&pagination&&pagination.totalPages>1&&<div className="cb-toolbar" style={{marginTop:18,marginBottom:0}}><button className="cb-button cb-button-ghost" type="button" disabled={pagination.page<=1} onClick={()=>setPage(value=>Math.max(1,value-1))}>Page précédente</button><span className="cb-count">Page {pagination.page} sur {pagination.totalPages}</span><button className="cb-button cb-button-ghost" type="button" disabled={pagination.page>=pagination.totalPages} onClick={()=>setPage(value=>value+1)}>Page suivante</button></div>}
    </div>
    <p className="cb-help">Cette page est une liste de suivi en lecture seule. La vérification ou la décision reste effectuée dans Paiements avec les contrôles existants.</p>
  </>
}
