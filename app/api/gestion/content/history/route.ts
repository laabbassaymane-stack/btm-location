import { cmsOwner } from '@/lib/cms-auth'
import { validOrigin } from '@/lib/admin-backend'
import { contentHistory, restoreContent } from '@/lib/cms-store'
import { cmsError } from '@/lib/cms-error'

export async function GET() {
  try { await cmsOwner(); return Response.json({ items:await contentHistory() }, { headers:{ 'Cache-Control':'no-store' } }) }
  catch (error) { return cmsError(error) }
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const owner = await cmsOwner()
    const body = await request.json()
    const revision = Number(body.revision)
    if (!Number.isInteger(revision) || revision < 1) return Response.json({ message:'Version invalide.' }, { status:400 })
    return Response.json({ revision:await restoreContent(revision, owner.email) })
  } catch (error) { return cmsError(error) }
}
