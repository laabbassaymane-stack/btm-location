'use client'
import {useEffect,useState} from 'react'
import {AdminMessage} from './admin-shell'
import {operationRequest} from './operations-page'
import {operationModules,type Operation,type OperationsCatalog} from '@/lib/operations'
import {moneyDh,dateTime} from '@/lib/admin-types'

export function OperationPrint({id}:{id:string}){
 const [record,setRecord]=useState<Operation|null>(null),[catalog,setCatalog]=useState<OperationsCatalog|null>(null),[error,setError]=useState('')
 useEffect(()=>{Promise.all([operationRequest<{record:Operation}>(`/api/gestion/operations?id=${id}`),operationRequest<OperationsCatalog>('/api/gestion/operations?mode=catalog')]).then(([r,c])=>{setRecord(r.record);setCatalog(c)}).catch(e=>setError(e.message))},[id])
 if(error)return <AdminMessage>{error}</AdminMessage>
 if(!record||!catalog)return <p role="status">Chargement du document…</p>
 const d=record.data,invoice=record.kind==='invoice'
 function value(key:string){const v=d[key];if(key==='reservationId')return catalog!.reservations.find(r=>r.id===v)?.booking_reference??String(v);if(key==='vehicleId')return catalog!.vehicles.find(r=>r.id===v)?.registration_number??String(v);if(key==='customerId')return catalog!.customers.find(c=>c.id===v)?.full_name??String(v);return typeof v==='boolean'?(v?'Oui':'Non'):String(v||'—')}
 return <>
  <div className="operation-print-actions">
   {invoice?<a className="cb-button cb-button-primary" href={`/api/gestion/operations/invoice?id=${record.id}`} download>Télécharger la facture PDF</a>:<button className="cb-button cb-button-primary" type="button" onClick={()=>window.print()}>Imprimer / enregistrer en PDF</button>}
   <a className="cb-button cb-button-ghost" href={`/gestion/operations/${record.kind}`}>Retour au module</a>
  </div>
  <article className="operation-document">
   <header><img src="/btm-drive-logo.jpg" alt="BTM DRIVE"/><div><h1>{invoice?`Facture ${d.number}`:operationModules[record.kind].title}</h1><p>{invoice?String(d.date):dateTime(record.createdAt)}</p>{invoice&&<p>{String(d.agencyName)}<br/>{String(d.agencyAddress)}<br/>{String(d.agencyPhone)} · {String(d.agencyEmail)}</p>}</div></header>
   {invoice?<><h2>Facturé à</h2><p>{String(d.billingName)}<br/>{String(d.billingAddress)}{d.billingTaxId&&<><br/>ICE / identifiant : {String(d.billingTaxId)}</>}</p><p>Réservation : <strong>{String(d.reference)}</strong><br/>Véhicule : {String(d.vehicleName)} · {String(d.registration)}<br/>{dateTime(String(d.pickupAt))} → {dateTime(String(d.returnAt))}</p><table><thead><tr><th>Prestation</th><th>Montant (DH)</th></tr></thead><tbody><tr><td>Location du véhicule</td><td>{moneyDh(Number(d.rentalTotal))}</td></tr><tr><td>Frais complémentaires validés au retour</td><td>{moneyDh(Number(d.extraTotal))}</td></tr><tr><td>Total hors taxe calculé</td><td>{moneyDh(Number(d.net))}</td></tr><tr><td>Taxe incluse ({String(d.taxRate)} %)</td><td>{moneyDh(Number(d.tax))}</td></tr><tr><td><strong>Total</strong></td><td><strong>{moneyDh(Number(d.total))}</strong></td></tr><tr><td>Réglé à l’émission</td><td>{moneyDh(Number(d.paid))}</td></tr><tr><td>Solde à l’émission</td><td>{moneyDh(Number(d.balance))}</td></tr></tbody></table><p>{String(d.notes||'')}</p><p>{String(d.agencyInvoiceTerms||'')}</p>{d.agencyBank&&<p>Coordonnées bancaires : {String(d.agencyBank)}</p>}</>:<><dl>{operationModules[record.kind].fields.map(f=><div style={{display:'contents'}} key={f.key}><dt>{f.label}</dt><dd>{value(f.key)}</dd></div>)}</dl>{d.actualVehicle&&<p>Véhicule constaté : {String(d.actualVehicle)} · {String(d.actualRegistration)}</p>}{record.signature&&<><h2>Signature du client</h2><img className="print-signature" src={record.signature} alt="Signature du client"/><p>{String(d.clientName)} · {dateTime(record.updatedAt)}</p></>}{record.kind==='inspection'&&!record.signature&&!record.paperSignature&&<section><h2>Signature du client sur papier</h2><p>Je confirme les observations et les frais indiqués sur ce constat.</p><p>Nom : {String(d.clientName)} · Date : ____________________</p><p>Signature du client : ____________________________________</p></section>}{record.paperSignature&&<p>Signé sur papier · copie complète conservée dans le dossier privé.</p>}<h2>Pièces du dossier</h2><div className="cb-files">{record.files?.map(file=><div key={file.id}>{file.mime.startsWith('image/')&&<img src={`/api/gestion/operations/files?id=${file.id}&preview=1`} alt={file.name}/>}<span>{file.name}</span></div>)}</div></>}
   <footer>Document {record.id} · Version {record.revision}<br/>{invoice?<>{d.agencyICE&&<>ICE : {String(d.agencyICE)} · </>}{d.agencyIF&&<>IF : {String(d.agencyIF)} · </>}{d.agencyRC&&<>RC : {String(d.agencyRC)}<br/></>}Facture conservée telle qu’émise.</>:''}</footer>
  </article>
 </>
}
