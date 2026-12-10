import { describe, expect, it } from 'vitest'
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import { addDaysIso } from '@/lib/engine/dateUtils'
import {
  hasRejectedRepeat,
  canViewFacility,
  filterRejectedWithoutStateChange,
} from '@/lib/engine/decisionPolicy'
import { assessFacilityMedicineExpiry } from '@/lib/engine/expiryRisk'
import { computeEwmaDemand, computeWeekdayFactor, estimateDailyDemand } from '@/lib/engine/forecast'
import { runDeterministicEngine } from '@/lib/engine/networkEngine'
import { buildProcurementPlan } from '@/lib/engine/procurementPlanner'
import { createSimulatedNetworkSeed } from '@/lib/engine/simulatedData'
import {
  classifyStockoutRisk,
  computeStockForecast,
  sumActiveStock,
} from '@/lib/engine/stockoutRisk'
import { computeSurplus } from '@/lib/engine/surplus'
import type { DailyConsumption, TransferProposal } from '@/lib/types'
import { buildSeededDataset } from '@/lib/data/seedDataset'
import { CRITICAL_RECIPIENT, buildBatch, buildForecast, buildMedicine } from './fixtures'

function series(units: number[], weekdays: number[] = []): DailyConsumption[] {
  return units.map((value, index) => ({
    facilityId: 'FAC-A',
    medicineId: 'MED-X',
    date: addDaysIso('2026-09-01', index),
    units: value,
    weekday: weekdays[index] ?? index % 7,
  }))
}

describe('stockout risk tiers', () => {
  it.each([
    [5, true, 'CRITICAL'],
    [5.1, true, 'HIGH'],
    [10, true, 'HIGH'],
    [10.1, true, 'MEDIUM'],
    [20, true, 'MEDIUM'],
    [20.1, true, 'LOW'],
    [3, false, 'CRITICAL'],
    [3.1, false, 'HIGH'],
    [8.1, false, 'MEDIUM'],
    [16.1, false, 'LOW'],
  ] as const)('cover %d days (essential=%s) is %s', (cover, isEssential, expected) => {
    expect(classifyStockoutRisk(cover, isEssential)).toBe(expected)
  })

  it('treats a medicine with no consumption as LOW risk with no stockout date', () => {
    const forecast = computeStockForecast({
      facilityId: 'FAC-B',
      medicine: buildMedicine(),
      batches: [buildBatch()],
      history: [],
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(forecast).toMatchObject({
      daysOfCover: null,
      predictedStockoutDate: null,
      riskLevel: 'LOW',
    })
  })

  it('ignores expired batches when counting active stock and dates the stockout from cover', () => {
    const batches = [buildBatch({ quantity: 8 }, 30), buildBatch({ id: 'OLD', quantity: 50 }, -1)]
    expect(sumActiveStock(batches, SIMULATION_REFERENCE_DATE)).toBe(8)
    const forecast = computeStockForecast({
      facilityId: 'FAC-B',
      medicine: buildMedicine(),
      batches,
      history: series(Array(30).fill(2)),
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(forecast.daysOfCover).toBe(4)
    expect(forecast.predictedStockoutDate).toBe(addDaysIso(SIMULATION_REFERENCE_DATE, 4))
  })
})

describe('demand forecasting', () => {
  it('returns zero for empty history and the constant for a flat series', () => {
    expect(computeEwmaDemand([])).toBe(0)
    expect(computeEwmaDemand(series(Array(30).fill(3)))).toBe(3)
    expect(estimateDailyDemand([], SIMULATION_REFERENCE_DATE).effectiveDailyDemand).toBe(0)
  })

  it('weights recent consumption more than old consumption', () => {
    const recentSpike = computeEwmaDemand(series([...Array(29).fill(1), 20]))
    const oldSpike = computeEwmaDemand(series([20, ...Array(29).fill(1)]))
    expect(recentSpike).toBeGreaterThan(oldSpike)
  })

  it('clamps the weekday factor to its documented bounds', () => {
    const peak = series([100, 1, 1, 1, 1, 1, 1], [1, 2, 3, 4, 5, 6, 0])
    const trough = series([0, 5, 5, 5, 5, 5, 5], [1, 2, 3, 4, 5, 6, 0])
    expect(computeWeekdayFactor(peak, 1)).toBe(1.35)
    expect(computeWeekdayFactor(trough, 1)).toBe(0.75)
    expect(computeWeekdayFactor(peak, 6.5)).toBe(1)
    expect(computeWeekdayFactor(series(Array(7).fill(0)), 1)).toBe(1)
  })

  it('treats demand below the noise floor as zero', () => {
    expect(
      estimateDailyDemand(series(Array(30).fill(0.01)), SIMULATION_REFERENCE_DATE)
        .effectiveDailyDemand
    ).toBe(0)
  })
})

describe('FEFO expiry intelligence', () => {
  const assess = (batches: ReturnType<typeof buildBatch>[], demand: number) =>
    assessFacilityMedicineExpiry({
      batches,
      effectiveDailyDemand: demand,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })

  it('consumes earlier-expiring batches first and flags the remainder of later ones', () => {
    const [first, second] = assess(
      [buildBatch({ id: 'LATE', quantity: 50 }, 30), buildBatch({ id: 'EARLY', quantity: 10 }, 10)],
      1
    )
    expect(first).toMatchObject({ batchId: 'EARLY', atRiskUnits: 0, action: 'USE_FIRST' })
    expect(second).toMatchObject({ batchId: 'LATE', atRiskUnits: 30, action: 'TRANSFER_OUT' })
  })

  it('recommends discount or return when stock cannot sell and expiry is imminent', () => {
    expect(assess([buildBatch({ quantity: 100 }, 5)], 1)[0]).toMatchObject({
      atRiskUnits: 95,
      action: 'DISCOUNT_OR_RETURN',
    })
  })

  it('monitors comfortably consumable stock far from expiry', () => {
    expect(assess([buildBatch({ quantity: 10 }, 90)], 1)[0]?.action).toBe('MONITOR')
  })

  it('marks everything at risk when demand is zero and disposes expired batches', () => {
    expect(assess([buildBatch({ quantity: 40 }, 60)], 0)[0]?.atRiskUnits).toBe(40)
    expect(assess([buildBatch({ quantity: 7 }, -2)], 1)[0]).toMatchObject({
      action: 'EXPIRED_DISPOSE',
      atRiskUnits: 7,
    })
  })
})

describe('donor surplus', () => {
  const medicine = (isEssential: boolean) => buildMedicine({ isEssential })
  const forecast = buildForecast({ currentStock: 30, effectiveDailyDemand: 1 })

  it('holds a larger safety reserve for essential medicines than standard ones', () => {
    const essential = computeSurplus({ forecast, medicine: medicine(true), expiryAssessments: [] })
    const standard = computeSurplus({ forecast, medicine: medicine(false), expiryAssessments: [] })
    expect(essential.transferableUnits).toBe(6)
    expect(standard.transferableUnits).toBe(11)
  })

  it('offers all stock when there is no demand to protect', () => {
    const idle = buildForecast({ currentStock: 12, effectiveDailyDemand: 0 })
    expect(
      computeSurplus({ forecast: idle, medicine: medicine(true), expiryAssessments: [] })
        .transferableUnits
    ).toBe(12)
  })
})

describe('procurement planning', () => {
  const lowStock = { ...CRITICAL_RECIPIENT }
  const proposal = (overrides: Partial<TransferProposal>): TransferProposal => ({
    id: 'PRP-T1',
    donorFacilityId: 'FAC-B',
    recipientFacilityId: 'FAC-A',
    medicineId: 'MED-X',
    batchId: 'BAT-1',
    quantity: 20,
    score: 80,
    constraints: [],
    donorCoverAfterDays: 30,
    recipientCoverAfterDays: 20,
    expiryAfterArrivalDays: 40,
    transitHours: 6,
    distanceKm: 20,
    status: 'PROPOSED',
    stateHash: 'h',
    createdBy: 'test',
    createdAt: '2026-12-10T00:00:00.000Z',
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
    ...overrides,
  })
  const plan = (proposals: TransferProposal[], forecast = lowStock) =>
    buildProcurementPlan({
      forecasts: [forecast],
      medicines: [buildMedicine()],
      proposals,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })

  it('suggests a transfer first when it arrives sooner than the supplier lead time', () => {
    expect(plan([proposal({})])[0]).toMatchObject({
      preferTransferFirst: true,
      transferAlternativeId: 'PRP-T1',
    })
  })

  it('falls back to a supplier order when the transfer was rejected or is slower', () => {
    expect(plan([proposal({ status: 'REJECTED' })])[0]?.preferTransferFirst).toBe(false)
    expect(plan([proposal({ transitHours: 24 * 9 })])[0]?.preferTransferFirst).toBe(false)
  })

  it('plans no order for zero demand or comfortably stocked facilities', () => {
    expect(plan([], buildForecast({ facilityId: 'FAC-A', effectiveDailyDemand: 0 }))).toEqual([])
    expect(plan([], buildForecast({ facilityId: 'FAC-A', currentStock: 1000 }))).toEqual([])
  })

  it('orders today when stock is already at or below the reorder point', () => {
    expect(plan([])[0]?.recommendedOrderDate).toBe(SIMULATION_REFERENCE_DATE)
  })
})

describe('decision policy', () => {
  const actor = (
    role: 'PHARMACIST' | 'SUPPLY_MANAGER' | 'APPROVER',
    facilityId: string | null
  ) => ({
    uid: 'u',
    email: 'u@example.org',
    name: 'U',
    role,
    facilityId,
    authSource: 'demo' as const,
  })

  it('limits pharmacists to their own facility while managers and approvers see all', () => {
    expect(canViewFacility(actor('PHARMACIST', 'FAC-A'), 'FAC-A')).toBe(true)
    expect(canViewFacility(actor('PHARMACIST', 'FAC-A'), 'FAC-B')).toBe(false)
    expect(canViewFacility(actor('SUPPLY_MANAGER', null), 'FAC-B')).toBe(true)
    expect(canViewFacility(actor('APPROVER', null), 'FAC-B')).toBe(true)
  })

  it('blocks only rejected proposals for the same pair under the same state hash', () => {
    const pair = { donorFacilityId: 'FAC-B', recipientFacilityId: 'FAC-A', medicineId: 'MED-X' }
    const rejected = { ...pair, status: 'REJECTED', stateHash: 'same' } as TransferProposal
    expect(hasRejectedRepeat([rejected], pair, 'same')).toBe(true)
    expect(hasRejectedRepeat([rejected], pair, 'changed')).toBe(false)
    expect(hasRejectedRepeat([{ ...rejected, status: 'PROPOSED' }], pair, 'same')).toBe(false)
    expect(hasRejectedRepeat([rejected], { ...pair, medicineId: 'MED-Y' }, 'same')).toBe(false)
    expect(filterRejectedWithoutStateChange([], [rejected], [], [])).toEqual([])
  })
})

describe('simulated network and engine run', () => {
  it('generates identical history for the same seed and different history for another', () => {
    const first = createSimulatedNetworkSeed(7)
    expect(createSimulatedNetworkSeed(7).consumptionHistory).toEqual(first.consumptionHistory)
    expect(createSimulatedNetworkSeed(8).consumptionHistory).not.toEqual(first.consumptionHistory)
    expect(first.consumptionHistory.every((entry) => entry.units >= 0)).toBe(true)
  })

  it('finds the A/B/C scenario outcomes across the whole network', () => {
    const dataset = buildSeededDataset()
    const engine = runDeterministicEngine(dataset)
    expect(engine.forecasts).toHaveLength(dataset.facilities.length * dataset.medicines.length)
    const risk = (facility: string, medicine: string) =>
      engine.forecasts.find((f) => f.facilityId === facility && f.medicineId === medicine)
    expect(risk('FAC-A', 'MED-X')?.riskLevel).toBe('CRITICAL')
    expect(['HIGH', 'CRITICAL']).toContain(risk('FAC-B', 'MED-Y')?.riskLevel)
    expect(['HIGH', 'CRITICAL']).toContain(risk('FAC-C', 'MED-Y')?.riskLevel)
    const donorA = engine.surpluses.find(
      (s) => s.facilityId === 'FAC-A' && s.medicineId === 'MED-Y'
    )
    expect(donorA?.transferableUnits).toBeGreaterThan(0)
  })

  it('changes the state hash when stock changes and keeps it stable otherwise', () => {
    const dataset = buildSeededDataset()
    const baseline = runDeterministicEngine(dataset).stateHash
    expect(runDeterministicEngine(buildSeededDataset()).stateHash).toBe(baseline)
    dataset.batches[0]!.quantity -= 1
    expect(runDeterministicEngine(dataset).stateHash).not.toBe(baseline)
  })
})
