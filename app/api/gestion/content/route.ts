import { cmsOwner } from '@/lib/cms-auth'
import { publicError, validOrigin } from '@/lib/admin-backend'
import { CmsStoreError, contentRecord, saveContent } from '@/lib/cms-store'
import { parseSiteContent } from '@/lib/content-validation'

export async function GET() {
  try {
    await cmsOwner()
    const record = await contentRecord()
    return Response.json(record, { headers:{ 'Cache-Control':'no-store' } })
  } catch (error) { return cmsError(error) }
}

export async function PUT(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const owner = await cmsOwner()
    const raw = await request.text()
    if (raw.length > 1_000_000) return Response.json({ message:'Le contenu dépasse 1 Mo.' }, { status:413 })
    const body = JSON.parse(raw)
    const revision = Number(body.revision)
    if (!Number.isInteger(revision) || revision < 1) return Response.json({ message:'Version invalide.' }, { status:400 })
    let content
    try { content = parseSiteContent(body.content) }
    catch (error) { return Response.json({ message:error instanceof Error?error.message:'Contenu invalide.' }, { status:400 }) }
    const next = await saveContent(content, revision, owner.email)
    return Response.json({ revision:next })
  } catch (error) { return cmsError(error) }
}

export function cmsError(error: unknown) {
  if (error instanceof SyntaxError) return Response.json({ message:'Données invalides.' }, { status:400 })
  if (error instanceof CmsStoreError) return Response.json({ message:error.message }, { status:error.status })
  return publicError(error)
}
