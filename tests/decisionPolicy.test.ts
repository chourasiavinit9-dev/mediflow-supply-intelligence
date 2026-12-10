import { describe, expect, it } from 'vitest'
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import {
  canDecideProposal,
  canRequestTransfer,
  canViewFacility,
  computePairStateHash,
  filterRejectedWithoutStateChange,
  isValidProposalTransition,
} from '@/lib/engine/decisionPolicy'
import { createSimulatedNetworkSeed } from '@/lib/engine/simulatedData'
import { sanitizePromptInput } from '@/lib/security/sanitize'
import type { TransferProposal, VerifiedActor } from '@/lib/types'

const PHARMACIST: VerifiedActor = {
  uid: 'u1',
  email: 'p@mediflow.demo',
  name: 'Pharmacist',
  role: 'PHARMACIST',
  facilityId: 'FAC-A',
  authSource: 'demo',
}

const APPROVER: VerifiedActor = {
  uid: 'u2',
  email: 'a@mediflow.demo',
  name: 'Approver',
  role: 'APPROVER',
  facilityId: null,
  authSource: 'demo',
}

describe('Decision policy and security sanitization', () => {
  it('enforces role-based view, request, and approval boundaries', () => {
    expect(canViewFacility(PHARMACIST, 'FAC-A')).toBe(true)
    expect(canViewFacility(PHARMACIST, 'FAC-B')).toBe(false)
    expect(canViewFacility(APPROVER, 'FAC-B')).toBe(true)
    expect(canRequestTransfer(PHARMACIST)).toBe(true)
    expect(canRequestTransfer(APPROVER)).toBe(false)
    expect(canDecideProposal(PHARMACIST)).toBe(false)
    expect(canDecideProposal(APPROVER)).toBe(true)
    expect(isValidProposalTransition('PENDING', 'APPROVED')).toBe(true)
    expect(isValidProposalTransition('REJECTED', 'APPROVED')).toBe(false)
  })

  it('prevents re-proposing a rejected transfer until inventory state changes', () => {
    const seed = createSimulatedNetworkSeed()
    const hashBefore = computePairStateHash({
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
      batches: seed.batches,
      history: seed.consumptionHistory,
    })
    const rejected: TransferProposal = {
      id: 'PRP-REJ',
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
      batchId: 'BAT-B-X1',
      quantity: 20,
      score: 90,
      status: 'REJECTED',
      stateHash: hashBefore,
      constraints: [],
      donorCoverAfterDays: 60,
      recipientCoverAfterDays: 20,
      expiryAfterArrivalDays: 24,
      transitHours: 1.5,
      distanceKm: 18,
      createdBy: 'Manager',
      createdAt: `${SIMULATION_REFERENCE_DATE}T08:00:00.000Z`,
      decidedBy: 'Approver',
      decidedAt: `${SIMULATION_REFERENCE_DATE}T09:00:00.000Z`,
      decisionNote: 'Hold stock',
    }
    const candidate = { ...rejected, constraints: [] }
    expect(
      filterRejectedWithoutStateChange(
        [candidate],
        [rejected],
        seed.batches,
        seed.consumptionHistory
      )
    ).toHaveLength(0)

    const updatedBatches = seed.batches.map((b) =>
      b.id === 'BAT-A-X1' ? { ...b, quantity: 2 } : b
    )
    expect(
      filterRejectedWithoutStateChange(
        [candidate],
        [rejected],
        updatedBatches,
        seed.consumptionHistory
      )
    ).toHaveLength(1)
  })

  it('sanitizes prompt injection markup and truncates oversized inputs', () => {
    const dirty = '<script>alert(1)</script> javascript:evil() onclick=x `hello` ' + 'a'.repeat(500)
    const clean = sanitizePromptInput(dirty)
    expect(clean).not.toContain('<script>')
    expect(clean).not.toContain('javascript:')
    expect(clean.length).toBeLessThanOrEqual(400)
  })
})
