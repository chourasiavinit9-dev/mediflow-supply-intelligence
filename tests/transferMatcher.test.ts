import { describe, expect, it } from 'vitest'
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import { matchTransfers } from '@/lib/engine/transferMatcher'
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

describe('matchTransfers constraint checks', () => {
  it('proposes a donor transfer with every constraint passing and donor cover preserved', () => {
    const [proposal] = match()
    expect(proposal).toMatchObject({ donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A' })
    expect(proposal?.constraints.map((c) => c.code)).toEqual([
      'STOCK_AVAILABLE',
      'EXPIRY_AFTER_ARRIVAL',
      'DONOR_SAFETY_COVER',
      'TRANSPORT_CAPACITY',
    ])
    expect(proposal?.constraints.every((c) => c.passed)).toBe(true)
    expect(proposal?.donorCoverAfterDays).toBeGreaterThanOrEqual(10)
    expect(proposal?.quantity).toBe(23)
  })

  it('sends nothing when the route is unavailable or missing', () => {
    expect(match({ routes: [buildRoute({ isAvailable: false })] })).toEqual([])
    expect(match({ routes: [] })).toEqual([])
  })

  it('blocks cold-chain medicines on routes without cold-chain support', () => {
    const coldMedicine = buildMedicine({ requiresColdChain: true })
    const routes = [buildRoute({ supportsColdChain: false })]
    expect(match({ medicines: [coldMedicine], routes })).toEqual([])
  })

  it('never sends a batch that expires before it can arrive', () => {
    const batches = [buildBatch({}, 1)]
    expect(match({ batches, routes: [buildRoute({ transitHours: 48 })] })).toEqual([])
  })

  it('rejects batches whose post-arrival shelf life is under the minimum', () => {
    const batches = [buildBatch({}, 5)]
    expect(match({ batches, routes: [buildRoute({ transitHours: 24 })] })).toEqual([])
  })

  it('caps the quantity at route capacity', () => {
    const [proposal] = match({ routes: [buildRoute({ maxBatchUnits: 10 })] })
    expect(proposal?.quantity).toBe(10)
  })

  it('does not propose when the donor has no transferable surplus', () => {
    expect(match({ surpluses: [buildSurplus({ transferableUnits: 0 })] })).toEqual([])
  })

  it('only serves CRITICAL or HIGH recipients', () => {
    const medium = { ...CRITICAL_RECIPIENT, riskLevel: 'MEDIUM' as const }
    expect(match({ forecasts: [buildForecast(), medium] })).toEqual([])
  })

  it('draws from the earliest-expiring usable batch first (FEFO)', () => {
    const batches = [buildBatch({ id: 'BAT-LATE' }, 90), buildBatch({ id: 'BAT-EARLY' }, 30)]
    expect(match({ batches })[0]?.batchId).toBe('BAT-EARLY')
  })

  it('ranks the nearer donor above a farther one', () => {
    const farDonor = buildForecast({ facilityId: 'FAC-C' })
    const result = match({
      forecasts: [buildForecast(), farDonor, CRITICAL_RECIPIENT],
      surpluses: [buildSurplus(), buildSurplus({ facilityId: 'FAC-C' })],
      batches: [buildBatch(), buildBatch({ id: 'BAT-C', facilityId: 'FAC-C' })],
      routes: [
        buildRoute(),
        buildRoute({ fromFacilityId: 'FAC-C', distanceKm: 55, transitHours: 12 }),
      ],
    })
    expect(result.map((p) => p.donorFacilityId)).toEqual(['FAC-B', 'FAC-C'])
    expect(result[0]!.score).toBeGreaterThan(result[1]!.score)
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
    const withRescue = match({ expiryAssessments: atRisk })[0]!
    const withoutRescue = match()[0]!
    expect(withRescue.score).toBeGreaterThan(withoutRescue.score)
  })
})
