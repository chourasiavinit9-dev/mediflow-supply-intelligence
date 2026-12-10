import { describe, expect, it } from 'vitest'
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import { matchTransfers } from '@/lib/engine/transferMatcher'
import { buildTransferChecks } from '@/lib/engine/transferChecks'
import type { ConstraintCode } from '@/lib/types'
import {
  CRITICAL_RECIPIENT,
  buildBatch,
  buildForecast,
  buildMedicine,
  buildRoute,
  buildSurplus,
} from './fixtures'

type MatchParams = Parameters<typeof matchTransfers>[0]

function match(overrides: Partial<MatchParams> = {}) {
  return matchTransfers({
    medicines: [buildMedicine()],
    forecasts: [buildForecast(), CRITICAL_RECIPIENT],
    surpluses: [buildSurplus()],
    batches: [buildBatch()],
    expiryAssessments: [],
    routes: [buildRoute()],
    referenceDate: SIMULATION_REFERENCE_DATE,
    ...overrides,
  })
}

function failedCodes(result: ReturnType<typeof match>): ConstraintCode[] {
  return (result.blocked[0]?.constraints ?? []).filter((c) => !c.passed).map((c) => c.code)
}

describe('matchTransfers valid proposals', () => {
  it('proposes a transfer with all six constraint checks passing and donor cover preserved', () => {
    const [proposal] = match().proposals
    expect(proposal).toMatchObject({ donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A' })
    expect(proposal?.constraints.map((c) => c.code)).toEqual([
      'STOCK_AVAILABLE',
      'EXPIRY_AFTER_ARRIVAL',
      'DONOR_SAFETY_COVER',
      'ROUTE_AVAILABLE',
      'TRANSIT_WINDOW',
      'TRANSPORT_CAPACITY',
    ])
    expect(proposal?.constraints.every((c) => c.passed)).toBe(true)
    expect(proposal?.donorCoverAfterDays).toBeGreaterThanOrEqual(10)
    expect(proposal?.quantity).toBe(23)
  })

  it('treats a recipient at its reorder point as short even when risk is only MEDIUM', () => {
    const medium = {
      ...CRITICAL_RECIPIENT,
      currentStock: 20,
      daysOfCover: 16.7,
      riskLevel: 'MEDIUM' as const,
    }
    expect(match({ forecasts: [buildForecast(), medium] }).proposals).toHaveLength(1)
    const comfortable = { ...medium, currentStock: 200, daysOfCover: 166 }
    expect(match({ forecasts: [buildForecast(), comfortable] }).proposals).toEqual([])
  })

  it('draws from the earliest-expiring usable batch first (FEFO)', () => {
    const batches = [buildBatch({ id: 'BAT-LATE' }, 90), buildBatch({ id: 'BAT-EARLY' }, 30)]
    expect(match({ batches }).proposals[0]?.batchId).toBe('BAT-EARLY')
  })

  it('ranks the nearer donor above a farther one', () => {
    const result = match({
      forecasts: [buildForecast(), buildForecast({ facilityId: 'FAC-C' }), CRITICAL_RECIPIENT],
      surpluses: [buildSurplus(), buildSurplus({ facilityId: 'FAC-C' })],
      batches: [buildBatch(), buildBatch({ id: 'BAT-C', facilityId: 'FAC-C' })],
      routes: [
        buildRoute(),
        buildRoute({ fromFacilityId: 'FAC-C', distanceKm: 55, transitHours: 9 }),
      ],
    })
    expect(result.proposals.map((p) => p.donorFacilityId)).toEqual(['FAC-B', 'FAC-C'])
    expect(result.proposals[0]!.score).toBeGreaterThan(result.proposals[1]!.score)
  })

  it('scores a proposal that rescues near-expiry stock higher than one that does not', () => {
    const atRisk = [
      {
        batchId: 'BAT-1',
        lotNumber: 'LOT-1',
        facilityId: 'FAC-B',
        medicineId: 'MED-X',
        quantity: 100,
        expiryDate: '2027-01-01',
        daysToExpiry: 22,
        projectedConsumedBeforeExpiry: 20,
        atRiskUnits: 23,
        action: 'TRANSFER_OUT' as const,
      },
    ]
    const rescued = match({ expiryAssessments: atRisk }).proposals[0]!
    expect(rescued.score).toBeGreaterThan(match().proposals[0]!.score)
  })
})

describe('matchTransfers rejects a candidate for each constraint', () => {
  it('blocks when the batch would expire before or right after arrival (expiry constraint)', () => {
    const result = match({
      batches: [buildBatch({}, 2)],
      routes: [buildRoute({ transitHours: 48 })],
    })
    expect(result.proposals).toEqual([])
    expect(failedCodes(result)).toContain('EXPIRY_AFTER_ARRIVAL')
  })

  it('blocks when the donor would fall below its safety stock (stock constraint)', () => {
    const donor = buildForecast({ currentStock: 30, daysOfCover: 30 })
    const result = match({
      forecasts: [donor, CRITICAL_RECIPIENT],
      surpluses: [buildSurplus({ transferableUnits: 0 })],
      batches: [buildBatch({ quantity: 30 })],
    })
    expect(result.proposals).toEqual([])
    expect(failedCodes(result)).toEqual(['DONOR_SAFETY_COVER'])
  })

  it('blocks when there is no route, the route is closed, or cold chain is missing (route constraint)', () => {
    expect(failedCodes(match({ routes: [] }))).toContain('ROUTE_AVAILABLE')
    expect(failedCodes(match({ routes: [buildRoute({ isAvailable: false })] }))).toContain(
      'ROUTE_AVAILABLE'
    )
    const cold = buildMedicine({ requiresColdChain: true })
    const noColdChain = match({
      medicines: [cold],
      routes: [buildRoute({ supportsColdChain: false })],
    })
    expect(failedCodes(noColdChain)).toContain('ROUTE_AVAILABLE')
  })

  it('blocks when distance or transit time exceeds the limits (transport time constraint)', () => {
    expect(failedCodes(match({ routes: [buildRoute({ distanceKm: 120 })] }))).toEqual([
      'TRANSIT_WINDOW',
    ])
    expect(failedCodes(match({ routes: [buildRoute({ transitHours: 20 })] }))).toContain(
      'TRANSIT_WINDOW'
    )
  })

  it('blocks when the shipment exceeds route capacity (capacity constraint)', () => {
    const result = match({ routes: [buildRoute({ maxBatchUnits: 10 })] })
    expect(result.proposals).toEqual([])
    expect(failedCodes(result)).toEqual(['TRANSPORT_CAPACITY'])
    expect(result.blocked[0]?.blockedReason).toContain('Shipment capacity')
  })

  it('checks donor batch stock directly when the requested quantity exceeds the batch', () => {
    const checks = buildTransferChecks({
      quantity: 50,
      batchQuantity: 10,
      shelfDaysAfterArrival: 30,
      donorCoverAfterDays: 30,
      safetyDays: 10,
      requiresColdChain: false,
      route: buildRoute(),
    })
    expect(checks.filter((c) => !c.passed).map((c) => c.code)).toEqual(['STOCK_AVAILABLE'])
  })

  it('produces no candidates when the donor has no usable batch at all', () => {
    expect(match({ batches: [buildBatch({}, -3)] })).toEqual({ proposals: [], blocked: [] })
  })
})
