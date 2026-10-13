import { originalContractPdf } from './contract-original-pdf'
import { PDFDocument, rgb } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { pdfFontBytes } from './pdf-font'
import { receiptTextRuns } from './receipt-text'
import { signatureDigest } from './agency-signature'
import type { Contract } from './contract-types'
import {paperSignedPdf} from './paper-contract-file'

export async function contractPdf(contract:Contract){
  if(contract.paperSignature){if(contract.paperSignature.documentHash!==signatureDigest(JSON.stringify({...contract,paperSignature:undefined})))throw new Error('Contract content integrity check failed');return paperSignedPdf(contract)}
  if(contract.clientSignature&&contract.clientSignature.documentHash!==signatureDigest(JSON.stringify({...contract,clientSignature:null})))throw new Error('Contract content integrity check failed')
  if(contract.templateVersion===2)return originalContractPdf(contract)
  const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit)
  pdf.setTitle(`Contrat ${contract.reference}`);pdf.setAuthor(contract.agency.name)
  const files=['@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff','@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff']
  const fonts=await Promise.all(files.map(async file=>{const b=await readFile(path.join(process.cwd(),'node_modules',file));return file.includes('arabic')?pdf.embedFont(pdfFontBytes(b)):pdf.embedFont(b,{subset:true})}))
  let page=pdf.addPage([595.28,841.89]),y=785
  function text(value:string,size=10){
    const words=value.replace(/\t/g,' ').split(/\s+/);let line=''
    function width(s:string){return receiptTextRuns(s,fonts).reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size),0)}
    function draw(s:string){if(y<65){page=pdf.addPage([595.28,841.89]);y=785}let x=50;for(const run of receiptTextRuns(s,fonts)){page.drawText(run.text,{x,y,size,font:run.font,color:rgb(.08,.08,.1)});x+=run.font.widthOfTextAtSize(run.text,size)}y-=size+7}
    for(const word of words){if(width(word)>495){if(line){draw(line);line=''}let segment='';for(const ch of word){if(width(segment+ch)>495){draw(segment);segment=''}segment+=ch}line=segment;continue}if(line&&width(line+' '+word)>495){draw(line);line=word}else line=line?line+' '+word:word}if(line)draw(line)
  }
  const date=(v:string)=>new Date(v).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})
  text('CONTRAT DE LOCATION',20);text(`Référence : ${contract.reference} · Document : ${contract.id}`,9)
  if(!contract.clientSignature)text('PROJET - SIGNATURE DU CLIENT EN ATTENTE',11)
  text(`${contract.agency.name} · ${contract.agency.address}`);text(`Contact : ${contract.agency.phone} ${contract.agency.email}`)
  y-=15;text(`Locataire : ${contract.customer.name}`);text(`Contact : ${contract.customer.phone} ${contract.customer.email}`)
  text(`Véhicule : ${contract.vehicle.name} · Immatriculation : ${contract.vehicle.registration}`)
  text(`Départ : ${date(contract.pickupAt)} · ${contract.pickupLocation}`);text(`Retour : ${date(contract.returnAt)} · ${contract.returnLocation}`)
  text(`Tarif journalier : ${contract.dailyRate} DH · Total de location : ${contract.total} DH`)
  text(`Franchise assurance : ${contract.vehicle.deposit} DH · Kilométrage inclus : ${contract.vehicle.includedKm} km/jour`)
  text(`Kilomètre supplémentaire : ${contract.vehicle.extraKm} DH`)
  y-=15;text('CONDITIONS DE LOCATION',13)
  for(const paragraph of contract.terms.split('\n')){if(paragraph.trim())text(paragraph);else y-=8}
  if(y<275){page=pdf.addPage([595.28,841.89]);y=785}y-=25
  text('SIGNATURES',13)
  const top=y
  for(const [index,s] of [contract.agencySignature,contract.clientSignature].entries()){
    if(!s)continue
    const image=await pdf.embedPng(Buffer.from(s.image.split(',')[1],'base64'))
    const fit=image.scaleToFit(210,75);const x=50+index*255
    page.drawText(index===0?'Pour l’agence':'Le locataire',{x,y:top,size:10,font:fonts[0]})
    page.drawImage(image,{x,y:top-90,width:fit.width,height:fit.height})
    const runs=receiptTextRuns(s.name,fonts);let cursor=x
    const width=runs.reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,9),0);const size=width>220?9*220/width:9
    for(const r of runs){page.drawText(r.text,{x:cursor,y:top-105,size,font:r.font});cursor+=r.font.widthOfTextAtSize(r.text,size)}
  }
  y=top-130
  text(`Signature agence : version ${contract.agencySignature.revision}`,8)
  text(`Apposée pour ce contrat le ${date(contract.createdAt)}`,8)
  if(contract.clientSignature){text(`Signé par le client le ${date(contract.clientSignature.signedAt)}`,8);text(contract.clientSignature.consent,8);text(`Empreinte du contenu avant signature : ${contract.clientSignature.documentHash}`,7)}
  text(`Empreinte du document : ${signatureDigest(JSON.stringify(contract))}`,7)
  text('Signatures graphiques enregistrées. Aucun certificat de signature numérique n’est incorporé.',8)
  pdf.getPages().forEach((p,i)=>p.drawText(`${contract.reference} · ${i+1}/${pdf.getPageCount()}`,{x:50,y:30,size:8,font:fonts[0]}))
  return pdf.save()
}
