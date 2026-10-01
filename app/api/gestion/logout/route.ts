import { NextResponse } from 'next/server'
import { backendEndpoint, backendFetch, staffCookie, validOrigin } from '@/lib/admin-backend'
import { endOwnerSession } from '@/lib/cms-store'

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  const token = request.headers.get('cookie')?.split(';').map(part=>part.trim()).find(part=>part.startsWith(`${staffCookie}=`))?.slice(staffCookie.length+1)
  if (token?.startsWith('cms.')) await endOwnerSession(decodeURIComponent(token)).catch(() => null)
  else if (token) await backendFetch(backendEndpoint('logout'), decodeURIComponent(token), { method:'POST' }).catch(() => null)
  const response = NextResponse.json({ ok:true })
  response.cookies.delete(staffCookie)
  return response
}
