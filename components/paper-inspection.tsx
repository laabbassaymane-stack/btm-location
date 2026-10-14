'use client'
import {useRef,useState} from 'react'
import type {Operation} from '@/lib/operations'
import {boundedJsonRequest} from '@/lib/bounded-request'
import {AdminMessage} from './admin-shell'

export function PaperInspection({record,dirty,busy,onBusy,onRegistered}:{record:Operation;dirty:boolean;busy:boolean;onBusy:(busy:boolean)=>void;onRegistered:(record:Operation)=>Promise<void>}){
 const [file,setFile]=useState<File|null>(null),[confirmed,setConfirmed]=useState(false),[error,setError]=useState('')
 const working=useRef(false)
 const locked=record.data.status==='Validé'
 async function register(){
  if(working.current||busy||dirty||!file||!confirmed)return
  working.current=true;onBusy(true);setError('')
  try{
   const form=new FormData();form.set('id',record.id);form.set('revision',String(record.revision));form.set('confirmed','true');form.set('file',file)
   const {response,body}=await boundedJsonRequest('/api/gestion/operations/paper',{method:'POST',body:form},30000)
   if(!response.ok)throw new Error(body.message||'Enregistrement impossible.')
   await onRegistered(body.record)
  }catch(e){setError(e instanceof Error?e.message:'Enregistrement non confirmé. Rechargez le dossier avant de réessayer.')}
  finally{working.current=false;onBusy(false)}
 }
 return <section className="cb-subpanel" aria-label="Signature papier du constat">
  <h3>Signature sur papier</h3>
  {record.paperSignature?<><p>Signature physique enregistrée le {record.paperSignature.registeredAt.replace('T',' ').slice(0,16)}. Le constat et sa copie sont figés.</p><a className="cb-button cb-button-secondary" href={`/api/gestion/operations/files?id=${record.paperSignature.fileId}`}>Télécharger le constat signé sur papier</a></>:!locked?<>
   <p>Enregistrez les observations et ajoutez les photos du véhicule. Imprimez ensuite la version enregistrée : le client vérifie les observations et les frais, puis signe avec un stylo. Joignez la copie complète de toutes les pages. Aucune signature sur écran n’est nécessaire.</p>
   <a className="cb-button cb-button-secondary" href={`/gestion/operations/imprimer/${record.id}`} target="_blank" rel="noopener noreferrer">Ouvrir / imprimer le constat enregistré</a>
   {dirty&&<AdminMessage>Enregistrez d’abord vos modifications, puis imprimez et faites signer la nouvelle version.</AdminMessage>}
   {error&&<AdminMessage>{error}</AdminMessage>}
   <label className="cb-control">Copie complète signée (PDF/JPEG/PNG, 3 Mo)<input type="file" accept="application/pdf,image/jpeg,image/png" disabled={busy||dirty} onChange={e=>{setFile(e.target.files?.[0]??null);setConfirmed(false)}}/></label>
   <label className="cb-checkline"><input type="checkbox" checked={confirmed} disabled={busy||dirty||!file} onChange={e=>setConfirmed(e.target.checked)}/>Le client nommé a signé ce constat sur papier après vérification des observations et des frais ; la copie complète jointe correspond à la version enregistrée.</label>
   <button className="cb-button cb-button-primary" type="button" disabled={busy||dirty||!file||!confirmed} onClick={()=>void register()}>Enregistrer la signature papier et valider le constat</button>
  </>:<p>Ce constat est déjà validé avec une signature numérique.</p>}
 </section>
}
