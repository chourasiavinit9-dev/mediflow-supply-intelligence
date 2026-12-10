// Route tests for the demo scenario loader: auth, demo-only guard, reset effect, audit entry, and rate limit.
import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getDashboard } from '@/app/api/dashboard/route'
import { POST as postDemoReset } from '@/app/api/demo/reset/route'
import { POST as postProposal } from '@/app/api/proposals/route'
import { buildDemoActor, createSignedSessionToken } from '@/lib/auth/session'
import { SECURITY_LIMITS } from '@/lib/constants'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { resetRateLimitsForTest } from '@/lib/security/rateLimit'
import type { VerifiedActor } from '@/lib/types'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

function requestAs(actor: VerifiedActor | null, url: string, body?: unknown): NextRequest {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (actor) {
    headers.set(
      'cookie',
      `${SECURITY_LIMITS.SESSION_COOKIE_NAME}=${createSignedSessionToken(actor)}`
    )
  }
  const method = body === undefined ? 'GET' : 'POST'
  return new NextRequest(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

const MANAGER = buildDemoActor('SUPPLY_MANAGER')
const RESET_URL = 'http://localhost/api/demo/reset'

async function readDashboard() {
  const response = await getDashboard(requestAs(MANAGER, 'http://localhost/api/dashboard'))
  return (await response.json()).snapshot
}

describe('POST /api/demo/reset', () => {
  beforeEach(() => {
    resetMemoryStore()
    resetRateLimitsForTest()
  })

  it('rejects an unauthenticated caller', async () => {
    const response = await postDemoReset(requestAs(null, RESET_URL, {}))
    expect(response.status).toBe(401)
  })

  it('rejects a body that carries unexpected fields', async () => {
    const response = await postDemoReset(requestAs(MANAGER, RESET_URL, { role: 'APPROVER' }))
    expect(response.status).toBe(400)
  })

  it('refuses a verified real account because only demo sessions may reset data', async () => {
    const realAccount: VerifiedActor = { ...MANAGER, authSource: 'firebase' }
    const response = await postDemoReset(requestAs(realAccount, RESET_URL, {}))
    expect(response.status).toBe(403)
  })

  it('restores the seeded proposals and records who loaded the scenario', async () => {
    const seeded = await readDashboard()
    await postProposal(
      requestAs(MANAGER, 'http://localhost/api/proposals', {
        donorFacilityId: 'FAC-B',
        recipientFacilityId: 'FAC-A',
        medicineId: 'MED-X',
      })
    )
    const response = await postDemoReset(requestAs(MANAGER, RESET_URL, {}))
    expect(await response.json()).toEqual({ reset: true })
    const restored = await readDashboard()
    expect(restored.proposals.map((p: { id: string }) => p.id)).toEqual(
      seeded.proposals.map((p: { id: string }) => p.id)
    )
    expect(restored.auditLogs[0].eventType).toBe('DEMO_SCENARIO_LOADED')
    expect(restored.auditLogs[0].actorUid).toBe(MANAGER.uid)
  })

  it('is rate limited like the other auth endpoints', async () => {
    const statuses: number[] = []
    for (let call = 0; call <= SECURITY_LIMITS.RATE_LIMIT_AUTH_MAX; call += 1) {
      statuses.push((await postDemoReset(requestAs(MANAGER, RESET_URL, {}))).status)
    }
    expect(statuses.at(-1)).toBe(429)
  })
})
