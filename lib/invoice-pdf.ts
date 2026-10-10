import {PDFDocument,rgb,type PDFFont} from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import type {Operation} from './operations'
import {receiptTextRuns} from './receipt-text'
import {pdfFontBytes} from './pdf-font'

const money=(value:unknown)=>`${new Intl.NumberFormat('fr-MA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value)||0)} DH`
const localDate=(value:unknown)=>new Intl.DateTimeFormat('fr-MA',{timeZone:'Africa/Casablanca',dateStyle:'medium'}).format(new Date(String(value)))

export async function invoicePdf(record:Operation){
 if(record.kind!=='invoice')throw new Error('Facture introuvable.')
 const d=record.data,pdf=await PDFDocument.create();pdf.registerFontkit(fontkit);pdf.setTitle(`Facture ${d.number}`);pdf.setAuthor(String(d.agencyName||'BTM DRIVE'))
 const [regularBytes,boldBytes,extendedBytes,arabicBytes]=await Promise.all([
  readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff')),
  readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff')),
  readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-ext-400-normal.woff')),
  readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff')),
 ]),fonts:PDFFont[]=await Promise.all([pdf.embedFont(regularBytes,{subset:true}),pdf.embedFont(boldBytes,{subset:true}),pdf.embedFont(extendedBytes,{subset:true}),pdf.embedFont(pdfFontBytes(arabicBytes))])
 const page=pdf.addPage([595.28,841.89]),red=rgb(.82,.08,.09),dark=rgb(.07,.07,.08),muted=rgb(.38,.4,.45),line=rgb(.86,.87,.89),left=48,right=547
 const ordered=(bold:boolean)=>bold?[fonts[1],fonts[2],fonts[3],fonts[0]]:fonts
 const draw=(text:unknown,x:number,y:number,size=10,bold=false,color=dark)=>{let cursor=x;for(const run of receiptTextRuns(String(text??'').normalize('NFC'),ordered(bold))){page.drawText(run.text,{x:cursor,y,size,font:run.font,color});cursor+=run.font.widthOfTextAtSize(run.text,size)}return cursor}
 const wrap=(text:unknown,x:number,y:number,width:number,size=9,bold=false,color=dark)=>{let current='',cy=y;const flush=()=>{if(current){draw(current,x,cy,size,bold,color);cy-=size+5;current=''}};for(const word of String(text??'').split(/\s+/)){const candidate=current?`${current} ${word}`:word,widthOf=receiptTextRuns(candidate,ordered(bold)).reduce((n,r)=>n+r.font.widthOfTextAtSize(r.text,size),0);if(widthOf>width&&current)flush();current=current?`${current} ${word}`:word}flush();return cy}
 try{const logo=await pdf.embedJpg(await readFile(path.join(process.cwd(),'public/btm-drive-logo.jpg')));page.drawImage(logo,{x:left,y:690,width:115,height:115})}catch{draw('BTM DRIVE',left,785,14,true,red)}
 draw(`FACTURE ${d.number}`,190,785,21,true);draw(localDate(d.date),190,758,10,false,muted)
 let companyY=735;for(const value of [d.agencyName,d.agencyAddress,[d.agencyPhone,d.agencyEmail].filter(Boolean).join(' · ')])if(value)companyY=wrap(value,190,companyY,357,9)
 page.drawLine({start:{x:left,y:672},end:{x:right,y:672},thickness:2,color:red})
 draw('FACTURÉ À',left,642,15,true);draw(d.billingName,left,616,11,true);let customerY=wrap(d.billingAddress,left,596,250,10);if(d.billingTaxId)draw(`ICE / identifiant : ${d.billingTaxId}`,left,customerY-2,9,false,muted)
 draw('RÉSERVATION',330,642,9,true,muted);draw(d.reference,330,622,11,true);draw(`${d.vehicleName} · ${d.registration}`,330,602,9);draw(`${localDate(d.pickupAt)} au ${localDate(d.returnAt)}`,330,584,9)
 const top=535;page.drawRectangle({x:left,y:top,width:right-left,height:28,color:rgb(.96,.96,.97)});draw('Prestation',left+12,top+9,9,true);draw('Montant (DH)',438,top+9,9,true)
 const rows:Array<[string,unknown]>=[['Location du véhicule',d.rentalTotal],['Frais complémentaires validés au retour',d.extraTotal],['Total hors taxe calculé',d.net],[`Taxe incluse (${d.taxRate} %)`,d.tax]]
 let y=top-31;for(const [label,amount] of rows){draw(label,left+12,y,9);draw(money(amount),438,y,9);page.drawLine({start:{x:left,y:y-10},end:{x:right,y:y-10},thickness:.6,color:line});y-=36}
 draw('TOTAL',left+12,y,11,true);draw(money(d.total),438,y,11,true);page.drawLine({start:{x:left,y:y-12},end:{x:right,y:y-12},thickness:1.2,color:dark});y-=42
 draw('Réglé à l’émission',left+12,y,9);draw(money(d.paid),438,y,9);y-=30;draw('Solde à l’émission',left+12,y,9,true);draw(money(d.balance),438,y,9,true)
 let noteY=y-50;for(const text of [d.notes,d.agencyInvoiceTerms,d.agencyBank?`Coordonnées bancaires : ${d.agencyBank}`:''])if(text)noteY=wrap(text,left,noteY,right-left,9)-7
 page.drawLine({start:{x:left,y:76},end:{x:right,y:76},thickness:.7,color:line});const legal=[d.agencyICE?`ICE : ${d.agencyICE}`:'',d.agencyIF?`IF : ${d.agencyIF}`:'',d.agencyRC?`RC : ${d.agencyRC}`:''].filter(Boolean).join(' · ');if(legal)draw(legal,left,58,8,false,muted);draw(`Document ${record.id} · Version ${record.revision}`,left,40,7,false,muted);draw('Facture conservée telle qu’émise.',left,27,7,false,muted)
 return pdf.save()
}
