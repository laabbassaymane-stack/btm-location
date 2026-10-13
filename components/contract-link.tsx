'use client'
import {useRef,useState} from 'react'
import {ContractPreparation} from './contract-preparation'
import {useAdmin,AdminMessage} from './admin-shell'
import {SignedContractView} from './signed-contract-view'
import {boundedJsonRequest} from '@/lib/bounded-request'
import {signatureWhatsAppUrl} from '@/lib/signature-workflow'

export function ContractLink({reservation}:{reservation:string}) {
  const {user}=useAdmin()
  const [link,setLink]=useState<{url:string;reference:string}|null>(null)
  const [reviewed,setReviewed]=useState(false)
  const [dirty,setDirty]=useState(false)
  const revision=useRef(0)
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  function invalidate(){revision.current++;setLink(null);setReviewed(false);setMessage('')}
  async function load(){
    setBusy(true);invalidate()
    const attempt=revision.current
    try {
      const {response,body}=await boundedJsonRequest(`/api/gestion/contracts?reservation=${encodeURIComponent(reservation)}&ready=1`,{cache:'no-store'})
      if(!response.ok)throw new Error(body.message||'Contrat indisponible.')
      const url=new URL(body.url,window.location.origin)
      if(url.origin!==window.location.origin)throw new Error('Origine du lien invalide.')
      signatureWhatsAppUrl(url.href,body.reference)
      if(attempt!==revision.current)return
      setLink({url:url.href,reference:body.reference})
    } catch(cause){setMessage(cause instanceof Error?cause.message:'Lien indisponible.')}
    finally{setBusy(false)}
  }
  if(user?.role==='receptionist')return <SignedContractView key={reservation} reservation={reservation}/>
  if(user?.role!=='owner')return null
  return <div className="cb-subpanel">
    <h3>Contrat et signature du client</h3>
    <ContractPreparation reservation={reservation} onSaved={()=>{invalidate();setDirty(false)}} onDirty={()=>{invalidate();setDirty(true)}}/>
    <p className="cb-help">Complétez et enregistrez le contrat, puis vérifiez le conducteur, le véhicule et les conditions. Choisissez ensuite WhatsApp ou la signature à l’agence.</p>
    {dirty&&<p className="cb-help" role="status">Enregistrez les modifications du contrat avant de proposer la signature.</p>}
    <button className="cb-button cb-button-secondary" type="button" disabled={busy||dirty} onClick={()=>void load()}>{busy?'Vérification…':'Vérifier le contrat avant signature'}</button>
    {message&&<AdminMessage>{message}</AdminMessage>}
    {link&&<>
      <label className="cb-checkline"><input type="checkbox" checked={reviewed} onChange={event=>setReviewed(event.target.checked)}/>J’ai vérifié l’identité du locataire et les données du contrat enregistré.</label>
      <div className="cb-actions">
        {reviewed?<>
          <a className="cb-button cb-button-primary" href={signatureWhatsAppUrl(link.url,link.reference)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Envoyer pour signature via WhatsApp</a>
          <a className="cb-button cb-button-secondary" href={link.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">Signer à l’agence</a>
        </>:<><button className="cb-button cb-button-primary" disabled>Envoyer pour signature via WhatsApp</button><button className="cb-button cb-button-secondary" disabled>Signer à l’agence</button></>}
      </div>
      <p className="cb-help">WhatsApp ouvre un message préparé : sélectionnez uniquement le locataire et envoyez-le vous-même. Aucun envoi automatique. À l’agence, remettez l’écran au locataire pour lecture, consentement et signature. Ce lien est personnel ; ne le transférez pas à un tiers.</p>
      <details><summary>Autre méthode : copier le lien personnel</summary><button className="cb-button cb-button-ghost" type="button" disabled={!reviewed} onClick={()=>navigator.clipboard.writeText(link.url).then(()=>setMessage('Lien copié. Transmettez-le uniquement au locataire.')).catch(()=>setMessage('Copie indisponible. Utilisez WhatsApp ou la signature à l’agence.'))}>Copier le lien</button></details>
    </>}
  </div>
}
