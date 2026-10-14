import { randomBytes } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { put } from '@vercel/blob'
import { cmsOwner } from '@/lib/cms-auth'
import { validOrigin } from '@/lib/admin-backend'
import { cmsError } from '../content/route'
import {limitedFormData} from '@/lib/limited-form-data'

const extensions: Record<string, string> = { 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp' }

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    await cmsOwner()
    let form:FormData
    try{form=await limitedFormData(request,4_100_000,'Image trop volumineuse (4 Mo maximum).')}
    catch{return Response.json({message:'Image trop volumineuse ou formulaire invalide.'},{status:413})}
    const image = form.get('image')
    if (!(image instanceof File) || !extensions[image.type] || image.size < 1 || image.size > 4_000_000) return Response.json({ message:'Choisissez une image JPG, PNG ou WebP de 4 Mo maximum.' }, { status:400 })
    const name = `${randomBytes(16).toString('hex')}.${extensions[image.type]}`
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const result = await put(`site/${name}`, image, { access:'public', contentType:image.type })
      return Response.json({ url:result.url })
    }
    if (process.env.VERCEL) return Response.json({ message:'Connectez Vercel Blob avant d’envoyer des photos.' }, { status:503 })
    const directory = path.join(process.env.CMS_DATA_DIR || path.join(process.cwd(), 'data'), 'uploads')
    await mkdir(directory, { recursive:true })
    await writeFile(path.join(directory, name), Buffer.from(await image.arrayBuffer()))
    return Response.json({ url:`/api/gestion/media/${name}` })
  } catch (error) { return cmsError(error) }
}
