import {publicError} from './admin-backend'
import {CmsStoreError} from './cms-store'

export function cmsError(error: unknown) {
  if (error instanceof SyntaxError) return Response.json({ message:'Données invalides.' }, { status:400 })
  if (error instanceof CmsStoreError) return Response.json({ message:error.message }, { status:error.status })
  return publicError(error)
}
