import { NextResponse } from 'next/server'
import { cmsOwner } from '@/lib/cms-auth'
import { staffCookie, validOrigin } from '@/lib/admin-backend'
import { changeOwnerPassword } from '@/lib/cms-store'
import { cmsError } from '../route'

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const owner = await cmsOwner()
    if (!owner.local) return Response.json({ message:'Ce compte est géré par le backend externe.' }, { status:400 })
    const body = await request.json()
    await changeOwnerPassword(owner.email, String(body.current ?? ''), String(body.replacement ?? ''))
    const response = NextResponse.json({ ok:true })
    response.cookies.delete(staffCookie)
    return response
  } catch (error) { return cmsError(error) }
}
