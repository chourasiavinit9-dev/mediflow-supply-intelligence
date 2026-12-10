// Expiry actions: units likely unused, recommended action, avoidable wastage, and how much a transfer prevents.
import { render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { ExpiryInventoryPanel } from '@/components/mediflow/ExpiryInventoryPanel'
import ProposalsPanel from '@/components/mediflow/ProposalsPanel'
import { buildWastageSummary, describeWastagePrevented } from '@/components/mediflow/wastageSummary'
import { buildDemoActor } from '@/lib/auth/session'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import type { DashboardSnapshot, TransferProposal } from '@/lib/types'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

let snapshot: DashboardSnapshot
let bToA: TransferProposal

beforeAll(async () => {
  resetMemoryStore()
  snapshot = await getDashboardSnapshot(buildDemoActor('SUPPLY_MANAGER'))
  const found = snapshot.proposals.find(
    (proposal) =>
      proposal.medicineId === 'MED-X' &&
      proposal.donorFacilityId === 'FAC-B' &&
      proposal.recipientFacilityId === 'FAC-A'
  )
  if (!found) throw new Error('seed has no B to A proposal')
  bToA = found
})

function summaryFor(proposals: TransferProposal[]) {
  return buildWastageSummary({
    assessments: snapshot.expiryAssessments,
    medicines: snapshot.medicines,
    proposals,
  })
}

describe('avoidable wastage', () => {
  it("shows that the B to A transfer prevents 22 of Facility B's 30 at-risk Medicine X units", () => {
    const batch = snapshot.expiryAssessments.find((item) => item.batchId === bToA.batchId)
    expect(batch).toMatchObject({ facilityId: 'FAC-B', medicineId: 'MED-X', atRiskUnits: 30 })
    expect(summaryFor(snapshot.proposals).preventedByProposal.get(bToA.id)).toBe(22)
  })

  it('totals only unexpired at-risk units and subtracts what proposed transfers prevent', () => {
    const summary = summaryFor(snapshot.proposals)
    const expected = snapshot.expiryAssessments
      .filter((item) => item.daysToExpiry > 0)
      .reduce((sum, item) => sum + item.atRiskUnits, 0)
    expect(summary.avoidableUnits).toBe(expected)
    expect(summary.remainingUnits).toBe(summary.avoidableUnits - summary.preventedUnits)
    expect(summary.avoidableCostUsd).toBeGreaterThan(0)
  })

  it('never counts the same at-risk units twice and ignores decided proposals', () => {
    const twin = { ...bToA, id: 'PRP-TWIN', quantity: 22 }
    const twice = summaryFor([bToA, twin])
    expect(twice.preventedByBatch.get(bToA.batchId)).toBe(30)
    expect(twice.preventedByProposal.get('PRP-TWIN')).toBe(8)
    const decided = summaryFor([{ ...bToA, status: 'APPROVED' }])
    expect(decided.preventedUnits).toBe(0)
  })
})

describe('expiry panel and proposal card', () => {
  it('lists units likely unused, the recommended action and the units a transfer prevents', () => {
    render(
      <ExpiryInventoryPanel
        title="Expiry"
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        assessments={snapshot.expiryAssessments}
        proposals={snapshot.proposals}
      />
    )
    const summary = summaryFor(snapshot.proposals)
    expect(
      screen.getByText(new RegExp(`^Avoidable wastage: ${summary.avoidableUnits} units`))
    ).toHaveTextContent(`would prevent ${summary.preventedUnits} units`)
    const row = screen.getByRole('row', { name: /^LOT-BX1/ })
    expect(row).toHaveTextContent('Transfer out')
    expect(within(row).getAllByRole('cell').at(-1)).toHaveTextContent('22 units')
  })

  it('states the wastage the B to A proposal prevents on its card', () => {
    render(
      <ProposalsPanel
        title="Proposals"
        blocked={[]}
        actorRole="SUPPLY_MANAGER"
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        proposals={[bToA]}
        assessments={snapshot.expiryAssessments}
        isMutating={false}
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(
      screen.getByText(/^Wastage prevented: 22 of the 30 units likely to expire unused/)
    ).toBeInTheDocument()
  })
})

describe('wastage sentence on proposal cards', () => {
  it('says the transfer covers a shortage when the batch has no near-expiry stock', () => {
    expect(
      describeWastagePrevented({ status: 'PROPOSED', preventedUnits: 0, batchAtRiskUnits: 0 })
    ).toBe('No near-expiry stock in this batch: this transfer covers a shortage.')
  })

  it('names the other proposal as the cover when its units are already counted', () => {
    expect(
      describeWastagePrevented({ status: 'PROPOSED', preventedUnits: 0, batchAtRiskUnits: 13 })
    ).toBe(
      'The 13 units likely to expire unused in this batch are already covered by another proposed transfer.'
    )
  })

  it('does not claim savings for a decided proposal', () => {
    expect(
      describeWastagePrevented({ status: 'APPROVED', preventedUnits: 0, batchAtRiskUnits: 30 })
    ).toBe('Wastage figures count proposed transfers only; this one is APPROVED.')
  })

  it('never renders "0 of the 0" on any seeded proposal card', () => {
    render(
      <ProposalsPanel
        title="Proposals"
        blocked={[]}
        actorRole="SUPPLY_MANAGER"
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        proposals={snapshot.proposals}
        assessments={snapshot.expiryAssessments}
        isMutating={false}
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.queryByText(/\b0 of the \d+ units/)).toBeNull()
  })
})
