import {readFile} from 'node:fs/promises'
import path from 'node:path'
import fontkit from '@pdf-lib/fontkit'
import {PDFDocument,rgb,type PDFFont,type PDFPage} from 'pdf-lib'
import {pdfFontBytes} from './pdf-font'
import {receiptTextRuns} from './receipt-text'
import type {Operation} from './operations'

const A4:[number,number]=[595.28,841.89]
const black=rgb(.06,.06,.07),muted=rgb(.40,.40,.44),red=rgb(.79,.12,.14),line=rgb(.87,.87,.89),soft=rgb(.97,.97,.98)
const money=(value:unknown)=>`${new Intl.NumberFormat('fr-MA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(value||0))} DH`
const dateTime=(value:unknown)=>new Intl.DateTimeFormat('fr-MA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(String(value)))

type Fonts={regular:PDFFont;bold:PDFFont;extended:PDFFont;arabic:PDFFont}

function drawText(page:PDFPage,text:string,x:number,y:number,size:number,fonts:Fonts,options:{bold?:boolean;maxWidth?:number;color?:ReturnType<typeof rgb>}={}){
  const candidates=options.bold?[fonts.bold,fonts.extended,fonts.arabic]:[fonts.regular,fonts.extended,fonts.arabic]
  const runs=receiptTextRuns(text||'-',candidates),natural=runs.reduce((sum,run)=>sum+run.font.widthOfTextAtSize(run.text,size),0)
  const fitted=options.maxWidth&&natural>options.maxWidth?size*options.maxWidth/natural:size
  let cursor=x
  for(const run of runs){page.drawText(run.text,{x:cursor,y,size:fitted,font:run.font,color:options.color??black});cursor+=run.font.widthOfTextAtSize(run.text,fitted)}
}

function row(page:PDFPage,label:string,value:string,y:number,fonts:Fonts){
  page.drawText(label,{x:50,y,size:8,font:fonts.regular,color:muted})
  drawText(page,value,50,y-18,11,fonts,{bold:true,maxWidth:495})
  page.drawLine({start:{x:50,y:y-32},end:{x:545,y:y-32},thickness:.7,color:line})
}

export function invoicePdfSummary(record:Operation){
  if(record.kind!=='invoice')throw new Error('Invoice required')
  const d=record.data
  return{
    title:`Facture ${String(d.number)}`,
    customer:String(d.billingName),
    reservation:String(d.reference),
    vehicle:`${String(d.vehicleName)} · ${String(d.registration)}`,
    period:`${dateTime(d.pickupAt)} - ${dateTime(d.returnAt)}`,
    amounts:[
      ['Location du véhicule',money(d.rentalTotal)],
      ['Frais complémentaires validés',money(d.extraTotal)],
      ['Total hors taxe calculé',money(d.net)],
      [`Taxe incluse (${String(d.taxRate)} %)`,money(d.tax)],
      ['Total',money(d.total)],
      ["Réglé à l'émission",money(d.paid)],
      ["Solde à l'émission",money(d.balance)],
    ] as [string,string][],
  }
}

export async function invoicePdf(record:Operation){
  const summary=invoicePdfSummary(record),d=record.data,document=await PDFDocument.create()
  document.registerFontkit(fontkit)
  document.setTitle(summary.title);document.setAuthor(String(d.agencyName));document.setSubject('Facture de location BTM DRIVE')
  const [regularBytes,boldBytes,extendedBytes,arabicBytes]=await Promise.all([
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-700-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff')),
    readFile(path.join(process.cwd(),'node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff')),
  ])
  const fonts:Fonts={regular:await document.embedFont(regularBytes,{subset:true}),bold:await document.embedFont(boldBytes,{subset:true}),extended:await document.embedFont(extendedBytes,{subset:true}),arabic:await document.embedFont(pdfFontBytes(arabicBytes))}
  const page=document.addPage(A4)
  try{const logo=await document.embedJpg(await readFile(path.join(process.cwd(),'public/btm-drive-logo.jpg')));const fit=logo.scaleToFit(105,72);page.drawImage(logo,{x:50,y:742,width:fit.width,height:fit.height})}catch{}
  drawText(page,String(d.agencyName),330,790,11,fonts,{bold:true,maxWidth:215})
  drawText(page,String(d.agencyAddress),330,772,8,fonts,{maxWidth:215,color:muted})
  drawText(page,`${String(d.agencyPhone)} · ${String(d.agencyEmail)}`,330,756,8,fonts,{maxWidth:215,color:muted})
  page.drawLine({start:{x:50,y:725},end:{x:545,y:725},thickness:2,color:red})
  drawText(page,summary.title,50,684,24,fonts,{bold:true,maxWidth:350})
  drawText(page,String(d.date),440,689,10,fonts,{bold:true,maxWidth:105})
  page.drawRectangle({x:50,y:595,width:495,height:62,color:soft})
  drawText(page,'FACTURÉ À',63,637,8,fonts,{bold:true,color:red})
  drawText(page,summary.customer,63,616,12,fonts,{bold:true,maxWidth:220})
  drawText(page,String(d.billingAddress),310,616,9,fonts,{maxWidth:222})
  if(d.billingTaxId)drawText(page,`ICE / identifiant : ${String(d.billingTaxId)}`,310,600,8,fonts,{maxWidth:222,color:muted})
  row(page,'Réservation',summary.reservation,560,fonts)
  row(page,'Véhicule remis',summary.vehicle,505,fonts)
  row(page,'Période de location',summary.period,450,fonts)
  let y=382
  for(const [label,value] of summary.amounts){
    const emphasis=label==='Total'
    if(emphasis)page.drawRectangle({x:50,y:y-8,width:495,height:28,color:soft})
    drawText(page,label,62,y,9,fonts,{bold:emphasis,maxWidth:330})
    drawText(page,value,432,y,9,fonts,{bold:emphasis,maxWidth:101})
    y-=31
  }
  if(d.notes)drawText(page,String(d.notes),50,145,8,fonts,{maxWidth:495,color:muted})
  if(d.agencyInvoiceTerms)drawText(page,String(d.agencyInvoiceTerms),50,128,8,fonts,{maxWidth:495,color:muted})
  if(d.agencyBank)drawText(page,`Coordonnées bancaires : ${String(d.agencyBank)}`,50,111,8,fonts,{maxWidth:495,color:muted})
  page.drawLine({start:{x:50,y:88},end:{x:545,y:88},thickness:.7,color:line})
  const identifiers=[d.agencyICE&&`ICE : ${d.agencyICE}`,d.agencyIF&&`IF : ${d.agencyIF}`,d.agencyRC&&`RC : ${d.agencyRC}`].filter(Boolean).join(' · ')
  if(identifiers)drawText(page,identifiers,50,70,7,fonts,{maxWidth:495,color:muted})
  drawText(page,`Document ${record.id} · Version ${record.revision} · Facture figée à l'émission`,50,54,7,fonts,{maxWidth:495,color:muted})
  return document.save()
}
