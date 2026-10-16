import { cmsOwner } from '@/lib/cms-auth'
import { validOrigin } from '@/lib/admin-backend'
import { cmsError } from '../content/route'
import { signatureRecord, signatureHistory, saveSignature } from '@/lib/signature-store'
import { validateSignature } from '@/lib/agency-signature'

export const runtime = 'nodejs'
export async function GET() {
  try { await cmsOwner(); return Response.json({ signature:await signatureRecord(), history:await signatureHistory() },{headers:{'Cache-Control':'private, no-store'}}) }
  catch(error) { return cmsError(error) }
}
export async function PUT(request:Request) {
  if (!validOrigin(request)) return Response.json({message:'Origine non autorisée.'},{status:403})
  try {
    const owner = await cmsOwner()
    const raw = await request.text()
    if (raw.length>400_000) return Response.json({message:'Image trop volumineuse.'},{status:413})
    let input
    try { input=await validateSignature(JSON.parse(raw)) } catch(error) { return Response.json({message:error instanceof Error?error.message:'Signature invalide.'},{status:400}) }
    const signature=await saveSignature(input,owner.id)
    return Response.json({signature},{headers:{'Cache-Control':'private, no-store'}})
  } catch(error) { return cmsError(error) }
}
