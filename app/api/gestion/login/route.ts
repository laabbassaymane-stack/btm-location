import { NextResponse } from 'next/server'
import { backendEndpoint, backendFetch, backendJson, extractToken, publicError, sessionFromToken, staffCookie, validOrigin } from '@/lib/admin-backend'

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const body = await request.json()
    const email = String(body.email ?? '').trim()
    const password = String(body.password ?? '')
    if (!email || !password) return Response.json({ message:'Renseignez votre identifiant et votre mot de passe.' }, { status:400 })
    const login = await backendFetch(backendEndpoint('login'), undefined, { method:'POST', body:JSON.stringify({ email, password }) })
    const payload = await backendJson(login)
    const token = extractToken(payload)
    if (!token) return Response.json({ message:'Format de connexion non reconnu. Vérifiez le contrat de l’API.' }, { status:502 })
    const user = await sessionFromToken(token)
    const response = NextResponse.json({ user })
    response.cookies.set(staffCookie, token, { httpOnly:true, secure:process.env.NODE_ENV==='production', sameSite:'lax', path:'/', maxAge:60*60*8 })
    return response
  } catch (error) { return publicError(error) }
}
