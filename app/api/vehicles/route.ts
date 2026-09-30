import { createAdminClient } from '@/lib/supabase/admin'
import { mapPublicVehicle, publicVehicleSelect, type PublicVehicleRow } from '@/lib/public-vehicle'

export async function GET() {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('vehicles')
    .select(publicVehicleSelect)
    .eq('status', 'active')
    .order('display_order')
    .order('brand')

  if (error) {
    console.error('Unable to load public vehicles:', error)
    return Response.json({ message: 'Impossible de charger les véhicules.' }, { status: 500 })
  }

  return Response.json((data as unknown as PublicVehicleRow[]).map(mapPublicVehicle), {
    headers: { 'Cache-Control': 'no-store' },
  })
}
