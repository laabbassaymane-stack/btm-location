import { currentStaff, publicError } from '@/lib/admin-backend'

export async function GET() {
  try { const { user } = await currentStaff(); return Response.json({ user }, { headers:{ 'Cache-Control':'no-store' } }) }
  catch (error) { return publicError(error) }
}
