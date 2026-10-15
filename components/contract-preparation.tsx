'use client'
import {useState} from 'react'
import {contractFields,contractPaperFields,missingContractDetails,type ContractDetails} from '@/lib/contract-details'
import {useContentReveal} from '@/lib/use-content-reveal'
import {contractDateInput} from '@/lib/signature-workflow'

type SignedContract={id:string;signedAt:string;method?:string}
export function ContractPreparation({reservation,onSaved,onDirty}:{reservation:string;onSaved:()=>void;onDirty?:()=>void}){
 const [details,setDetails]=useState<ContractDetails>({}),[defaults,setDefaults]=useState<ContractDetails>({})
 const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[failed,setFailed]=useState(false)
 const [signedContract,setSignedContract]=useState<SignedContract|null>(null)
 const [reusedFrom,setReusedFrom]=useState('')
 const [period,setPeriod]=useState<{pickupAt?:string;returnAt?:string}>({})
 const feedback=useContentReveal<HTMLParagraphElement>()
 const locked=Boolean(signedContract)
 async function refresh(){
  const r=await fetch(`/api/gestion/contracts?reservation=${encodeURIComponent(reservation)}&details=1`,{cache:'no-store'}),d=await r.json()
  if(!r.ok)throw new Error(d.message)
  if(d.prefillWarning)setMessage(d.prefillWarning);setReusedFrom(d.reusedFrom??'');if(d.reusedFrom)onDirty?.();setPeriod({pickupAt:d.pickupAt,returnAt:d.returnAt});setDetails(d.details);setDefaults(d.defaults??{});setSignedContract(d.signedContract??null);setLoaded(true)
 }
 async function load(){
  setBusy(true);setMessage('');setFailed(false)
  try{await refresh()}catch(e){setLoaded(false);setFailed(true);setMessage(e instanceof Error?e.message:'Chargement impossible.');feedback.reveal()}finally{setBusy(false)}
 }
 async function save(){
  if(locked||busy)return
  setBusy(true);setMessage('');setFailed(false)
  try{
   const r=await fetch('/api/gestion/contracts',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({reservation,details})}),d=await r.json()
   if(!r.ok){
    // Signing can happen in another tab while this form remains open.
    if(r.status===409){try{await refresh()}catch{setLoaded(false)}}
    throw new Error(d.message||'Enregistrement impossible.')
   }
   setMessage('Informations enregistrées. Le prochain contrat reprend ces données.');onSaved()
  }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:'Enregistrement impossible.')}
  finally{setBusy(false);feedback.reveal()}
 }
 return <details className="cb-subpanel" onToggle={e=>{if(e.currentTarget.open&&!busy)void load()}}>
  <summary>Préparer le contrat BTM DRIVE</summary>
  <p>Le véhicule, les noms, dates, lieux et tarifs sont repris depuis la réservation. Complétez les informations du conducteur avant signature. Les informations de l’agence partenaire restent internes et ne figurent pas sur le contrat client. Un contrat signé ne peut plus être modifié.</p>
  {signedContract&&<p className="cb-screen-message info" role="status">Contrat signé — non modifiable. {signedContract.method==='paper'?'Signé sur papier — enregistré':'Signé'} le {new Date(signedContract.signedAt).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})}. <a href={`/api/gestion/contracts?id=${encodeURIComponent(signedContract.id)}`} download>Télécharger le contrat signé en PDF</a></p>}
  {busy&&!loaded&&<p role="status">Chargement du contrat…</p>}
  {loaded&&<>
   {!locked&&reusedFrom&&<p className="cb-screen-message info">Informations du conducteur préremplies depuis {reusedFrom}. Vérifiez les documents actuels, corrigez si nécessaire puis enregistrez. Aucune pièce n’est marquée vérifiée automatiquement.</p>}
   {!locked&&missingContractDetails(details,new Date(),period.returnAt,period.pickupAt).length>0&&<p className="cb-screen-message info">À compléter avant la signature : {missingContractDetails(details,new Date(),period.returnAt,period.pickupAt).join(', ')}.</p>}
   <button className="cb-button cb-button-ghost" type="button" disabled={busy||locked} onClick={()=>{setDetails({...details,...defaults});onDirty?.()}}>Reprendre les données du véhicule réservé</button>
   <div className="cb-form-grid">{Object.entries(contractFields).map(([key,label])=>{const dateField=['driverLicenseDate','driverLicenseExpiry','secondLicenseDate','secondLicenseExpiry'].includes(key);const raw=String(details[key as keyof ContractDetails]??'');return <label className="cb-control" key={key}>{label}{key.startsWith('partner')&&<small>Usage interne uniquement — absent du contrat client</small>}{dateField&&raw&&!contractDateInput(raw)&&<small role="alert">Date enregistrée invalide : choisissez une date puis enregistrez.</small>}<input type={dateField?'date':'text'} maxLength={500} disabled={busy||locked} value={dateField?contractDateInput(raw):raw} onChange={e=>{setDetails({...details,[key]:e.target.value});onDirty?.()}}/></label>})}</div>
   <h4>Documents et accessoires remis</h4>
   {Object.entries(contractPaperFields).map(([key,label])=><label className="cb-checkline" key={key}><input type="checkbox" disabled={busy||locked} checked={details[key as keyof typeof contractPaperFields]??false} onChange={e=>{setDetails({...details,[key]:e.target.checked});onDirty?.()}}/>{label}</label>)}
  </>}
  {message&&<p className={failed?'cb-screen-message error':'cb-screen-message info'} role={failed?'alert':'status'} ref={feedback.ref} tabIndex={-1}>{message}</p>}
  {loaded&&<button className="cb-button cb-button-primary" type="button" disabled={busy||locked} onClick={()=>void save()}>{locked?'Contrat signé — non modifiable':busy?'Enregistrement…':'Enregistrer les informations du contrat'}</button>}
  {!loaded&&!busy&&failed&&<button className="cb-button cb-button-ghost" type="button" onClick={()=>void load()}>Réessayer le chargement</button>}
 </details>
}
