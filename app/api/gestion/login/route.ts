import { NextResponse } from 'next/server'
import { backendEndpoint, backendFetch, backendJson, extractToken, publicError, sessionFromToken, staffCookie, validOrigin } from '@/lib/admin-backend'
import { CmsStoreError, ownerLogin } from '@/lib/cms-store'

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const body = await request.json()
    const email = String(body.email ?? '').trim()
    const password = String(body.password ?? '')
    if (!email || !password) return Response.json({ message:'Renseignez votre identifiant et votre mot de passe.' }, { status:400 })
    if (process.env.CMS_OWNER_EMAIL) {
      const local = await ownerLogin(email, password)
      if (local) {
        const response = NextResponse.json({ user:{ id:'cms-owner', ...local.owner, role:'owner', source:'cms' } })
        response.cookies.set(staffCookie, local.token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', path:'/', maxAge:60*60*8 })
        return response
      }
      if (email.toLowerCase() === process.env.CMS_OWNER_EMAIL.trim().toLowerCase()) return Response.json({ message:'Identifiants incorrects.' }, { status:401 })
    }
    const login = await backendFetch(backendEndpoint('login'), undefined, { method:'POST', body:JSON.stringify({ email, password }) })
    const payload = await backendJson(login)
    const token = extractToken(payload)
    if (!token) return Response.json({ message:'Format de connexion non reconnu. Vérifiez le contrat de l’API.' }, { status:502 })
    const user = await sessionFromToken(token)
    const response = NextResponse.json({ user })
    response.cookies.set(staffCookie, token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', path:'/', maxAge:60*60*8 })
    return response
  } catch (error) { return error instanceof CmsStoreError ? Response.json({ message:error.message }, { status:503 }) : publicError(error) }
}
