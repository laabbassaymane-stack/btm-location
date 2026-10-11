'use client'
import {DataTable} from './carbone/data-table'
import { useEffect, useState, type FormEvent } from 'react'
import { AdminHeading, AdminMessage, useAdmin } from './admin-shell'
import { auditCategories, type AuditHistory, type AuditEvent } from '@/lib/audit-history'
import { useContentReveal } from '@/lib/use-content-reveal'

const empty={reference:'',actor:'',category:'',from:'',to:''}
export function AdminHistory() {
  const {user}=useAdmin()
  const [draft,setDraft]=useState(empty),[filters,setFilters]=useState(empty)
  const [cursor,setCursor]=useState<number|null>(null),[pages,setPages]=useState<(number|null)[]>([])
  const [data,setData]=useState<AuditHistory|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0)
  const [actors,setActors]=useState<AuditHistory['actors']>([])
  const [selected,setSelected]=useState<AuditEvent|null>(null)
  const detail=useContentReveal()
  useEffect(()=>{
    if(user?.role!=='owner')return
    const controller=new AbortController()
    setLoading(true);setError('');setData(null);setSelected(null)
    const params=new URLSearchParams(filters);if(cursor)params.set('cursor',String(cursor))
    void fetch(`/api/gestion/history?${params}`,{credentials:'same-origin',cache:'no-store',signal:controller.signal})
      .then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.message||'Historique indisponible.');return body as AuditHistory})
      .then(body=>{if(!controller.signal.aborted){setData(body);if(body.actors.length)setActors(body.actors)}})
      .catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Historique indisponible.')})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false)})
    return()=>controller.abort()
  },[user?.role,filters,cursor,revision])
  if(user?.role!=='owner')return <AdminMessage>Historique réservé au propriétaire.</AdminMessage>
  function apply(event:FormEvent){event.preventDefault();setCursor(null);setPages([]);setFilters({...draft});setRevision(value=>value+1)}
  return <>
    <AdminHeading eyebrow="CONTRÔLE PROPRIÉTAIRE" title="Historique sécurisé" description="Qui a fait quoi, quand et pourquoi — réservations, paiements et franchise assurance."/>
    <div className="cb-panel"><form className="cb-form" onSubmit={apply}><div className="cb-form-grid">
      <label>Dossier (référence complète)<input placeholder="BTM-0ED936D813" maxLength={44} value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value})}/></label>
      <label>Type d’opération<select value={draft.category} onChange={e=>setDraft({...draft,category:e.target.value})}><option value="">Tous</option>{Object.entries(auditCategories).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>Auteur<select value={draft.actor} onChange={e=>setDraft({...draft,actor:e.target.value})}><option value="">Tous (y compris le serveur)</option>{actors.map(actor=><option key={actor.id} value={actor.id}>{actor.name}</option>)}</select></label>
      <label>Du (Casablanca)<input type="date" value={draft.from} onChange={e=>setDraft({...draft,from:e.target.value})}/></label>
      <label>Au (Casablanca, inclus)<input type="date" value={draft.to} onChange={e=>setDraft({...draft,to:e.target.value})}/></label>
    </div><div className="cb-panel-head"><button className="cb-button cb-button-primary" disabled={loading} type="submit">Afficher l’historique</button><button className="cb-row-action" disabled={loading} type="button" onClick={()=>{setDraft(empty);setFilters({...empty});setCursor(null);setPages([])}}>Réinitialiser les filtres</button></div></form></div>
    {error&&<AdminMessage>{error}</AdminMessage>}
    <div className="cb-panel">{loading?<p role="status">Chargement de l’historique…</p>:!data?null:!data.items.length?<p>Aucune opération enregistrée pour ces filtres.</p>:<div className="cb-data-wrap"><DataTable paginate={false}><thead><tr><th>Date · Casablanca</th><th>Auteur</th><th>Dossier</th><th>Opération</th><th>Motif</th><th></th></tr></thead><tbody>{data.items.map(item=><tr key={item.id}><td>{item.atLabel}</td><td>{item.actor}</td><td><strong>{item.reference}</strong></td><td>{item.action}<small>{item.category}</small></td><td>{item.reason||'Non renseigné'}</td><td><button className="cb-row-action" onClick={()=>{setSelected(item);detail.reveal()}}>Détails</button></td></tr>)}</tbody></DataTable></div>}
      <div className="cb-panel-head"><button className="cb-row-action" disabled={loading||!pages.length} onClick={()=>{setCursor(pages.at(-1)??null);setPages(value=>value.slice(0,-1))}}>← Plus récentes</button><span>Page {pages.length+1} · 50 opérations maximum</span><button className="cb-row-action" disabled={loading||!data?.nextCursor} onClick={()=>{setPages(value=>[...value,cursor]);setCursor(data!.nextCursor)}}>Plus anciennes →</button></div>
    </div>
    {selected&&<div className="cb-panel cb-detail" ref={detail.ref} tabIndex={-1} role="region" aria-label="Détails de l’opération"><div className="cb-panel-head"><h2>{selected.action}</h2><button className="cb-row-action" onClick={()=>setSelected(null)}>Fermer</button></div><p>{selected.reference} · {selected.actor} · {selected.atLabel}</p><p>Motif : {selected.reason||'Non renseigné dans cet événement.'}</p>{selected.changes.length?<div className="cb-data-wrap"><DataTable paginate={false}><thead><tr><th>Détail</th><th>Avant</th><th>Après</th></tr></thead><tbody>{selected.changes.map((change,index)=><tr key={index}><td>{change.label}</td><td>{change.before}</td><td>{change.after}</td></tr>)}</tbody></DataTable></div>:<p>Aucune valeur détaillée disponible pour cet événement.</p>}</div>}
    <p className="cb-help">Lecture seule : aucune modification ni suppression depuis cet écran. Seules les actions déjà enregistrées dans l’audit sont visibles; les opérations anciennes ne sont pas reconstituées. Les événements automatiques associés peuvent apparaître en plus de l’action métier.</p>
  </>
}
