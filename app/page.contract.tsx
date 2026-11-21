import { ContractWorkspace } from '@/components/contract-workspace'
import { BackendError } from '@/lib/admin-backend'
import { operationsActor } from '@/lib/operations-store'

export const dynamic = 'force-dynamic'

export default async function Page() {
  let staff: { name: string; role: string } | null = null
  try {
    const { name, role } = await operationsActor()
    staff = { name, role }
  } catch (error) {
    if (!(error instanceof BackendError) || ![401, 403].includes(error.status)) throw error
  }
  return <ContractWorkspace staff={staff} />
}
