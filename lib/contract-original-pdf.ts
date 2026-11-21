import {PDFDocument,rgb,StandardFonts,type PDFFont} from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import type {Contract} from './contract-types'
import {clientContractFields,contractLocationLabel,contractPaperFields} from './contract-details'
import {receiptTextRuns} from './receipt-text'
import {pdfFontBytes} from './pdf-font'
import {signatureDigest} from './agency-signature'
import {casablancaLocalTime} from './casablanca-time'

const labelInk = rgb(0, 0, 0)
const entryInk = rgb(.04, .1, .35)

function printedDate(value: string) {
 const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
 return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : value
}

// Coordinates follow the supplied blank form (1058 × 1486), without redesigning it.
export async function originalContractPdf(c:Contract, { issuedForPrint = false } = {}){
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);pdf.setTitle(`Contrat BTM DRIVE ${c.reference}`);pdf.setAuthor(c.agency.name)
 const fonts:PDFFont[]=await Promise.all(['@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff','@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff'].map(async f=>{const b=await readFile(path.join(process.cwd(),'node_modules',f));return pdf.embedFont(f.includes('arabic')?pdfFontBytes(b):b,{subset:!f.includes('arabic')})}))
 const serif=await pdf.embedFont(StandardFonts.TimesRoman),serifBold=await pdf.embedFont(StandardFonts.TimesRomanBold)
 const W=595.28,H=841.89,sx=W/1058,sy=H/1486
 const page=pdf.addPage([W,H]),d=c.details??{}
 const recto=await pdf.embedPng(await readFile(path.join(process.cwd(),'public/contracts/recto.png')));page.drawImage(recto,{x:0,y:0,width:W,height:H})
 function clear(x:number,y:number,w:number,h:number,p=page){p.drawRectangle({x:x*sx,y:H-(y+h)*sy,width:w*sx,height:h*sy,color:rgb(1,1,1)})}
 function write(value:string|number|undefined,x:number,y:number,w=300,size=15,color=entryInk){
  if(value===undefined||value==='')return
  const runs=receiptTextRuns(String(value).replace(/\s+/g,' '),fonts)
  const width=runs.reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size*sx),0)
  const fontSize=Math.min(size*sx,w*sx/Math.max(width,.01)*size*sx)
  let cursor=x*sx
  for(const run of runs){
   page.drawText(run.text,{x:cursor,y:H-y*sy,size:fontSize,font:run.font,color})
   cursor+=run.font.widthOfTextAtSize(run.text,fontSize)
  }
 }
 function writeDate(value:string|undefined,x:number,y:number,w:number,guideStart=x-2,guideEnd=x+w){
  if(issuedForPrint&&value){
   clear(guideStart,y-16,guideEnd-guideStart,18)
   write(printedDate(value),x,y,w)
  }else write(value,x,y,w)
 }
 function local(v:string){
  if(issuedForPrint)return printedDate(casablancaLocalTime(v).slice(0,10))
  return new Intl.DateTimeFormat('fr-MA',{timeZone:'Africa/Casablanca',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(v))
 }
 function time(v:string){
  if(issuedForPrint)return casablancaLocalTime(v).slice(11)
  return new Intl.DateTimeFormat('fr-MA',{timeZone:'Africa/Casablanca',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v))
 }
 clear(804,137,161,37);write(c.reference,810,164,146,22,issuedForPrint?labelInk:entryInk)
 write(c.vehicle.name,323,196,156);write(c.vehicle.registration,638,196,294)
 write(issuedForPrint?c.pickupLocation:contractLocationLabel(c.pickupLocation),100,259,164);clear(99,273,168,20);write(local(c.pickupAt),100,287,160);write(time(c.pickupAt),100,313,160)
 write(issuedForPrint?c.returnLocation:contractLocationLabel(c.returnLocation),350,259,160);clear(349,273,163,20);write(local(c.returnAt),350,287,160);write(time(c.returnAt),350,313,160)
 if(issuedForPrint&&d.extension1)clear(650,259,367,20)
 if(issuedForPrint&&d.extension2)clear(650,294,367,20)
 write(d.extension1,658,276,348);write(d.extension2,658,311,348)
 const issuePlaceX=issuedForPrint?565:556
 const issueDateX=issuedForPrint?578:570
 for(const [index,prefix] of ['driver','second'].entries()){
  const y=index===0?0:184
  const val=(suffix:string)=>d[`${prefix}${suffix}` as keyof typeof d] as string|undefined
  write(index===0?c.customer.name:d.secondName,162,383+y,838);write(val('Address'),110,403+y,895)
  write(index===0?c.customer.phone:d.secondPhone,550,420+y,452)
  write(val('Nationality'),132,442+y,360);write(val('BirthPlace'),556,442+y,158);writeDate(val('BirthDate'),752,442+y,256,748,1018)
  write(val('Identity'),132,463+y,359);write(val('IdentityPlace'),issuePlaceX,463+y,714-issuePlaceX);writeDate(val('IdentityExpiry'),782,463+y,224,772,1018)
  write(val('Passport'),132,484+y,360);writeDate(val('PassportDate'),issueDateX,484+y,180,573,718);writeDate(val('PassportExpiry'),785,484+y,222,773,1018)
  write(val('License'),132,505+y,360);writeDate(val('LicenseDate'),issueDateX,505+y,180,573,718);writeDate(val('LicenseExpiry'),785,505+y,222,773,1018)
 }
 Object.keys(contractPaperFields).forEach((key,i)=>{if(d[key as keyof typeof contractPaperFields])write('X',190,815+i*38,20,25)})
 const dailyRate=c.displayAmounts?.dailyRate??c.dailyRate,total=c.displayAmounts?.total??c.total
 const days=Math.max(1,Math.ceil((Date.parse(c.returnAt)-Date.parse(c.pickupAt))/86400000));write(days,673,805,43);write(dailyRate,784,805,72);write(total,916,805,72)
 for(let i=1;i<=3;i++){
  const y=855+(i-1)*54
  write(d[`advance${i}` as keyof typeof d] as string,730,y,108)
  write(d[`balance${i}` as keyof typeof d] as string,915,y,89)
  writeDate(d[`paymentDate${i}` as keyof typeof d] as string,710,y+28,225,700,854)
 }
 clear(666,1005,345,24)
 write('Franchise assurance :',670,1021,173,14,issuedForPrint?labelInk:entryInk)
 write(d.insuranceExcess?`${d.insuranceExcess} DH`:'À renseigner',852,1021,155,14,issuedForPrint&&!d.insuranceExcess?labelInk:entryInk)
 write(d.departureKm,173,1053,338);write(d.returnKm,674,1053,335)
 // Keep the car drawings unobstructed; detailed observations are on the annex.
 if(issuedForPrint&&d.fuel){
  write('Niveau :',805,1190,58,13,labelInk)
  write(d.fuel,867,1190,100,13)
 }else write(d.fuel?`Niveau : ${d.fuel}`:'',805,1190,200,13)
 clear(31,1228,476,84);clear(529,1228,495,84)
 for(const [i,s] of [c.agencySignature,c.clientSignature].entries()){if(!s?.image)continue;const img=await pdf.embedPng(Buffer.from(s.image.split(',')[1],'base64'));const fit=img.scaleToFit(225,36);page.drawImage(img,{x:(i?558:55)*sx,y:H-1290*sy,width:fit.width,height:fit.height});write(s.name,i?558:55,1308,425,12)}
 if(issuedForPrint){
  write('Signature de l’agence',55,1247,420,14,labelInk)
  write('Signature du locataire',558,1247,420,14,labelInk)
 }else if(!c.clientSignature)write('PROJET — SIGNATURE CLIENT EN ATTENTE',32,1426,990,14)
 const verso=pdf.addPage([W,H]);const back=await pdf.embedPng(await readFile(path.join(process.cwd(),'public/contracts/verso.png')));verso.drawImage(back,{x:0,y:0,width:W,height:H})
 // The conditions image has dimensions 1041 × 1511.
 const vx=W/1041,vy=H/1511
 // Only new snapshots replace the scanned legacy line; signed archives retain their original wording.
 if(c.minimumLicenseYears!==undefined){
  verso.drawRectangle({x:51*vx,y:H-251*vy,width:465*vx,height:25*vy,color:rgb(1,1,1)})
  verso.drawText(`(permis délivré depuis au moins ${c.minimumLicenseYears} ans).`,{x:56*vx,y:H-243*vy,size:9.5,font:serif,color:rgb(0,0,0)})
 }
 verso.drawRectangle({x:540*vx,y:H-735*vy,width:470*vx,height:140*vy,color:rgb(1,1,1)})
 verso.drawRectangle({x:540*vx,y:H-625*vy,width:470*vx,height:29*vy,color:rgb(.95,.88,.85)})
 verso.drawText('FRANCHISE ASSURANCE - PROLONGATION',{x:549*vx,y:H-616*vy,size:10,font:serifBold,color:rgb(0,0,0)})
 let cy=642
 const replacement=['La franchise assurance applicable est indiquée au recto.','Toute prolongation doit être autorisée par BTM DRIVE et','accompagnée du règlement correspondant. Le loueur se','réserve le droit de refuser une prolongation ; le locataire','doit alors restituer immédiatement le véhicule.']
 replacement.forEach(line=>{verso.drawText(line,{x:547*vx,y:H-cy*vy,size:9.5,font:serif});cy+=20})
 let annex=pdf.addPage([W,H]),ay=790
 function line(value:string,size=10,bold=false,label=''){
  const prefix=label?`${label} : `:''
  let blackCharacters=label?prefix.length:Infinity
  let text=''
  const width=(part:string)=>receiptTextRuns(part,fonts).reduce((n,run)=>n+run.font.widthOfTextAtSize(run.text,size),0)
  function flush(){
   if(ay<55){annex=pdf.addPage([W,H]);ay=790}
   let x=35
   function draw(part:string,color:typeof labelInk){
    if(!part)return
    for(const run of receiptTextRuns(part,fonts)){
     const font=bold&&run.font===fonts[0]?fonts[3]:run.font
     annex.drawText(run.text,{x,y:ay,size,font,color})
     x+=font.widthOfTextAtSize(run.text,size)
    }
   }
   draw(text.slice(0,blackCharacters),labelInk)
   draw(text.slice(blackCharacters),entryInk)
   blackCharacters=Math.max(0,blackCharacters-text.length-1)
   ay-=size+5
   text=''
  }
  for(const word of (prefix+value).split(/\s+/)){
   const candidate=text?text+' '+word:word
   if(width(candidate)>520&&text)flush()
   if(width(word)>520){
    for(const character of word){
     if(width(text+character)>520)flush()
     text+=character
    }
   }else text=text?text+' '+word:word
  }
  if(text)flush()
 }
 function fieldLine(label:string,value:string|number|undefined){
  if(value===undefined||value==='')return
  if(issuedForPrint)line(String(value),10,false,label)
  else line(`${label} : ${value}`)
 }
 line('BTM DRIVE S.A.R.L — ANNEXE AU CONTRAT',15,true);line(`Référence : ${c.reference} · Document : ${c.id}`,9);line(`${c.agency.address} · ${c.agency.phone} · ${c.agency.email}`,9)
 line(issuedForPrint?'Données du contrat':'Données complémentaires du contrat',12,true)
 if(issuedForPrint){
  fieldLine('Nom et prénom du locataire',c.customer.name)
  fieldLine('Téléphone',c.customer.phone)
  fieldLine('E-mail du locataire',c.customer.email)
  fieldLine('Lieu de départ',c.pickupLocation)
  fieldLine('Départ',`${local(c.pickupAt)} à ${time(c.pickupAt)}`)
  fieldLine('Lieu de retour',c.returnLocation)
  fieldLine('Retour',`${local(c.returnAt)} à ${time(c.returnAt)}`)
  fieldLine('Tarif journalier',`${dailyRate} DH`)
  fieldLine('Total de location',`${total} DH`)
 }
 // Customer PDFs never expose partner-only fields, including legacy snapshots.
 for(const [key,label] of Object.entries(clientContractFields)){
  const value=d[key as keyof typeof clientContractFields]
  if(value)fieldLine(label,issuedForPrint&&/Date$|Expiry$|^paymentDate\d$/.test(key)?printedDate(value):value)
 }
 if(issuedForPrint){
  if(c.vehicle.includedKm!==undefined)fieldLine('Kilométrage inclus',`${c.displayAmounts?.includedKm??c.vehicle.includedKm} km/jour`)
  if(c.vehicle.extraKm!==undefined)fieldLine('Kilomètre supplémentaire',`${c.displayAmounts?.extraKm??c.vehicle.extraKm} DH`)
 }else line(`Kilométrage inclus : ${c.vehicle.includedKm} km/jour · Kilomètre supplémentaire : ${c.vehicle.extraKm} DH`)
 if(c.terms.trim()){
  line('Conditions complémentaires validées par l’agence',12,true)
  for(const paragraph of c.terms.split('\n'))if(paragraph.trim())line(paragraph)
 }
 if(c.agencySignature.image)line(`Signature agence : ${c.agencySignature.name} · ${c.agencySignature.role} · version ${c.agencySignature.revision}`,8)
 if(c.clientSignature){line(`Signé le ${new Date(c.clientSignature.signedAt).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})}`,8);line(c.clientSignature.consent,8);line(`Empreinte avant signature : ${c.clientSignature.documentHash}`,7)}
 line(`Empreinte du document : ${signatureDigest(JSON.stringify(c))}`,7)
 if(c.agencySignature.image||c.clientSignature)line('Signatures graphiques enregistrées ; aucun certificat numérique incorporé.',8)
 pdf.getPages().forEach((p,i)=>p.drawText(`${c.reference} · ${i+1}/${pdf.getPageCount()}`,{x:35,y:14,size:7,font:fonts[0]}))
 return pdf.save()
}
