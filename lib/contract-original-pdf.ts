import {PDFDocument,rgb,StandardFonts,type PDFFont} from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import type {Contract} from './contract-types'
import {clientContractFields,contractLocationLabel,contractPaperFields} from './contract-details'
import {receiptTextRuns} from './receipt-text'
import {pdfFontBytes} from './pdf-font'
import {signatureDigest} from './agency-signature'

// Coordinates follow the supplied blank form (1058 × 1486), without redesigning it.
export async function originalContractPdf(c:Contract){
 const pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);pdf.setTitle(`Contrat BTM DRIVE ${c.reference}`);pdf.setAuthor(c.agency.name)
 const fonts:PDFFont[]=await Promise.all(['@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff','@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff'].map(async f=>{const b=await readFile(path.join(process.cwd(),'node_modules',f));return pdf.embedFont(f.includes('arabic')?pdfFontBytes(b):b,{subset:!f.includes('arabic')})}))
 const serif=await pdf.embedFont(StandardFonts.TimesRoman),serifBold=await pdf.embedFont(StandardFonts.TimesRomanBold)
 const W=595.28,H=841.89,sx=W/1058,sy=H/1486
 const page=pdf.addPage([W,H]),d=c.details??{}
 const recto=await pdf.embedPng(await readFile(path.join(process.cwd(),'public/contracts/recto.png')));page.drawImage(recto,{x:0,y:0,width:W,height:H})
 function clear(x:number,y:number,w:number,h:number,p=page){p.drawRectangle({x:x*sx,y:H-(y+h)*sy,width:w*sx,height:h*sy,color:rgb(1,1,1)})}
 function write(value:string|number|undefined,x:number,y:number,w=300,size=15,p=page){if(value===undefined||value==='')return;const str=String(value).replace(/\s+/g,' ');const runs=receiptTextRuns(str,fonts),width=runs.reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size*sx),0),fs=Math.min(size*sx,w*sx/Math.max(width,.01)*size*sx);let cursor=x*sx;for(const r of runs){p.drawText(r.text,{x:cursor,y:H-y*sy,size:fs,font:r.font,color:rgb(.04,.1,.35)});cursor+=r.font.widthOfTextAtSize(r.text,fs)}}
 function local(v:string){return new Intl.DateTimeFormat('fr-MA',{timeZone:'Africa/Casablanca',day:'2-digit',month:'2-digit',year:'numeric'}).format(new Date(v))}
 function time(v:string){return new Intl.DateTimeFormat('fr-MA',{timeZone:'Africa/Casablanca',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(v))}
 clear(804,137,161,37);write(c.reference,810,164,146,22)
 write(c.vehicle.name,323,196,156);write(c.vehicle.registration,638,196,294)
 write(contractLocationLabel(c.pickupLocation),100,259,164);clear(99,273,168,20);write(local(c.pickupAt),100,287,160);write(time(c.pickupAt),100,313,160)
 write(contractLocationLabel(c.returnLocation),350,259,160);clear(349,273,163,20);write(local(c.returnAt),350,287,160);write(time(c.returnAt),350,313,160)
 write(d.extension1,658,276,348);write(d.extension2,658,311,348)
 for(const [index,prefix] of ['driver','second'].entries()){
  const y=index===0?0:184
  const val=(suffix:string)=>d[`${prefix}${suffix}` as keyof typeof d] as string|undefined
  write(index===0?c.customer.name:d.secondName,162,383+y,838);write(val('Address'),110,403+y,895)
  write(index===0?c.customer.phone:d.secondPhone,550,420+y,452)
  write(val('Nationality'),132,442+y,360);write(val('BirthPlace'),556,442+y,158);write(val('BirthDate'),752,442+y,256)
  write(val('Identity'),132,463+y,359);write(val('IdentityPlace'),556,463+y,158);write(val('IdentityExpiry'),782,463+y,224)
  write(val('Passport'),132,484+y,360);write(val('PassportDate'),570,484+y,180);write(val('PassportExpiry'),785,484+y,222)
  write(val('License'),132,505+y,360);write(val('LicenseDate'),570,505+y,180);write(val('LicenseExpiry'),785,505+y,222)
 }
 Object.keys(contractPaperFields).forEach((key,i)=>{if(d[key as keyof typeof contractPaperFields])write('X',190,815+i*38,20,25)})
 const days=Math.max(1,Math.ceil((Date.parse(c.returnAt)-Date.parse(c.pickupAt))/86400000));write(days,673,805,43);write(c.dailyRate,784,805,72);write(c.total,916,805,72)
 for(let i=1;i<=3;i++){const y=855+(i-1)*54;write(d[`advance${i}` as keyof typeof d] as string,730,y,108);write(d[`balance${i}` as keyof typeof d] as string,915,y,89);write(d[`paymentDate${i}` as keyof typeof d] as string,710,y+28,225)}
 clear(666,1005,345,24);write('Franchise assurance :',670,1021,173,14);write(d.insuranceExcess?`${d.insuranceExcess} DH`:'À renseigner',852,1021,155,14)
 write(d.departureKm,173,1053,338);write(d.returnKm,674,1053,335)
 // Keep the car drawings unobstructed; detailed observations are on the annex.
 write(d.fuel?`Niveau : ${d.fuel}`:'',805,1190,200,13)
 clear(31,1228,476,84);clear(529,1228,495,84)
 for(const [i,s] of [c.agencySignature,c.clientSignature].entries()){if(!s)continue;const img=await pdf.embedPng(Buffer.from(s.image.split(',')[1],'base64'));const fit=img.scaleToFit(225,36);page.drawImage(img,{x:(i?558:55)*sx,y:H-1290*sy,width:fit.width,height:fit.height});write(s.name,i?558:55,1308,425,12)}
 if(!c.clientSignature)write('PROJET — SIGNATURE CLIENT EN ATTENTE',32,1426,990,14)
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
 function line(value:string,size=10,bold=false){const font=bold?fonts[3]:fonts[0];let text='';const flush=()=>{if(ay<55){annex=pdf.addPage([W,H]);ay=790}let x=35;for(const run of receiptTextRuns(text,fonts)){annex.drawText(run.text,{x,y:ay,size,font:bold&&run.font===fonts[0]?font:run.font});x+=run.font.widthOfTextAtSize(run.text,size)}ay-=size+5;text=''};for(const word of value.split(/\s+/)){const candidate=text?text+' '+word:word;const width=receiptTextRuns(candidate,fonts).reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size),0);if(width>520&&text)flush();if(receiptTextRuns(word,fonts).reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size),0)>520){for(const ch of word){if(receiptTextRuns(text+ch,fonts).reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size),0)>520)flush();text+=ch}}else text=text?text+' '+word:word}if(text)flush()}
 line('BTM DRIVE S.A.R.L — ANNEXE AU CONTRAT',15,true);line(`Référence : ${c.reference} · Document : ${c.id}`,9);line(`${c.agency.address} · ${c.agency.phone} · ${c.agency.email}`,9)
 line('Données complémentaires du contrat',12,true)
 // Customer PDFs never expose partner-only fields, including legacy snapshots.
 for(const [key,label] of Object.entries(clientContractFields)){const value=d[key as keyof typeof clientContractFields];if(value)line(`${label} : ${value}`)}
 line(`Kilométrage inclus : ${c.vehicle.includedKm} km/jour · Kilomètre supplémentaire : ${c.vehicle.extraKm} DH`)
 line('Conditions complémentaires validées par l’agence',12,true)
 for(const paragraph of c.terms.split('\n'))if(paragraph.trim())line(paragraph)
 line(`Signature agence : ${c.agencySignature.name} · ${c.agencySignature.role} · version ${c.agencySignature.revision}`,8)
 if(c.clientSignature){line(`Signé le ${new Date(c.clientSignature.signedAt).toLocaleString('fr-MA',{timeZone:'Africa/Casablanca'})}`,8);line(c.clientSignature.consent,8);line(`Empreinte avant signature : ${c.clientSignature.documentHash}`,7)}
 line(`Empreinte du document : ${signatureDigest(JSON.stringify(c))}`,7);line('Signatures graphiques enregistrées ; aucun certificat numérique incorporé.',8)
 pdf.getPages().forEach((p,i)=>p.drawText(`${c.reference} · ${i+1}/${pdf.getPageCount()}`,{x:35,y:14,size:7,font:fonts[0]}))
 return pdf.save()
}
