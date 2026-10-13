import {PDFDocument} from 'pdf-lib'
import {createHash} from 'node:crypto'
import {query} from './cms-store'
import type {Contract} from './contract-types'

export const paperFileHash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex')
export async function paperFilePdf(file:File){
 if(file.size<1||file.size>3*1024*1024)throw new Error('Ajoutez le contrat signé en PDF, JPEG ou PNG (3 Mo maximum).')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const pdfMagic=Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-'
 if(pdfMagic){const pdf=await PDFDocument.load(bytes);if(pdf.getPageCount()<1||pdf.getPageCount()>20)throw new Error('Le contrat signé doit contenir entre 1 et 20 pages.');return bytes}
 const png=Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255
 if(!png&&!jpg)throw new Error('Format invalide : PDF, JPEG ou PNG attendu.')
 const pdf=await PDFDocument.create(),image=png?await pdf.embedPng(bytes):await pdf.embedJpg(bytes),page=pdf.addPage([595,842]),size=image.scaleToFit(555,802)
 page.drawImage(image,{x:(595-size.width)/2,y:(842-size.height)/2,width:size.width,height:size.height})
 return pdf.save()
}
export async function paperSignedPdf(contract:Contract){
 const rows=await query('SELECT content FROM rental_contract_paper_files WHERE contract_id=$1',[contract.id])
 if(!contract.paperSignature||!rows.length)throw new Error('Copie signée indisponible.')
 const bytes=Buffer.from(String(rows[0].content),'base64')
 if(paperFileHash(bytes)!==contract.paperSignature.attachmentHash)throw new Error('Copie signée altérée.')
 return bytes
}
