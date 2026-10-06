import { cmsOwner } from '@/lib/cms-auth'
import { BackendError, validOrigin } from '@/lib/admin-backend'
import { createClient } from '@/lib/supabase/server'
import { cmsError } from '@/lib/cms-error'

export async function POST(request: Request) {
  if (!validOrigin(request)) return Response.json({ message:'Origine non autorisée.' }, { status:403 })
  try {
    const owner = await cmsOwner()
    const body = await request.json()
    const current = String(body.current ?? '')
    const replacement = String(body.replacement ?? '')
    if (replacement.length < 12) throw new BackendError('Le nouveau mot de passe doit contenir au moins 12 caractères.', 400)

    const supabase = await createClient()
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: owner.email,
      password: current,
    })
    if (signInError) throw new BackendError('Mot de passe actuel incorrect.', 400)

    const { error: updateError } = await supabase.auth.updateUser({ password: replacement })
    if (updateError) throw new BackendError('Le mot de passe n’a pas pu être modifié.', 400)

    await supabase.auth.signOut()
    return Response.json({ ok:true })
  } catch (error) { return cmsError(error) }
}
