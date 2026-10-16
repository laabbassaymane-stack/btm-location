'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { AdminHeading, AdminMessage, useAdmin } from './admin-shell'
import type { AgencySignature } from '@/lib/agency-signature'

export function SignatureEditor() {
  const {user}=useAdmin()
  const canvas=useRef<HTMLCanvasElement>(null)
  const drawing=useRef(false)
  const strokes=useRef<string[]>([])
  const [record,setRecord]=useState<AgencySignature|null>(null)
  const [history,setHistory]=useState<Omit<AgencySignature,'image'>[]>([])
  const [image,setImage]=useState('')
  const [name,setName]=useState('')
  const [role,setRole]=useState('Représentant de l’agence')
  const [reason,setReason]=useState('')
  const [enabled,setEnabled]=useState(false)
  const [contractEnabled,setContractEnabled]=useState(false)
  const [contractTerms,setContractTerms]=useState('')
  const [termsApproved,setTermsApproved]=useState(false)
  const [contracts,setContracts]=useState<{id:string;reference:string;client:string;signedAt:string;hash:string}[]>([])
  const [authorized,setAuthorized]=useState(false)
  const [loading,setLoading]=useState(true)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  async function load() {
    setLoading(true);setError('')
    try {
      const response=await fetch('/api/gestion/signature',{cache:'no-store'})
      const data=await response.json()
      if(!response.ok)throw new Error(data.message)
      setRecord(data.signature);setHistory(data.history);setImage(data.signature?.image??'')
      setName(data.signature?.name??user?.name??'');setRole(data.signature?.role??'Représentant de l’agence');setEnabled(data.signature?.enabled??false)
      setContractEnabled(data.signature?.contractEnabled??false);setContractTerms(data.signature?.contractTerms??'');setTermsApproved(false)
      const archive=await fetch('/api/gestion/contracts',{cache:'no-store'});if(archive.ok)setContracts((await archive.json()).items)
      setAuthorized(false);setReason('');strokes.current=[]
    }catch(cause){setError(cause instanceof Error?cause.message:'Chargement impossible.')}
    finally{setLoading(false)}
  }
  useEffect(()=>{if(user?.role==='owner')void load()},[user?.role])
  useEffect(()=>{
    const ctx=canvas.current?.getContext('2d');if(!ctx)return
    ctx.clearRect(0,0,800,260)
    if(image){const picture=new Image();picture.onload=()=>{ctx.clearRect(0,0,800,260);const scale=Math.min(800/picture.width,260/picture.height);ctx.drawImage(picture,(800-picture.width*scale)/2,(260-picture.height*scale)/2,picture.width*scale,picture.height*scale)};picture.src=image;return()=>{picture.onload=null}}
  },[image,loading])
  function point(event:PointerEvent<HTMLCanvasElement>){const rect=event.currentTarget.getBoundingClientRect();return{x:(event.clientX-rect.left)*800/rect.width,y:(event.clientY-rect.top)*260/rect.height}}
  function start(event:PointerEvent<HTMLCanvasElement>){if(saving)return;event.preventDefault();const ctx=canvas.current?.getContext('2d');if(!ctx)return;strokes.current.push(canvas.current!.toDataURL('image/png'));strokes.current=strokes.current.slice(-25);drawing.current=true;event.currentTarget.setPointerCapture(event.pointerId);const p=point(event);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineWidth=3;ctx.strokeStyle='#18202b';ctx.lineCap='round';ctx.lineJoin='round';ctx.lineTo(p.x+.1,p.y+.1);ctx.stroke();setMessage('')}
  function move(event:PointerEvent<HTMLCanvasElement>){if(!drawing.current)return;const ctx=canvas.current?.getContext('2d');const p=point(event);ctx?.lineTo(p.x,p.y);ctx?.stroke()}
  function end(){if(!drawing.current)return;drawing.current=false;setImage(canvas.current!.toDataURL('image/png'));setAuthorized(false)}
  async function upload(file?:File){if(!file)return;setError('');try{if(file.type!=='image/png'||file.size>250_000)throw new Error('Choisissez un PNG de 250 Ko maximum.');const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error('Lecture impossible.'));reader.readAsDataURL(file)});const picture=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('PNG illisible.'));img.src=data});if(picture.width>1600||picture.height>800)throw new Error('Image limitée à 1600 × 800 pixels.');setImage(data);setAuthorized(false);setMessage('');strokes.current=[]}catch(cause){setError(cause instanceof Error?cause.message:'Import impossible.')}}
  async function save(){setSaving(true);setError('');setMessage('');try{const response=await fetch('/api/gestion/signature',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({image,name,role,enabled,authorized,reason,contractEnabled,contractTerms,termsApproved,revision:record?.revision??0})});const data=await response.json();if(!response.ok)throw new Error(data.message);await load();setMessage('Signature enregistrée. Les documents déjà émis conservent leur signature.')}catch(cause){setError(cause instanceof Error?cause.message:'Enregistrement impossible.')}finally{setSaving(false)}}
  if(user?.role!=='owner')return <AdminMessage>Accès réservé au propriétaire.</AdminMessage>
  const contractSettings=<div className="cb-panel"><h2>Contrats de location</h2><p>Les contrats sont proposés après confirmation de la réservation. Le signataire de l’agence autorise l’apposition de sa signature sur ces contrats.</p><label className="cb-control">Conditions complètes de location<textarea rows={12} maxLength={20000} value={contractTerms} onChange={e=>{setContractTerms(e.target.value);setTermsApproved(false);setAuthorized(false)}}/></label><p className="cb-help">Précisez documents et permis requis, âge, assurance et franchise assurance, kilométrage, état des lieux, carburant, retards, annulation, accidents et restitution.</p><label className="cb-checkline"><input type="checkbox" checked={contractEnabled} onChange={e=>{setContractEnabled(e.target.checked);setAuthorized(false)}}/> Activer les contrats avec les deux signatures</label>{contractEnabled&&<label className="cb-checkline"><input type="checkbox" checked={termsApproved} onChange={e=>setTermsApproved(e.target.checked)}/> Les conditions ont été validées par l’agence pour ses locations.</label>}<h3>Contrats signés</h3>{contracts.length?<ul className="cb-timeline">{contracts.map(c=><li key={c.id}><span>{c.reference} · {c.client}<small>{new Date(c.signedAt).toLocaleString('fr-MA')} · Empreinte {c.hash.slice(0,16)}…</small></span><a href={`/api/gestion/contracts?id=${encodeURIComponent(c.id)}`} className="cb-button cb-button-ghost" download>PDF signé</a></li>)}</ul>:<p>Aucun contrat signé.</p>}</div>
  return <><AdminHeading eyebrow="DOCUMENTS" title="Signature de l’agence" description="Enregistrez la signature du représentant autorisé pour les PDF remis aux clients."/>{error&&<AdminMessage>{error}</AdminMessage>}{message&&<AdminMessage kind="success">{message}</AdminMessage>}{!loading&&contractSettings}{loading?<p role="status">Chargement…</p>:<><div className="cb-panel"><h2>Signature et signataire</h2><p>Dessinez avec la souris, le doigt ou un stylet, ou importez un PNG. Cette signature graphique est apposée sur les justificatifs de paiement ; elle n’atteste pas la signature du client.</p><div className="cb-form-grid"><label className="cb-control">Nom du signataire<input value={name} maxLength={120} onChange={e=>{setName(e.target.value);setAuthorized(false)}}/></label><label className="cb-control">Fonction<input value={role} maxLength={120} onChange={e=>{setRole(e.target.value);setAuthorized(false)}}/></label></div><canvas ref={canvas} width={800} height={260} className="cb-signature-canvas" aria-label="Zone de dessin de la signature" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}/><div className="cb-inline"><button type="button" className="cb-button cb-button-secondary" disabled={saving||!strokes.current.length} onClick={()=>{setImage(strokes.current.pop()??'');setAuthorized(false)}}>Annuler le dernier trait</button><button type="button" className="cb-button cb-button-ghost" disabled={saving} onClick={()=>{setImage('');strokes.current=[];setAuthorized(false)}}>Effacer le dessin</button><label className="cb-upload">Importer un PNG<input type="file" accept="image/png" disabled={saving} onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/></label></div><p className="cb-help">Effacer le dessin prépare une nouvelle signature. Pour retirer la signature des prochains documents, désactivez son apposition puis enregistrez.</p><label className="cb-checkline"><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);setAuthorized(false)}}/> Apposer automatiquement sur les nouveaux justificatifs</label><label className="cb-control">Motif de la modification<input value={reason} minLength={2} maxLength={120} onChange={e=>setReason(e.target.value)} placeholder="Création, remplacement, suspension…"/></label><label className="cb-checkline"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> Je suis autorisé à utiliser cette signature et j’autorise ce réglage d’apposition.</label><div><button type="button" className="cb-button cb-button-primary" disabled={saving||!image||!authorized||reason.trim().length<2||name.trim().length<2||role.trim().length<2} onClick={()=>void save()}>{saving?'Enregistrement…':'Enregistrer la signature'}</button> <button type="button" className="cb-button cb-button-ghost" disabled={saving} onClick={()=>void load()}>Recharger la version enregistrée</button></div></div><div className="cb-panel"><h2>Historique</h2><p>Les anciennes versions sont conservées. Modifier la signature ne modifie pas les exemplaires déjà émis.</p>{history.length?<ul className="cb-timeline">{history.map(item=><li key={item.revision}><span>Version {item.revision} · {item.enabled?'Activée':'Suspendue'} · {item.name}<small>{new Date(item.updatedAt).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})} · {item.reason}</small></span></li>)}</ul>:<p>Aucune signature enregistrée.</p>}</div></>}</>
}
