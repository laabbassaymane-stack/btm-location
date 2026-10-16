import 'server-only'
import { BackendError } from './admin-backend'
import { createClient } from './supabase/server'

export async function cmsOwner() {
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()
  const userId = claimsData?.claims?.sub
  if (claimsError || !userId) throw new BackendError('Connexion requise.', 401)

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('full_name, role, is_active')
    .eq('id', userId)
    .single()

  if (profileError || !profile?.is_active) {
    await supabase.auth.signOut()
    throw new BackendError('Session expirée.', 401)
  }
  if (profile.role !== 'owner') {
    throw new BackendError('Accès réservé au propriétaire.', 403)
  }

  const { data: userData } = await supabase.auth.getUser()
  return {
    id: userId,
    email: userData.user?.email ?? userId,
    name: profile.full_name,
  }
}
