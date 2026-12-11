// Authorised approval workflow: who may propose or decide, the reason rule, and each state change in the audit log.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET as getDashboard } from '@/app/api/dashboard/route'
import { PATCH as patchProposal } from '@/app/api/proposals/[id]/route'
import { POST as postProposal } from '@/app/api/proposals/route'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { resetRateLimitsForTest } from '@/lib/security/rateLimit'
import type { ActorRole, DashboardSnapshot, TransferProposal } from '@/lib/types'
import { makeRequest } from './routeHelpers'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

async function snapshotAs(role: ActorRole): Promise<DashboardSnapshot> {
  const response = await getDashboard(
    makeRequest({ url: 'http://localhost/api/dashboard', role, facilityId: 'FAC-A' })
  )
  return ((await response.json()) as { snapshot: DashboardSnapshot }).snapshot
}

function decide(id: string, role: ActorRole, body: unknown) {
  return patchProposal(
    makeRequest({ url: `http://localhost/api/proposals/${id}`, method: 'PATCH', role, body }),
    { params: Promise.resolve({ id }) }
  )
}

async function firstProposedId(): Promise<string> {
  const snapshot = await snapshotAs('APPROVER')
  const proposed = snapshot.proposals.find((proposal) => proposal.status === 'PROPOSED')
  if (!proposed) throw new Error('seed has no proposed transfer')
  return proposed.id
}

describe('authorised approval workflow', () => {
  beforeEach(() => {
    resetMemoryStore()
    resetRateLimitsForTest()
  })

  it('lets a pharmacist request a transfer, which starts as PROPOSED and is audited', async () => {
    const response = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'PHARMACIST',
        facilityId: 'FAC-A',
        body: { donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A', medicineId: 'MED-X' },
      })
    )
    const { proposal } = (await response.json()) as { proposal: TransferProposal }
    expect(response.status).toBe(201)
    expect(proposal.status).toBe('PROPOSED')
    const audit = (await snapshotAs('APPROVER')).auditLogs.find(
      (log) => log.targetId === proposal.id
    )
    expect(audit?.eventType).toBe('PROPOSAL_CREATED')
    expect(audit?.summary).toMatch(/^PROPOSED: FAC-B -> FAC-A/)
  })

  it('refuses a pharmacist who tries to approve with 403, even when the body claims the approver role', async () => {
    const id = await firstProposedId()
    const response = await decide(id, 'PHARMACIST', {
      decision: 'APPROVED',
      note: 'Self approval',
      actorRole: 'APPROVER',
      role: 'APPROVER',
    })
    expect(response.status).toBe(403)
    const unchanged = (await snapshotAs('APPROVER')).proposals.find((item) => item.id === id)
    expect(unchanged?.status).toBe('PROPOSED')
  })

  it('moves PROPOSED to APPROVED for an Authorised Approver, audits it, and blocks a second decision', async () => {
    const id = await firstProposedId()
    const approved = await decide(id, 'APPROVER', { decision: 'APPROVED' })
    const { proposal } = (await approved.json()) as { proposal: TransferProposal }
    expect(approved.status).toBe(200)
    expect(proposal).toMatchObject({ status: 'APPROVED', decisionNote: null })
    const audit = (await snapshotAs('APPROVER')).auditLogs.find(
      (log) => log.targetId === id && log.eventType === 'PROPOSAL_APPROVED'
    )
    expect(audit?.summary).toMatch(/^APPROVED: /)
    expect(
      (await decide(id, 'APPROVER', { decision: 'REJECTED', note: 'Too late now' })).status
    ).toBe(409)
  })

  it('requires a reason to reject, then records REJECTED with the reason in the audit log', async () => {
    const id = await firstProposedId()
    expect((await decide(id, 'APPROVER', { decision: 'REJECTED' })).status).toBe(400)
    expect((await decide(id, 'APPROVER', { decision: 'REJECTED', note: '  no ' })).status).toBe(400)

    const rejected = await decide(id, 'APPROVER', {
      decision: 'REJECTED',
      note: 'Donor cold chain unverified',
    })
    const { proposal } = (await rejected.json()) as { proposal: TransferProposal }
    expect(rejected.status).toBe(200)
    expect(proposal).toMatchObject({
      status: 'REJECTED',
      decisionNote: 'Donor cold chain unverified',
    })
    const audit = (await snapshotAs('APPROVER')).auditLogs.find(
      (log) => log.targetId === id && log.eventType === 'PROPOSAL_REJECTED'
    )
    expect(audit?.summary).toMatch(/^REJECTED: .*Reason: Donor cold chain unverified$/)
  })

  it('refuses decisions from a Supply Manager, who can only request', async () => {
    const id = await firstProposedId()
    expect((await decide(id, 'SUPPLY_MANAGER', { decision: 'APPROVED' })).status).toBe(403)
  })

  it('explains why an unsupported transfer request fails with 409', async () => {
    const snap = await snapshotAs('SUPPLY_MANAGER')
    const blocked = snap.blockedTransfers[0]!
    const blockedRes = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: {
          donorFacilityId: blocked.donorFacilityId,
          recipientFacilityId: blocked.recipientFacilityId,
          medicineId: blocked.medicineId,
        },
      })
    )
    expect(blockedRes.status).toBe(409)
    expect(((await blockedRes.json()) as { message: string }).message).toContain(
      'Transfer blocked:'
    )

    const low = snap.forecasts.find((f) => f.riskLevel === 'LOW')!
    const otherDonor = snap.facilities.find((f) => f.id !== low.facilityId)!
    const lowRes = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: {
          donorFacilityId: otherDonor.id,
          recipientFacilityId: low.facilityId,
          medicineId: low.medicineId,
        },
      })
    )
    expect(lowRes.status).toBe(409)
    expect(((await lowRes.json()) as { message: string }).message).toContain(
      'only CRITICAL or HIGH shortages qualify'
    )

    const shortage = snap.forecasts.find((f) => f.riskLevel === 'CRITICAL')!
    const zeroSurplusRes = await postProposal(
      makeRequest({
        url: 'http://localhost/api/proposals',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: {
          donorFacilityId: shortage.facilityId,
          recipientFacilityId: 'FAC-D',
          medicineId: shortage.medicineId,
        },
      })
    )
    expect(zeroSurplusRes.status).toBe(409)
    expect(((await zeroSurplusRes.json()) as { message: string }).message).toMatch(
      /no transferable surplus|only CRITICAL or HIGH|No constraint-valid/
    )
  })
})
