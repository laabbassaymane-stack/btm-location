import 'server-only'
import { cookies } from 'next/headers'
import { BackendError, currentStaff, staffCookie } from './admin-backend'
import { ownerFromToken } from './cms-store'

export async function cmsOwner() {
  const token = (await cookies()).get(staffCookie)?.value
  if (!token) throw new BackendError('Connexion requise.', 401)
  if (token.startsWith('cms.')) {
    const owner = await ownerFromToken(token)
    if (!owner) throw new BackendError('Session expirée.', 401)
    return { ...owner, local:true, token }
  }
  const staff = await currentStaff()
  if (staff.user.role !== 'owner') throw new BackendError('Accès réservé au propriétaire.', 403)
  return { email:staff.user.email, name:staff.user.name, local:false, token }
}
