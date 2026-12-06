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
 function textWidth(value:string,size:number){
  return receiptTextRuns(value,fonts).reduce((width,run)=>width+run.font.widthOfTextAtSize(run.text,size),0)
 }
 function fitOnRecto(value:string|number|undefined,width:number,size:number){
  const text=String(value??'').trim().replace(/\s+/g,' ').normalize('NFC')
  if(textWidth(text,size*sx)<=width*sx)return text
  const characters=Array.from(text)
  let left=0,right=characters.length
  while(left<right){
   const middle=Math.ceil((left+right)/2)
   if(textWidth(characters.slice(0,middle).join('')+'…',size*sx)<=width*sx)left=middle
   else right=middle-1
  }
  return characters.slice(0,left).join('').trimEnd()+'…'
 }
 function printRectoFields(){
  const border=rgb(.82,.84,.87)
  const red=rgb(.73,.08,.1)
  const fill=(x:number,y:number,w:number,h:number,color=rgb(1,1,1))=>
   page.drawRectangle({x:x*sx,y:H-(y+h)*sy,width:w*sx,height:h*sy,color})
  const rule=(x:number,y:number,w:number)=>fill(x,y,w,1,border)
  function title(label:string,x:number,y:number,w:number){
   fill(x,y,w,26,red)
   page.drawText(label,{x:(x+11)*sx,y:H-(y+18)*sy,size:9.5,font:fonts[3],color:rgb(1,1,1)})
  }
  function field(label:string,value:string|number|undefined,x:number,valueX:number,y:number,end:number){
   write(label,x,y,valueX-x-6,15,labelInk)
   write(fitOnRecto(value,end-valueX,16),valueX,y,end-valueX,16)
  }
  clear(28,178,1000,517)
  field('Marque / modèle',c.vehicle.name,35,178,196,630)
  field('Immatriculation',c.vehicle.registration,657,819,196,1014)

  title('Livraison',28,203,332)
  title('Reprise',361,203,332)
  title('Prolongation',694,203,334)
  for(const [index,location,when] of [[0,c.pickupLocation,c.pickupAt],[1,c.returnLocation,c.returnAt]] as const){
   const x=39+index*333
   const [first,second,...rest]=wrapField(location,253*sx,16*sx)
   field('Lieu',first,x,x+54,250,x+307)
   if(second)write(fitOnRecto(rest.length?`${second}…`:second,253,16),x+54,268,253,16)
   field('Date',local(when),x,x+54,291,x+307)
   field('Heure',time(when),x,x+54,311,x+307)
  }
  field('1',d.extension1,706,744,255,1014)
  field('2',d.extension2,706,744,284,1014)
  fill(360,229,1,103,border)
  fill(693,229,1,103,border)

  for(const [index,prefix] of ['driver','second'].entries()){
   const start=332+index*182
   const value=(key:string)=>d[`${prefix}${key}` as keyof typeof d] as string|undefined
   title(index===0?'1er conducteur':'2e conducteur',28,start,1000)
   for(let row=0;row<6;row++)rule(40,start+49+row*22,976)
   field('Nom et prénom',index===0?c.customer.name:d.secondName,40,197,start+43,1014)
   field('Adresse',value('Address'),40,197,start+65,1014)
   field('Téléphone',index===0?c.customer.phone:d.secondPhone,40,197,start+87,508)
   field('Nationalité',value('Nationality'),535,653,start+87,1014)
   field('Lieu de naissance',value('BirthPlace'),40,197,start+109,508)
   field('Date de naissance',printedDate(value('BirthDate')??''),535,690,start+109,1014)
   for(const [row,label,key,issueLabel,issueKey] of [
    [0,'CIN n°','Identity','Délivrée à','IdentityPlace'],
    [1,'Passeport n°','Passport','Délivré le','PassportDate'],
    [2,'Permis n°','License','Délivré le','LicenseDate'],
   ] as const){
    const y=start+131+row*22
    field(label,value(key),40,197,y,448)
    const issued=value(issueKey)??''
    field(issueLabel, row===0?issued:printedDate(issued),469,565,y,765)
    field('Expire le',printedDate(value(`${key}Expiry`)??''),790,882,y,1014)
   }
  }
  clear(662,786,362,251)
  const dailyRate=c.displayAmounts?.dailyRate??c.dailyRate,total=c.displayAmounts?.total??c.total
  const days=Math.max(1,Math.ceil((Date.parse(c.returnAt)-Date.parse(c.pickupAt))/86400000))
  write('Jours',674,806,56,15,labelInk)
  write('Tarif / jour (DH)',737,806,125,15,labelInk)
  write('Total (DH)',886,806,128,15,labelInk)
  write(days,674,827,56,16)
  write(dailyRate,737,827,125,16)
  write(total,886,827,128,16)
  write('Mois',674,848,56,15,labelInk)
  rule(737,850,125)
  rule(886,850,128)
  rule(674,859,339)
  write('Date',674,878,102,15,labelInk)
  write('Avance (DH)',790,878,106,15,labelInk)
  write('Reste (DH)',904,878,109,15,labelInk)
  for(let i=1;i<=3;i++){
   const y=878+i*26
   writeDate(d[`paymentDate${i}` as keyof typeof d] as string,674,y,109,674,784)
   write(d[`advance${i}` as keyof typeof d] as string,790,y,106,16)
   write(d[`balance${i}` as keyof typeof d] as string,904,y,109,16)
   rule(674,y+8,339)
  }
  field('Franchise assurance',d.insuranceExcess?`${d.insuranceExcess} DH`:'',674,854,1011,1014)
 }
 clear(804,137,161,37);write(c.reference,810,164,146,22,issuedForPrint?labelInk:entryInk)
 if(issuedForPrint)printRectoFields()
 else {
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
 }
 Object.keys(contractPaperFields).forEach((key,i)=>{if(d[key as keyof typeof contractPaperFields])write('X',190,815+i*38,20,25)})
 const dailyRate=c.displayAmounts?.dailyRate??c.dailyRate,total=c.displayAmounts?.total??c.total
 if(!issuedForPrint){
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
 }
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
 function nextAnnexPage(){
  annex=pdf.addPage([W,H]);ay=790
  if(issuedForPrint){
   annex.drawText(`ANNEXE AU CONTRAT N° ${c.reference} (suite)`,{x:35,y:ay,size:12,font:fonts[3],color:labelInk})
   ay-=27
  }
 }
 function line(value:string,size=10,bold=false){
  let text=''
  const width=(part:string)=>receiptTextRuns(part,fonts).reduce((n,run)=>n+run.font.widthOfTextAtSize(run.text,size),0)
  function flush(){
   if(ay<55)nextAnnexPage()
   let x=35
   for(const run of receiptTextRuns(text,fonts)){
     const font=bold&&run.font===fonts[0]?fonts[3]:run.font
     annex.drawText(run.text,{x,y:ay,size,font,color:labelInk})
     x+=font.widthOfTextAtSize(run.text,size)
   }
   ay-=size+5
   text=''
  }
  for(const word of value.split(/\s+/)){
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
 function wrapField(value:string,width:number,size:number){
  const lines:string[]=[]
  let current=''
  for(const word of value.normalize('NFC').trim().split(/\s+/)){
   const combined=current?`${current} ${word}`:word
   if(textWidth(combined,size)<=width){current=combined;continue}
   if(current)lines.push(current)
   current=''
   for(const character of word){
    if(textWidth(current+character,size)>width){lines.push(current);current=''}
    current+=character
   }
  }
  if(current)lines.push(current)
  return lines
 }
 function fieldLine(label:string,value:string|number|undefined){
  if(value===undefined||value==='')return
  if(!issuedForPrint){line(`${label} : ${value}`);return}
  const labelLines=wrapField(label,222,10)
  const valueLines=wrapField(String(value),288,10.5)
  const height=Math.max(labelLines.length,valueLines.length)*14+4
  if(ay-height<55)nextAnnexPage()
  function drawColumn(lines:string[],left:number,size:number,color:typeof labelInk){
   for(const [index,text] of lines.entries()){
    let x=left
    for(const run of receiptTextRuns(text,fonts)){
     annex.drawText(run.text,{x,y:ay-index*14,size,font:run.font,color})
     x+=run.font.widthOfTextAtSize(run.text,size)
    }
   }
  }
  drawColumn(labelLines,35,10,labelInk)
  drawColumn(valueLines,268,10.5,entryInk)
  ay-=height
 }
 line('BTM DRIVE S.A.R.L — ANNEXE AU CONTRAT',15,true);line(`Référence : ${c.reference} · Document : ${c.id}`,9);line(`${c.agency.address} · ${c.agency.phone} · ${c.agency.email}`,9)
 line(issuedForPrint?'Données du contrat':'Données complémentaires du contrat',12,true)
 if(issuedForPrint){
  fieldLine('Nom et prénom du locataire',c.customer.name)
  fieldLine('Téléphone',c.customer.phone)
  fieldLine('E-mail du locataire',c.customer.email)
  fieldLine('Marque / modèle',c.vehicle.name)
  fieldLine('Immatriculation',c.vehicle.registration)
  fieldLine('Lieu de départ',c.pickupLocation)
  fieldLine('Départ',`${local(c.pickupAt)} à ${time(c.pickupAt)}`)
  fieldLine('Lieu de retour',c.returnLocation)
  fieldLine('Retour',`${local(c.returnAt)} à ${time(c.returnAt)}`)
  fieldLine('Tarif journalier',`${dailyRate} DH`)
  fieldLine('Total de location',`${total} DH`)
 }
 // Customer PDFs never expose partner-only fields, including legacy snapshots.
 for(const [key,label] of Object.entries(clientContractFields)){
  if(issuedForPrint&&(key==='vehicleName'||key==='registration'))continue
  const value=d[key as keyof typeof clientContractFields]
  if(value)fieldLine(label,issuedForPrint&&/Date$|Expiry$|^paymentDate\d$/.test(key)?printedDate(value):value)
 }
 if(issuedForPrint){
  if(c.vehicle.includedKm!==undefined)fieldLine('Kilométrage inclus',`${c.displayAmounts?.includedKm??c.vehicle.includedKm} km/jour`)
  if(c.vehicle.extraKm!==undefined)fieldLine('Kilomètre supplémentaire',`${c.displayAmounts?.extraKm??c.vehicle.extraKm} DH`)
 }else line(`Kilométrage inclus : ${c.vehicle.includedKm} km/jour · Kilomètre supplémentaire : ${c.vehicle.extraKm} DH`)
 if(c.terms.trim()){
  if(issuedForPrint&&ay<75)nextAnnexPage()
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
