// Cross-facility visibility: the medicine x facility grid reflects seeded stock, cover, risk and soonest expiry.
import { render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { NetworkInventoryPanel } from '@/components/mediflow/NetworkInventoryPanel'
import { buildNetworkGrid } from '@/components/mediflow/networkGrid'
import { buildDemoActor } from '@/lib/auth/session'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import type { DashboardSnapshot } from '@/lib/types'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

let snapshot: DashboardSnapshot

beforeAll(async () => {
  resetMemoryStore()
  snapshot = await getDashboardSnapshot(buildDemoActor('SUPPLY_MANAGER'))
})

function unitsFor(medicineId: string, facilityIds: string[]): number[] {
  const row = buildNetworkGrid(snapshot).rows.find((item) => item.medicine.id === medicineId)
  return facilityIds.map((id) => row?.cells.find((cell) => cell.facilityId === id)?.units ?? -1)
}

describe('network inventory grid', () => {
  it('reflects the seeded Facility A, B and C quantities for Medicines X, Y and Z', () => {
    const abc = ['FAC-A', 'FAC-B', 'FAC-C']
    expect(unitsFor('MED-X', abc)).toEqual([5, 100, 20])
    expect(unitsFor('MED-Y', abc)).toEqual([80, 10, 15])
    expect(unitsFor('MED-Z', abc)).toEqual([20, 15, 120])
  })

  it('shows every facility as a column for a Supply Manager on one screen', () => {
    render(<NetworkInventoryPanel snapshot={snapshot} title="Network" intro="All facilities" />)
    const table = screen.getByRole('table', { name: /Units on hand, days of cover/ })
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
    expect(headers).toEqual([
      'Medicine',
      ...snapshot.facilities.map((facility) => `Facility ${facility.code}`),
    ])
    expect(within(table).getAllByRole('row')).toHaveLength(snapshot.medicines.length + 1)
  })

  it('gives each cell units, days of cover, a risk icon with text, and the soonest-expiring batch', () => {
    render(<NetworkInventoryPanel snapshot={snapshot} title="Network" intro="All facilities" />)
    const row = screen.getByRole('row', { name: /^Medicine X/ })
    const facilityA = within(row).getAllByRole('cell')[0]!
    expect(facilityA).toHaveTextContent('5 units')
    expect(facilityA).toHaveTextContent('4.2 days of cover')
    expect(within(facilityA).getByText('CRITICAL')).toBeInTheDocument()
    expect(facilityA.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(facilityA).toHaveTextContent(/Soonest expiry: LOT-\S+, \d{4}-\d{2}-\d{2} \(\d+ days\)/)
  })

  it('picks the earliest unexpired batch with stock for the soonest-expiry figure', () => {
    const grid = buildNetworkGrid(snapshot)
    for (const row of grid.rows) {
      for (const cell of row.cells) {
        const candidates = snapshot.expiryAssessments.filter(
          (batch) =>
            batch.facilityId === cell.facilityId &&
            batch.medicineId === row.medicine.id &&
            batch.quantity > 0 &&
            batch.daysToExpiry > 0
        )
        const earliest = Math.min(...candidates.map((batch) => batch.daysToExpiry))
        expect(cell.soonestBatch?.daysToExpiry ?? Infinity).toBe(earliest)
      }
    }
  })
})
