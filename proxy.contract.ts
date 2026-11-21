import { NextResponse, type NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

const staffRoutes = new Set([
  '/',
  '/btm-drive-logo.jpg',
  '/api/gestion/login',
  '/api/gestion/logout',
  '/api/gestion/issued-contracts',
])

export default async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  if (pathname === '/gestion' || pathname === '/gestion/connexion') {
    return NextResponse.redirect(new URL('/', request.url))
  }
  if (!staffRoutes.has(pathname)) {
    return new NextResponse('Page introuvable', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  }
  return pathname === '/btm-drive-logo.jpg' ? NextResponse.next() : updateSession(request)
}

export const config = {
  matcher: ['/((?!_next/static/|_next/image$|favicon\\.ico$|icon\\.svg$|manifest\\.webmanifest$|pwa/).*)'],
}
