'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {AdminHeading,AdminMessage,useAdmin} from './admin-shell'
import {operationRequest} from './operations-page'
import {operationModules,type AgencyAlert} from '@/lib/operations'
import type {FinancialNotificationFeed} from '@/lib/financial-notifications'
import {moneyDh} from '@/lib/admin-types'
export function AgencyAlerts({compact=false}:{compact?:boolean}){
 const {user}=useAdmin(),[alerts,setAlerts]=useState<AgencyAlert[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true),[filter,setFilter]=useState('all')
 async function load(){
  const [operations,financial]=await Promise.allSettled([
   operationRequest<{alerts:AgencyAlert[]}>('/api/gestion/operations?mode=alerts'),
   operationRequest<FinancialNotificationFeed>('/api/gestion/financial-notifications'),
  ])
  const operational=operations.status==='fulfilled'?operations.value.alerts:[]
  const financialAlerts:AgencyAlert[]=financial.status==='fulfilled'?financial.value.items.map(item=>({
   id:`financial-${item.id}`,
   severity:item.ownerOnly?'urgent':'warning',
   title:item.title,
   detail:`${item.reservationReference} · ${item.description}`,
   href:item.href,
   action:item.ownerOnly?'Décider':'Vérifier',
  })):[]
  setAlerts([...operational,...financialAlerts].sort((a,b)=>['urgent','warning','info'].indexOf(a.severity)-['urgent','warning','info'].indexOf(b.severity)))
  setError(operations.status==='rejected'&&financial.status==='rejected'?'Alertes indisponibles.':operations.status==='rejected'?'Certaines alertes opérationnelles sont temporairement indisponibles.':financial.status==='rejected'?'Certaines alertes financières sont temporairement indisponibles.':'')
  setLoading(false)
 }
 useEffect(()=>{void load();const interval=setInterval(()=>void load(),60000);return()=>clearInterval(interval)},[])
 const shown=(filter==='all'?alerts:alerts.filter(a=>a.severity===filter)).slice(0,compact?5:undefined)
 const counts={urgent:alerts.filter(a=>a.severity==='urgent').length,warning:alerts.filter(a=>a.severity==='warning').length,info:alerts.filter(a=>a.severity==='info').length}
 return <>{!compact&&<AdminHeading eyebrow="SUIVI QUOTIDIEN" title="Alertes de l’agence" description="Demandes, paiements, départs, retours, retards, signatures et échéances. Mise à jour chaque minute pendant l’ouverture de la page."/>}<div className="admin-card"><div className="admin-card-head"><h2>{compact?'À traiter en priorité':'Événements et échéances'} <small>({alerts.length})</small></h2>{compact?<Link href="/gestion/alertes" className="admin-text-link">Toutes les alertes</Link>:<button type="button" className="btn btn-ghost" onClick={()=>void load()}>Actualiser</button>}</div>{compact&&!loading&&<div className="priority-summary" aria-label="Résumé des priorités"><span className="urgent"><strong>{counts.urgent}</strong> urgent{counts.urgent===1?'':'es'}</span><span className="warning"><strong>{counts.warning}</strong> à vérifier</span><span className="info"><strong>{counts.info}</strong> mouvement{counts.info===1?'':'s'}</span></div>}{error&&<AdminMessage>{error}</AdminMessage>}{loading?<p role="status">Chargement des alertes…</p>:<>{!compact&&<label className="cms-field">Afficher<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Toutes</option><option value="urgent">Urgentes</option><option value="warning">À vérifier</option><option value="info">Mouvements du jour</option></select></label>}{!shown.length&&!error&&<p>Aucune alerte pour ce filtre.</p>}{shown.map(alert=><Link className={`operation-alert ${alert.severity}`} href={alert.href} key={alert.id}><span className="operation-alert-copy"><strong>{alert.title}</strong><span>{alert.detail}</span></span><b className="operation-alert-action">{alert.action??'Ouvrir'}</b></Link>)}</>}</div>{!compact&&<div className="operation-module-links">{Object.entries(operationModules).filter(([,m])=>!m.ownerOnly||user?.role==='owner').map(([kind,m])=><Link key={kind} href={`/gestion/operations/${kind}`}><strong>{m.title}</strong><span>{m.description}</span></Link>)}</div>}</>
}
type Row={id:string;name:string;registration:string;revenue:number;cost:number;cashCost:number;margin:number;days:number}
export function AgencyFinance(){
 const {user}=useAdmin(),[rows,setRows]=useState<Row[]>([]),[from,setFrom]=useState(''),[to,setTo]=useState(''),[error,setError]=useState(''),[loading,setLoading]=useState(true),[applied,setApplied]=useState({from:'',to:''})
 async function load(){setLoading(true);setError('');try{const d=await operationRequest<{rows:Row[]}>(`/api/gestion/operations?mode=finance&from=${from}&to=${to}`);setRows(d.rows);setApplied({from,to})}catch(e){setError(e instanceof Error?e.message:'Rapport indisponible.')}finally{setLoading(false)}}
 useEffect(()=>{void load()},[])
 const total=rows.reduce((n,r)=>({revenue:n.revenue+r.revenue,cost:n.cost+r.cost,cashCost:n.cashCost+r.cashCost,margin:n.margin+r.margin}),{revenue:0,cost:0,cashCost:0,margin:0})
 const exportUrl=`/api/gestion/operations?mode=export&from=${applied.from}&to=${applied.to}`
 return <><AdminHeading eyebrow="GESTION FINANCIÈRE" title="Dépenses et rentabilité" description="Encaissements réels, coûts engagés et coûts payés par véhicule. Les paiements de démonstration sont exclus."/>{user?.role!=='owner'?<AdminMessage>Accès réservé au propriétaire.</AdminMessage>:<>{error&&<AdminMessage>{error}</AdminMessage>}<div className="admin-card"><form className="cms-inline" onSubmit={e=>{e.preventDefault();void load()}}><label className="cms-field">Du<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="cms-field">Au<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><button className="btn btn-dark" disabled={loading}>Calculer</button></form><p className="admin-hint">Les encaissements suivent leur date de règlement ; les coûts suivent la date enregistrée. La marge affichée est un indicateur de suivi et dépend des dépenses saisies.</p></div><div className="operation-summary"><div><small>Encaissements réels</small><strong>{moneyDh(total.revenue)}</strong></div><div><small>Coûts engagés</small><strong>{moneyDh(total.cost)}</strong></div><div><small>Coûts payés</small><strong>{moneyDh(total.cashCost)}</strong></div><div><small>Marge de suivi</small><strong>{moneyDh(total.margin)}</strong></div></div><div className="admin-card">{loading?<p role="status">Calcul du rapport…</p>:<div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Véhicule</th><th>Encaissements</th><th>Coûts engagés</th><th>Coûts payés</th><th>Marge</th><th>Jours réservés</th></tr></thead><tbody>{rows.map(row=><tr key={row.id}><td><strong>{row.name}</strong><small>{row.registration}</small></td><td>{moneyDh(row.revenue)}</td><td>{moneyDh(row.cost)}</td><td>{moneyDh(row.cashCost)}</td><td>{moneyDh(row.margin)}</td><td>{row.days}</td></tr>)}</tbody></table></div>}</div><div className="admin-card"><h2>Exports pour le suivi et la comptabilité</h2><div className="cms-inline">{[['finance','Rentabilité'],['payments','Paiements réels'],['expense','Dépenses'],['invoice','Factures'],['partner','Partenaires'],['extraPayment','Règlements complémentaires']].map(([scope,label])=><a key={scope} className="btn btn-ghost" href={`${exportUrl}&scope=${scope}`} download>{label} CSV</a>)}</div><div className="cms-inline" style={{marginTop:18}}><Link className="btn btn-red" href="/gestion/operations/expense">Saisir une dépense</Link><Link className="btn btn-dark" href="/gestion/operations/invoice">Émettre une facture</Link><Link className="btn btn-ghost" href="/gestion/operations/extraPayment">Règlements des frais de retour</Link></div></div></>}</>
}
