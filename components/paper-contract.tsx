'use client'
import {useState} from 'react'
import {boundedJsonRequest} from '@/lib/bounded-request'
import {AdminMessage} from './admin-shell'

type Draft={id:string;hash:string;reference:string;signed:boolean;method:string;missing:string[]}
export function PaperContract({reservation,onRegistered,disabled=false}:{reservation:string;onRegistered:()=>void;disabled?:boolean}){
 const [draft,setDraft]=useState<Draft>(),[file,setFile]=useState<File|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false)
 const url=`/api/gestion/contracts/paper?reservation=${encodeURIComponent(reservation)}`
 async function load(){setBusy(true);setError('');setConfirmed(false);setFile(null);try{const {response,body}=await boundedJsonRequest(url);if(!response.ok)throw new Error(body.message);setDraft(body)}catch(e){setError(e instanceof Error?e.message:'Projet indisponible.')}finally{setBusy(false)}}
 async function register(){
  if(!draft||draft.signed||!file||!confirmed||busy||disabled)return
  setBusy(true);setError('')
  const form=new FormData();form.set('reservation',reservation);form.set('id',draft.id);form.set('hash',draft.hash);form.set('confirmed','true');form.set('file',file)
  try{const {response,body}=await boundedJsonRequest(url,{method:'POST',body:form},30000);if(!response.ok)throw new Error(body.message);setDone(true);onRegistered()}
  catch(e){setError(e instanceof Error?e.message:'Enregistrement non confirmé. Rechargez le dossier avant de réessayer.')}
  finally{setBusy(false)}
 }
 return <section className="cb-subpanel"><h3>Signature sur papier à l’agence</h3><p className="cb-help">Imprimez le contrat préparé. Le client signe avec un stylo ; joignez ensuite la copie complète de toutes les pages et confirmez sa signature physique. Aucun lien à envoyer.</p>
  {error&&<AdminMessage>{error}</AdminMessage>}
  {done?<AdminMessage kind="success">Signé sur papier — copie enregistrée et contrat figé.</AdminMessage>:<>
   <button type="button" className="cb-button cb-button-secondary" disabled={busy||disabled} onClick={()=>void load()}>{busy?'Chargement…':'Ouvrir le dossier de signature papier'}</button>
   {disabled&&<p>Enregistrez d’abord les modifications du contrat.</p>}
   {draft&&<>{draft.signed?<p>Contrat déjà signé ({draft.method==='paper'?'sur papier':'électroniquement'}). <a href={`${url}&pdf=1`} download>Télécharger le contrat signé</a></p>:<>
    <p>Dossier : <strong>{draft.reference}</strong></p>
    {draft.missing.length?<AdminMessage>À compléter par le propriétaire : {draft.missing.join(', ')}.</AdminMessage>:<div className="cb-form">
     <a className="cb-button cb-button-ghost" href={`${url}&pdf=1`} download>Imprimer / télécharger le projet</a>
     <label className="cb-control">Copie complète signée (PDF, JPEG ou PNG ; 3 Mo maximum)<input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]??null);setConfirmed(false)}}/></label>
     <label className="cb-checkline"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Je confirme que le client de ce dossier a signé ce contrat sur papier et que la copie jointe est complète et correspond au projet.</label>
     <button type="button" className="cb-button cb-button-primary" disabled={busy||disabled||!file||!confirmed} onClick={()=>void register()}>Enregistrer la signature papier</button>
    </div>}
   </>}</>}
  </>}
 </section>
}
