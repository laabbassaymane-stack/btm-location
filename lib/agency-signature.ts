import { PDFDocument } from 'pdf-lib'
import { createHash } from 'node:crypto'
import UPNG from '@pdf-lib/upng'
import fontkit from '@pdf-lib/fontkit'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

export type AgencySignature = { name:string; role:string; image:string; enabled:boolean; contractEnabled:boolean; contractTerms:string; revision:number; updatedAt:string; actor:string; reason:string }
let characters:Promise<Set<number>>|undefined
async function supportedText(value:string){
  characters??=Promise.all(['@fontsource/noto-sans/files/noto-sans-latin-400-normal.woff','@fontsource/noto-sans/files/noto-sans-latin-ext-700-normal.woff','@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-700-normal.woff'].map(async file=>(fontkit.create(await readFile(path.join(process.cwd(),'node_modules',file))) as unknown as {characterSet:number[]}).characterSet)).then(sets=>new Set(sets.flat()))
  const supported=await characters
  for(const character of value)if(!/\s/.test(character)&&!supported.has(character.codePointAt(0)!))throw new Error(`Caractère non pris en charge dans le PDF : ${character}.`)
}

export async function validateSignature(body:unknown) {
  const value = body as Record<string,unknown>
  if (!value || typeof value !== 'object') throw new Error('Données invalides.')
  for (const key of ['name','role','reason']) {
    if (typeof value[key] !== 'string' || (value[key] as string).trim().length < 2 || (value[key] as string).length > 120 || /[\r\n\x00-\x1f]/.test(value[key] as string)) throw new Error('Nom, fonction et motif requis (2 à 120 caractères).')
  }
  if (value.authorized !== true) throw new Error('Confirmez votre autorisation à utiliser cette signature.')
  if(typeof value.contractEnabled!=='boolean'||typeof value.contractTerms!=='string'||value.contractTerms.length>20000)throw new Error('Conditions du contrat invalides.')
  if(value.contractEnabled&&(value.contractTerms.trim().length<100||value.termsApproved!==true))throw new Error('Ajoutez les conditions complètes et confirmez leur validation avant d’activer les contrats.')
  if (typeof value.enabled !== 'boolean' || !Number.isInteger(value.revision) || Number(value.revision) < 0) throw new Error('Version ou activation invalide.')
  if (typeof value.image !== 'string' || value.image.length > 350_000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value.image)) throw new Error('Signature PNG requise, 250 Ko maximum.')
  const bytes = Buffer.from(value.image.split(',')[1], 'base64')
  if (bytes.length < 24 || bytes.length > 250_000 || bytes.subarray(0,8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Image PNG invalide.')
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20)
  if (width < 20 || height < 10 || width > 1600 || height > 800) throw new Error('Dimensions PNG requises : 20–1600 × 10–800 pixels.')
  try { const pdf = await PDFDocument.create(); await pdf.embedPng(bytes) } catch { throw new Error('Image PNG illisible.') }
  let pixels:Uint8Array
  try { const decoded=UPNG.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer);if(decoded.frames.length>1)throw new Error();pixels=new Uint8Array(UPNG.toRGBA8(decoded)[0]) } catch { throw new Error('Utilisez un PNG fixe valide.') }
  let ink=0
  for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>50&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<220)ink++
  if(ink<30)throw new Error('La signature est vide. Dessinez ou importez une signature visible.')
  await supportedText(`${value.name} ${value.role} ${value.contractTerms}`)
  return { name:(value.name as string).trim(), role:(value.role as string).trim(), reason:(value.reason as string).trim(), image:value.image, enabled:value.enabled, contractEnabled:value.contractEnabled, contractTerms:value.contractTerms.trim(), revision:Number(value.revision) }
}

export const signatureDigest = (value:string) => createHash('sha256').update(value).digest('hex')
