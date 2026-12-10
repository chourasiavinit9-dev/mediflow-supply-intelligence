// Bearer-token sign-in, oversized-body guard, store selection and AI cache expiry in the memory store.
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getDashboard } from '@/app/api/dashboard/route'
import { SECURITY_LIMITS } from '@/lib/constants'
import { memoryDataStore, resetMemoryStore } from '@/lib/data/memoryStore'
import { getSupplyStore } from '@/lib/data/store'
import { resetRateLimitsForTest } from '@/lib/security/rateLimit'
import { buildRuleBasedFallback } from '@/lib/services/aiPrompts'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import { buildDemoActor } from '@/lib/auth/session'

const verifyIdTokenMock = vi.fn()

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => ({ verifyIdToken: verifyIdTokenMock }),
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

function dashboardRequest(headers: Record<string, string>): NextRequest {
  return new NextRequest('http://localhost/api/dashboard', { method: 'GET', headers })
}

describe('Firebase bearer tokens on API routes', () => {
  beforeEach(() => {
    resetMemoryStore()
    resetRateLimitsForTest()
    verifyIdTokenMock.mockReset()
  })

  it('signs in a verified Google account as a pharmacist at the default facility', async () => {
    verifyIdTokenMock.mockResolvedValue({ uid: 'uid-1', email: 'a@b.org', email_verified: true })
    const response = await getDashboard(dashboardRequest({ authorization: 'Bearer token-123' }))
    const body = (await response.json()) as {
      snapshot: { actor: { role: string; facilityId: string; name: string } }
    }
    expect(response.status).toBe(200)
    expect(body.snapshot.actor).toMatchObject({
      role: 'PHARMACIST',
      facilityId: 'FAC-A',
      name: 'a@b.org',
    })
  })

  it('keeps the role and facility claims of a verified account', async () => {
    verifyIdTokenMock.mockResolvedValue({
      uid: 'uid-2',
      email: 'm@b.org',
      email_verified: true,
      name: 'Manager',
      role: 'SUPPLY_MANAGER',
      facilityId: 'FAC-B',
    })
    const response = await getDashboard(dashboardRequest({ authorization: 'Bearer token-456' }))
    const body = (await response.json()) as {
      snapshot: { actor: { role: string; facilityId: null } }
    }
    expect(body.snapshot.actor).toMatchObject({ role: 'SUPPLY_MANAGER', facilityId: null })
  })

  it('rejects an unverified email and an empty bearer token with 401', async () => {
    verifyIdTokenMock.mockResolvedValue({ uid: 'uid-3', email: 'x@b.org', email_verified: false })
    const unverified = await getDashboard(dashboardRequest({ authorization: 'Bearer token-789' }))
    expect(unverified.status).toBe(401)
    const empty = await getDashboard(dashboardRequest({ authorization: 'Bearer   ' }))
    expect(empty.status).toBe(401)
    expect(verifyIdTokenMock).toHaveBeenCalledOnce()
  })

  it('refuses a declared body larger than the limit with 413 before any work', async () => {
    const tooLarge = String(SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES + 1)
    const response = await getDashboard(dashboardRequest({ 'content-length': tooLarge }))
    expect(response.status).toBe(413)
  })
})

describe('store selection and memory cache', () => {
  afterEach(() => {
    delete process.env.MEDIFLOW_STORAGE_MODE
    vi.useRealTimers()
  })

  it('uses the memory store when forced, and when Firebase is not configured', () => {
    process.env.MEDIFLOW_STORAGE_MODE = 'memory'
    expect(getSupplyStore()).toBe(memoryDataStore)
    delete process.env.MEDIFLOW_STORAGE_MODE
    expect(getSupplyStore()).toBe(memoryDataStore)
  })

  it('drops an AI answer from the memory cache once it expires', async () => {
    resetMemoryStore()
    const snapshot = await getDashboardSnapshot(buildDemoActor('SUPPLY_MANAGER'))
    const fallback = buildRuleBasedFallback(snapshot, {
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
    })
    const answer = { ...fallback, source: 'gemini' as const, model: 'gemini-3.5-flash-lite' }
    await memoryDataStore.setCachedAi('expiring-key', answer, 1_000)
    expect((await memoryDataStore.getCachedAi('expiring-key'))?.cached).toBe(true)
    vi.useFakeTimers()
    vi.setSystemTime(Date.now() + 5_000)
    expect(await memoryDataStore.getCachedAi('expiring-key')).toBeNull()
  })
})
