import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as postDemoAuth } from '@/app/api/auth/demo/route'
import { POST as postFirebaseAuth } from '@/app/api/auth/firebase/route'
import { POST as postLogout } from '@/app/api/auth/logout/route'
import { GET as getDashboard } from '@/app/api/dashboard/route'
import { POST as postExplain } from '@/app/api/explain/route'
import { PATCH as patchProposal } from '@/app/api/proposals/[id]/route'
import { POST as postProposal } from '@/app/api/proposals/route'
import { SECURITY_LIMITS } from '@/lib/constants'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { resetRateLimitsForTest } from '@/lib/security/rateLimit'
import { makeRequest } from './routeHelpers'

const generateContentMock = vi.fn()
const getAdminAuthMock = vi.fn<() => Promise<unknown>>(async () => null)

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: generateContentMock,
    }
  },
}))

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: () => getAdminAuthMock(),
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

describe('MediFlow API routes security, workflow, and AI caching', () => {
  beforeEach(() => {
    resetMemoryStore()
    resetRateLimitsForTest()
    generateContentMock.mockReset()
    getAdminAuthMock.mockReset()
    getAdminAuthMock.mockResolvedValue(null)
    delete process.env.GEMINI_API_KEY
  })

  it('rejects unauthenticated requests with 401', async () => {
    const resDash = await getDashboard(makeRequest({ url: 'http://localhost/api/dashboard' }))
    const resProp = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        body: { donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A', medicineId: 'MED-X' },
      })
    )
    const resExplain = await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A' },
      })
    )
    expect(resDash.status).toBe(401)
    expect(resProp.status).toBe(401)
    expect(resExplain.status).toBe(401)
  })

  it('issues signed session cookie via demo auth and scopes pharmacist dashboard', async () => {
    const authRes = await postDemoAuth(
      makeRequest({
        url: 'http://localhost/api/auth/demo',
        method: 'POST',
        body: { role: 'PHARMACIST', facilityId: 'FAC-A' },
      })
    )
    expect(authRes.status).toBe(200)
    expect(authRes.headers.get('set-cookie')).toContain(SECURITY_LIMITS.SESSION_COOKIE_NAME)

    const dashRes = await getDashboard(
      makeRequest({
        url: 'http://localhost/api/dashboard',
        role: 'PHARMACIST',
        facilityId: 'FAC-A',
      })
    )
    const data = (await dashRes.json()) as {
      snapshot: { forecasts: Array<{ facilityId: string }> }
    }
    expect(dashRes.status).toBe(200)
    expect(data.snapshot.forecasts.every((f) => f.facilityId === 'FAC-A')).toBe(true)
  })

  it('enforces role boundaries on proposal creation and approval/rejection', async () => {
    const badDecide = await patchProposal(
      makeRequest({
        url: 'http://localhost/api/proposals/PRP-001',
        method: 'PATCH',
        role: 'PHARMACIST',
        body: { decision: 'APPROVED', note: 'Self approval attempt' },
      }),
      { params: Promise.resolve({ id: 'PRP-001' }) }
    )
    expect(badDecide.status).toBe(403)

    const managerDecide = await patchProposal(
      makeRequest({
        url: 'http://localhost/api/proposals/PRP-001',
        method: 'PATCH',
        role: 'SUPPLY_MANAGER',
        body: { decision: 'APPROVED', note: 'Manager attempt' },
      }),
      { params: Promise.resolve({ id: 'PRP-001' }) }
    )
    expect(managerDecide.status).toBe(403)

    const approverCreate = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'APPROVER',
        body: { donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A', medicineId: 'MED-X' },
      })
    )
    expect(approverCreate.status).toBe(403)
  })

  it('returns 400 on invalid payloads without leaking internal stack traces', async () => {
    const res = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'PHARMACIST',
        body: { donorFacilityId: 'FAC-A', recipientFacilityId: 'FAC-A', medicineId: 'BAD' },
      })
    )
    const body = (await res.json()) as { error: string; message: string }
    expect(res.status).toBe(400)
    expect(body.error).toBe('VALIDATION_ERROR')
    expect(JSON.stringify(body)).not.toContain('at ')
  })

  it('approves proposal as Authorised Approver, updates stock batches, and logs audit entry', async () => {
    const dashBefore = await getDashboard(
      makeRequest({ url: 'http://localhost/api/dashboard', role: 'APPROVER' })
    )
    const { snapshot: before } = (await dashBefore.json()) as {
      snapshot: {
        proposals: Array<{
          id: string
          donorFacilityId: string
          recipientFacilityId: string
          medicineId: string
        }>
      }
    }
    const target = before.proposals.find(
      (p) =>
        p.donorFacilityId === 'FAC-B' &&
        p.recipientFacilityId === 'FAC-A' &&
        p.medicineId === 'MED-X'
    )!
    expect(target).toBeDefined()

    const approveRes = await patchProposal(
      makeRequest({
        url: `http://localhost/api/proposals/${target.id}`,
        method: 'PATCH',
        role: 'APPROVER',
        body: { decision: 'APPROVED', note: 'Approved for urgent Facility A cover' },
      }),
      { params: Promise.resolve({ id: target.id }) }
    )
    expect(approveRes.status).toBe(200)
    const approvedData = (await approveRes.json()) as { proposal: { status: string } }
    expect(approvedData.proposal.status).toBe('APPROVED')

    const dashAfter = await getDashboard(
      makeRequest({ url: 'http://localhost/api/dashboard', role: 'APPROVER' })
    )
    const { snapshot: after } = (await dashAfter.json()) as {
      snapshot: {
        batches: Array<{ id: string }>
        auditLogs: Array<{ eventType: string; targetId: string }>
      }
    }
    expect(after.batches.some((b) => b.id === `BAT-TRF-${target.id}`)).toBe(true)
    expect(
      after.auditLogs.some((a) => a.eventType === 'PROPOSAL_APPROVED' && a.targetId === target.id)
    ).toBe(true)
  })

  it('prevents re-proposing a rejected transfer until state changes', async () => {
    const dash = await getDashboard(
      makeRequest({ url: 'http://localhost/api/dashboard', role: 'APPROVER' })
    )
    const { snapshot } = (await dash.json()) as {
      snapshot: {
        proposals: Array<{
          id: string
          donorFacilityId: string
          recipientFacilityId: string
          medicineId: string
        }>
      }
    }
    const target = snapshot.proposals[0]!
    const rejectRes = await patchProposal(
      makeRequest({
        url: `http://localhost/api/proposals/${target.id}`,
        method: 'PATCH',
        role: 'APPROVER',
        body: { decision: 'REJECTED', note: 'Hold pending local audit' },
      }),
      { params: Promise.resolve({ id: target.id }) }
    )
    expect(rejectRes.status).toBe(200)

    const reProposeRes = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: {
          donorFacilityId: target.donorFacilityId,
          recipientFacilityId: target.recipientFacilityId,
          medicineId: target.medicineId,
        },
      })
    )
    expect(reProposeRes.status).toBe(409)
  })

  it('validates firebase login token failures and clears cookie on logout', async () => {
    const fbBad = await postFirebaseAuth(
      makeRequest({
        url: 'http://localhost/api/auth/firebase',
        method: 'POST',
        body: { idToken: 'bad' },
      })
    )
    expect(fbBad.status).toBe(400)

    const fbUnconfigured = await postFirebaseAuth(
      makeRequest({
        url: 'http://localhost/api/auth/firebase',
        method: 'POST',
        body: { idToken: 'x'.repeat(40) },
      })
    )
    expect(fbUnconfigured.status).toBe(401)

    getAdminAuthMock.mockResolvedValueOnce({
      verifyIdToken: vi.fn().mockRejectedValue(new Error('auth/argument-error')),
    })
    const fbRejected = await postFirebaseAuth(
      makeRequest({
        url: 'http://localhost/api/auth/firebase',
        method: 'POST',
        body: { idToken: 'invalid-firebase-id-token-payload' },
      })
    )
    expect(fbRejected.status).toBe(401)

    getAdminAuthMock.mockResolvedValueOnce({
      verifyIdToken: vi.fn().mockResolvedValue({
        uid: 'uid-google-1',
        email: 'pharmacist@hospital.org',
        email_verified: true,
        name: 'Verified Clinician',
      }),
    })
    const fbVerified = await postFirebaseAuth(
      makeRequest({
        url: 'http://localhost/api/auth/firebase',
        method: 'POST',
        body: { idToken: 'valid-firebase-id-token-payload' },
      })
    )
    expect(fbVerified.status).toBe(200)
    const verifiedJson = (await fbVerified.json()) as {
      actor: { role: string; authSource: string }
    }
    expect(verifiedJson.actor.role).toBe('PHARMACIST')
    expect(verifiedJson.actor.authSource).toBe('firebase')

    const logoutRes = await postLogout(
      makeRequest({ url: 'http://localhost/api/auth/logout', method: 'POST', body: {} })
    )
    expect(logoutRes.status).toBe(200)
    expect(logoutRes.headers.get('set-cookie')).toContain(SECURITY_LIMITS.SESSION_COOKIE_NAME)
  })
})
