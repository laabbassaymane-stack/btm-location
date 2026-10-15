'use client'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useContentReveal } from '@/lib/use-content-reveal'
import { contractLocationLabel, missingContractDetails } from '@/lib/contract-details'
import Link from 'next/link'
import {useSite} from './site-provider'
import {ContractTerms} from './client/contract-terms'
import {DocumentUnavailable} from './client/document-unavailable'
import { contractConsent, contractSigned, type Contract } from '@/lib/contract-types'
import { canEnterSigning } from '@/lib/signature-workflow'

export function ContractSigning({reservation,token}:{reservation:string;token:string}){
  const {t}=useSite()
  const [stage,setStage]=useState(0),[previewOpen,setPreviewOpen]=useState(false)
  const journey=useContentReveal()
  function navigateStage(value:number){if(value===2&&!canEnterSigning(consent,missing.length,busy))return;setStage(value);journey.reveal()}
  const [dateLabels,setDateLabels]=useState<Record<string,string>>({})
  const [contract,setContract]=useState<Contract|null>(null),[hash,setHash]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[consent,setConsent]=useState(false),[name,setName]=useState(''),[hasInk,setHasInk]=useState(false)
  const result=useContentReveal(),failure=useContentReveal<HTMLParagraphElement>()
  const canvas=useRef<HTMLCanvasElement>(null),drawing=useRef(false),undo=useRef<ImageData[]>([])
  const missing=contract?.templateVersion===2&&!contract.clientSignature?missingContractDetails(contract.details,new Date(),contract.returnAt,contract.pickupAt):[]
  const url=`/api/reservations/contract?reservation=${encodeURIComponent(reservation)}&token=${encodeURIComponent(token)}`
  useEffect(()=>{let active=true;fetch(url,{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.message);if(active){setContract(d.contract);setDateLabels(d.dateLabels ?? {});setHash(d.hash);setName(d.contract.customer.name)}}).catch(e=>{if(active)setError(e instanceof Error&&e.message?e.message:t('docLoadFailure'))});return()=>{active=false}},[url])
  function point(e:PointerEvent<HTMLCanvasElement>){const r=e.currentTarget.getBoundingClientRect();return{x:(e.clientX-r.left)*800/r.width,y:(e.clientY-r.top)*260/r.height}}
  function start(e:PointerEvent<HTMLCanvasElement>){if(busy)return;const ctx=canvas.current?.getContext('2d');if(!ctx)return;undo.current.push(ctx.getImageData(0,0,800,260));undo.current=undo.current.slice(-25);drawing.current=true;e.currentTarget.setPointerCapture(e.pointerId);const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.strokeStyle='#18202b';ctx.lineWidth=3;ctx.lineCap='round';ctx.lineJoin='round';ctx.lineTo(p.x+.1,p.y+.1);ctx.stroke();setHasInk(true);setConsent(false)}
  function move(e:PointerEvent<HTMLCanvasElement>){if(!drawing.current)return;const p=point(e),ctx=canvas.current?.getContext('2d');ctx?.lineTo(p.x,p.y);ctx?.stroke()}
  async function sign(){if(!contract||!canvas.current||busy||missing.length||!consent||!hasInk||!name.trim())return;setBusy(true);setError('');try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:contract!.id,hash,name,image:canvas.current!.toDataURL('image/png'),consent})});const d=await r.json();if(!r.ok)throw new Error(d.message);setContract(d.contract);setDateLabels(d.dateLabels ?? {});result.reveal()}catch(e){failure.reveal();setError(e instanceof Error&&e.message?e.message:t('docSignFailure'))}finally{setBusy(false)}}
  const date=(v:string)=>dateLabels[v] ?? '—'
  if(!contract&&error)return <DocumentUnavailable/>
  return <section className="receipt-page client-document-page"><article className={`receipt-document client-contract ${contract&&!contractSigned(contract)&&stage===2?'contract-signing-active':''}`}>
    <h1>{t('docTitle')}</h1>{error&&<p className="form-error" role="alert" ref={failure.ref} tabIndex={-1}>{error}</p>}{!contract&&!error&&<p role="status">{t('docLoading')}</p>}
    {contract&&<><p className="document-reference">{t('docReference')} : <bdi>{contract.reference}</bdi> · {contract.agency.name}</p>{(contractSigned(contract)||stage===0)&&<a className="btn btn-red document-primary-pdf" href={contractSigned(contract)?`${url}&pdf=1`:`${url}&pdf=1&draft=1`} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{t('docContractFull')}</a>}<dl className="receipt-grid document-key-summary">
      <div><dt>{t('selectCar')}</dt><dd>{contract.vehicle.name} · <bdi>{contract.vehicle.registration}</bdi></dd></div>
      <div><dt>{t('docTenant')}</dt><dd>{contract.customer.name}</dd></div>
      <div><dt>{t('start')}</dt><dd>{date(contract.pickupAt)} · {contractLocationLabel(contract.pickupLocation)}</dd></div>
      <div><dt>{t('end')}</dt><dd>{date(contract.returnAt)} · {contractLocationLabel(contract.returnLocation)}</dd></div>
      <div className="document-excess"><dt>{t('clientExcessTitle')}</dt><dd>{contract.details?.insuranceExcess ? `${contract.details.insuranceExcess} DH` : t('docMissingValue')}</dd></div>
    </dl>
    {contract.paperSignature?<div className="document-signed" role="region" aria-label={t('docSignedPaper')}><h2>{t('docSignedPaper')}</h2><p>{t('docPaperRecordedAt').replace('{date}',date(contract.paperSignature.recordedAt))}</p><a className="btn btn-ghost" href={`${url}&pdf=1`} download referrerPolicy="no-referrer">{t('docDownloadSigned')}</a></div>:contract.clientSignature?<div className="document-signed" ref={result.ref} tabIndex={-1} role="region" aria-label={t('docSigned')}><h2>{t('docSigned')}</h2><img src={contract.clientSignature.image} alt={t('docClientSignatureAlt')} className="document-signature-image"/><p>{t('docSignedAt').replace('{date}',date(contract.clientSignature.signedAt))}</p><a className="btn btn-ghost" href={`${url}&pdf=1`} download referrerPolicy="no-referrer">{t('docDownloadSigned')}</a><ContractTerms terms={contract.terms}/></div>:<>
      <ol className="document-journey" aria-label={t('docTitle')}>{(['docRead','docConsentStep','docSignStep'] as const).map((key,i)=><li key={key} aria-current={stage===i?'step':undefined} className={stage===i?'current':undefined}><span aria-hidden="true">{i+1}</span>{t(key)}</li>)}</ol>
      <div className="document-stage" ref={journey.ref} tabIndex={-1} role="region" aria-label={t((['docRead','docConsentStep','docSignStep'] as const)[stage])}>
      <section hidden={stage!==0} className="document-reading">
        <h2>{t('docRead')}</h2>
        {contract.templateVersion===2&&<details className="document-pdf-preview" onToggle={event=>setPreviewOpen(event.currentTarget.open)}><summary>{t('docPreview')}</summary>{previewOpen&&<iframe title={t('docPreviewTitle')} src={`${url}&pdf=1&draft=1&preview=1`} referrerPolicy="no-referrer" tabIndex={-1}/>}</details>}
        <details className="document-clause"><summary>{t('docInformation')}</summary><p>{contract.agency.address} · {contract.agency.phone} · {contract.agency.email}</p><p>{t('docDocumentId')} : <bdi>{contract.id}</bdi></p><dl className="receipt-grid"><div><dt>{t('docTenantContact')}</dt><dd><bdi>{contract.customer.phone}</bdi> · <bdi>{contract.customer.email}</bdi></dd></div><div><dt>{t('clientDailyRate')}</dt><dd>{contract.dailyRate} {t('docDailyUnit')}</dd></div><div><dt>{t('docTotal')}</dt><dd>{contract.total} DH</dd></div><div><dt>{t('docIncludedKm')}</dt><dd>{contract.vehicle.includedKm} {t('docKmPerDay')}</dd></div><div><dt>{t('docExtraKm')}</dt><dd>{contract.vehicle.extraKm} {t('docKmUnit')}</dd></div></dl></details>
        <ContractTerms terms={contract.terms}/><details className="document-clause"><summary>{t('docAgencySignature')}</summary><img src={contract.agencySignature.image} alt={t('docAgencySignatureAlt').replace('{name}',contract.agencySignature.name)} className="document-signature-image"/><p>{contract.agencySignature.name} · {contract.agencySignature.role}</p></details>
        <div className="document-actions"><a className="btn btn-ghost" href={`${url}&pdf=1&draft=1`} download referrerPolicy="no-referrer">{t('docDownloadDraft')}</a><button className="btn btn-red" type="button" onClick={()=>navigateStage(1)}>{t('docContinueConsent')}</button></div>
      </section>
      <section hidden={stage!==1} className="document-consenting"><h2>{t('docConsentStep')}</h2><p>{t('docSignInstructions').replace('{date}',date(contract.expiresAt))}</p><aside className="licence-guidance" role="note"><strong>{t('wizardLicenceTitle')}</strong><p>{t('wizardLicence')}</p></aside>
        <label className="document-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/><span lang="fr" dir="ltr">{contractConsent}</span></label>
        {missing.length>0&&<p className="form-error" role="alert">{t('docMissingFields')} {missing.join(', ')}.</p>}
        {!consent&&<p className="document-consent-hint" role="status">{t('docConsentRequired')}</p>}
        <div className="document-actions"><button className="btn btn-ghost" type="button" onClick={()=>navigateStage(0)}>{t('docReview')}</button><button className="btn btn-red" type="button" disabled={!canEnterSigning(consent,missing.length,busy)} onClick={()=>navigateStage(2)}>{t('docContinueSign')}</button></div>
      </section>
      <section hidden={stage!==2} className="document-signing"><h2>{t('docSignatureTitle')}</h2><Link className="document-exit" href="/vehicules" referrerPolicy="no-referrer">{t('docExit')}</Link>
        {missing.length>0&&<p className="form-error" role="alert">{t('docMissingFields')} {missing.join(', ')}.</p>}
        <label className="cms-field" htmlFor="contract-signer-name">{t('fullName')}<input id="contract-signer-name" autoComplete="name" value={name} maxLength={120} onChange={e=>{setName(e.target.value);setConsent(false)}}/></label>
        <canvas ref={canvas} width={800} height={260} className="document-signature-canvas" style={{touchAction:'none'}} aria-label={t('docDraw')} onPointerDown={start} onPointerMove={move} onPointerUp={()=>drawing.current=false} onPointerCancel={()=>drawing.current=false} onLostPointerCapture={()=>drawing.current=false}/>
        <div className="document-signature-tools"><button className="btn btn-ghost" type="button" disabled={busy} onClick={()=>{const ctx=canvas.current?.getContext('2d'),previous=undo.current.pop();if(ctx&&previous){ctx.putImageData(previous,0,0);setHasInk(undo.current.length>0);setConsent(false)}}}>{t('docUndo')}</button><button className="btn btn-ghost" type="button" disabled={busy} onClick={()=>{canvas.current?.getContext('2d')?.clearRect(0,0,800,260);setHasInk(false);setConsent(false);undo.current=[]}}>{t('docClear')}</button></div>
        <p className="document-consent-hint">{t('docConsentAgain')}</p><label className="document-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/><span lang="fr" dir="ltr">{contractConsent}</span></label>
        <button type="button" className="btn btn-red document-validate" disabled={busy||missing.length>0||!consent||!hasInk||!name.trim()} onClick={()=>void sign()}>{busy?t('docSaving'):t('docValidate')}</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={()=>navigateStage(0)}>{t('docReview')}</button><p className="document-security-note">{t('docSecurityNote')}</p>
      </section></div>
    </>}</>}
  </article></section>
}
