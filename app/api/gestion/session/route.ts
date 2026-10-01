import { backendConfigured, currentStaff, publicError } from '@/lib/admin-backend'
import { cookies } from 'next/headers'
import { staffCookie } from '@/lib/admin-backend'
import { ownerFromToken } from '@/lib/cms-store'

export async function GET() {
  try {
    const token = (await cookies()).get(staffCookie)?.value
    if (!token) return Response.json({ message:'Connexion requise.' }, { status:401 })
    if (token?.startsWith('cms.')) {
      const owner = await ownerFromToken(token)
      return owner ? Response.json({ user:{ id:'cms-owner', ...owner, role:'owner', source:'cms' } }, { headers:{ 'Cache-Control':'no-store' } }) : Response.json({ message:'Session expirée.' }, { status:401 })
    }
    if (!backendConfigured()) return Response.json({ message:'Session expirée.' }, { status:401 })
    const { user } = await currentStaff(); return Response.json({ user }, { headers:{ 'Cache-Control':'no-store' } })
  }
  catch (error) { return publicError(error) }
}
