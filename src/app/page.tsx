// Server-rendered entry page hydrating initial MediFlow workspace without login friction.
import { cookies } from 'next/headers'
import { buildDemoActor, verifySignedSessionToken } from '@/lib/auth/session'
import { SECURITY_LIMITS } from '@/lib/constants'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import { MediFlowShell } from '@/components/mediflow/MediFlowShell'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const cookieStore = await cookies()
  const rawToken = cookieStore.get(SECURITY_LIMITS.SESSION_COOKIE_NAME)?.value
  const verified = rawToken ? verifySignedSessionToken(rawToken) : null
  const actor = verified ?? buildDemoActor('SUPPLY_MANAGER')
  const snapshot = await getDashboardSnapshot(actor)
  return <MediFlowShell initialSnapshot={snapshot} hasCookie={Boolean(verified)} />
}
