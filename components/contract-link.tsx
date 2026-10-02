'use client'
import {ContractPreparation} from './contract-preparation'
import {useState} from 'react'
import {useAdmin,AdminMessage} from './admin-shell'
export function ContractLink({reservation}:{reservation:string}){
  const{user}=useAdmin(),[url,setUrl]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  if(user?.role!=='owner')return null
  async function load(){setBusy(true);setMessage('');try{const r=await fetch(`/api/gestion/contracts?reservation=${encodeURIComponent(reservation)}`,{cache:'no-store'}),d=await r.json();if(!r.ok)throw new Error(d.message);setUrl(d.url)}catch(e){setMessage(e instanceof Error?e.message:'Lien indisponible.')}finally{setBusy(false)}}
  return <div className="cms-subitem"><h3>Contrat et signature du client</h3><ContractPreparation reservation={reservation} onSaved={()=>setUrl('')}/><button className="btn btn-dark" type="button" disabled={busy} onClick={()=>void load()}>{busy?'Chargement…':'Afficher le lien de signature'}</button>{message&&<AdminMessage>{message}</AdminMessage>}{url&&<><label className="cms-field">Lien personnel du locataire<input readOnly value={url} onFocus={e=>e.target.select()}/></label><button className="btn btn-ghost" type="button" onClick={()=>navigator.clipboard.writeText(url).catch(()=>setMessage('Sélectionnez et copiez le lien manuellement.'))}>Copier le lien</button><p className="admin-hint">Ce lien permet de consulter et signer le contrat. Transmettez-le uniquement au locataire après vérification de son identité. Les contrats signés sont archivés dans « Signature de l’agence ».</p></>}</div>
}
