import { describe, expect, it } from 'vitest'
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import { addDaysIso } from '@/lib/engine/dateUtils'
import { assessFacilityMedicineExpiry } from '@/lib/engine/expiryRisk'
import { computeEwmaDemand, computeWeekdayFactor } from '@/lib/engine/forecast'
import { buildProcurementPlan } from '@/lib/engine/procurementPlanner'
import { createSimulatedNetworkSeed } from '@/lib/engine/simulatedData'
import {
  classifyStockoutRisk,
  computeStockForecast,
  sumActiveStock,
} from '@/lib/engine/stockoutRisk'
import { computeSurplus } from '@/lib/engine/surplus'
import { matchTransfers } from '@/lib/engine/transferMatcher'

describe('MediFlow deterministic supply engine', () => {
  it('generates reproducible 90-day history across 6 facilities and matches A/B/C stock table', () => {
    const seed = createSimulatedNetworkSeed()
    expect(seed.facilities.length).toBe(6)
    const sum = (fac: string, med: string) =>
      sumActiveStock(
        seed.batches.filter((b) => b.facilityId === fac && b.medicineId === med),
        SIMULATION_REFERENCE_DATE
      )
    expect(sum('FAC-A', 'MED-X')).toBe(5)
    expect(sum('FAC-B', 'MED-X')).toBe(100)
    expect(sum('FAC-C', 'MED-X')).toBe(20)
    expect(sum('FAC-A', 'MED-Y')).toBe(80)
    expect(sum('FAC-B', 'MED-Y')).toBe(10)
    expect(sum('FAC-C', 'MED-Y')).toBe(15)
    expect(sum('FAC-A', 'MED-Z')).toBe(20)
    expect(sum('FAC-B', 'MED-Z')).toBe(15)
    expect(sum('FAC-C', 'MED-Z')).toBe(120)
    const seriesCount = seed.consumptionHistory.filter(
      (h) => h.facilityId === 'FAC-A' && h.medicineId === 'MED-X'
    ).length
    expect(seriesCount).toBe(90)
  })

  it('predicts Facility A runs out of Medicine X in ~4 days and proposes B -> A transfer', () => {
    const seed = createSimulatedNetworkSeed()
    const medX = seed.medicines.find((m) => m.id === 'MED-X')!
    const forecasts = seed.facilities.flatMap((fac) =>
      seed.medicines.map((med) =>
        computeStockForecast({
          facilityId: fac.id,
          medicine: med,
          batches: seed.batches.filter((b) => b.facilityId === fac.id && b.medicineId === med.id),
          history: seed.consumptionHistory.filter(
            (h) => h.facilityId === fac.id && h.medicineId === med.id
          ),
          referenceDate: SIMULATION_REFERENCE_DATE,
        })
      )
    )
    const facAX = forecasts.find((f) => f.facilityId === 'FAC-A' && f.medicineId === 'MED-X')!
    expect(facAX.riskLevel).toBe('CRITICAL')
    expect(facAX.daysOfCover).toBeGreaterThanOrEqual(3)
    expect(facAX.daysOfCover).toBeLessThanOrEqual(5)

    const expiry = forecasts.flatMap((fc) =>
      assessFacilityMedicineExpiry({
        batches: seed.batches.filter(
          (b) => b.facilityId === fc.facilityId && b.medicineId === fc.medicineId
        ),
        effectiveDailyDemand: fc.effectiveDailyDemand,
        referenceDate: SIMULATION_REFERENCE_DATE,
      })
    )
    const batchBX1 = expiry.find((e) => e.batchId === 'BAT-B-X1')!
    expect(batchBX1.atRiskUnits).toBeGreaterThan(0)
    expect(batchBX1.action).toBe('TRANSFER_OUT')

    const medMap = new Map(seed.medicines.map((m) => [m.id, m]))
    const surpluses = forecasts.map((fc) =>
      computeSurplus({
        forecast: fc,
        medicine: medMap.get(fc.medicineId) ?? medX,
        expiryAssessments: expiry.filter(
          (e) => e.facilityId === fc.facilityId && e.medicineId === fc.medicineId
        ),
      })
    )
    const { proposals: candidates } = matchTransfers({
      medicines: seed.medicines,
      forecasts,
      surpluses,
      batches: seed.batches,
      expiryAssessments: expiry,
      routes: seed.routes,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    const bToA = candidates.find(
      (c) =>
        c.donorFacilityId === 'FAC-B' &&
        c.recipientFacilityId === 'FAC-A' &&
        c.medicineId === 'MED-X'
    )
    const aToB = candidates.find(
      (c) =>
        c.donorFacilityId === 'FAC-A' &&
        c.recipientFacilityId === 'FAC-B' &&
        c.medicineId === 'MED-Y'
    )
    const cToB = candidates.find(
      (c) =>
        c.donorFacilityId === 'FAC-C' &&
        c.recipientFacilityId === 'FAC-B' &&
        c.medicineId === 'MED-Z'
    )
    expect(bToA).toBeDefined()
    expect(bToA?.constraints.every((chk) => chk.passed)).toBe(true)
    expect(aToB).toBeDefined()
    expect(cToB).toBeDefined()
  })

  it('handles zero consumption and expired batches safely', () => {
    const seed = createSimulatedNetworkSeed()
    const medY = seed.medicines.find((m) => m.id === 'MED-Y')!
    const zeroForecast = computeStockForecast({
      facilityId: 'FAC-F',
      medicine: medY,
      batches: [
        {
          id: 'B-EXP',
          facilityId: 'FAC-F',
          medicineId: 'MED-Y',
          quantity: 20,
          expiryDate: addDaysIso(SIMULATION_REFERENCE_DATE, -3),
          lotNumber: 'EXP-1',
        },
      ],
      history: [],
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(zeroForecast.currentStock).toBe(0)
    expect(zeroForecast.daysOfCover).toBeNull()
    expect(zeroForecast.riskLevel).toBe('LOW')

    const expAssess = assessFacilityMedicineExpiry({
      batches: [
        {
          id: 'B-EXP',
          facilityId: 'FAC-F',
          medicineId: 'MED-Y',
          quantity: 20,
          expiryDate: addDaysIso(SIMULATION_REFERENCE_DATE, -3),
          lotNumber: 'EXP-1',
        },
      ],
      effectiveDailyDemand: 1.5,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(expAssess[0]?.action).toBe('EXPIRED_DISPOSE')
    expect(expAssess[0]?.atRiskUnits).toBe(20)
  })

  it('blocks donor transfer when donor would fall below safety stock and falls back to procurement', () => {
    const seed = createSimulatedNetworkSeed()
    const medX = seed.medicines.find((m) => m.id === 'MED-X')!
    const lowDonorForecast = {
      facilityId: 'FAC-B',
      medicineId: 'MED-X',
      currentStock: 12,
      averageDailyDemand: 1.2,
      ewmaDailyDemand: 1.2,
      effectiveDailyDemand: 1.2,
      weekdayFactor: 1,
      daysOfCover: 10,
      predictedStockoutDate: addDaysIso(SIMULATION_REFERENCE_DATE, 10),
      riskLevel: 'HIGH' as const,
      recentDailyUnits: [],
    }
    const surplus = computeSurplus({
      forecast: lowDonorForecast,
      medicine: medX,
      expiryAssessments: [],
    })
    expect(surplus.transferableUnits).toBe(0)

    const criticalRecipient = {
      ...lowDonorForecast,
      facilityId: 'FAC-A',
      currentStock: 4,
      daysOfCover: 3.3,
      riskLevel: 'CRITICAL' as const,
    }
    const { proposals: candidates } = matchTransfers({
      medicines: [medX],
      forecasts: [lowDonorForecast, criticalRecipient],
      surpluses: [surplus],
      batches: [
        {
          id: 'B-LOW',
          facilityId: 'FAC-B',
          medicineId: 'MED-X',
          quantity: 12,
          expiryDate: addDaysIso(SIMULATION_REFERENCE_DATE, 40),
          lotNumber: 'L1',
        },
      ],
      expiryAssessments: [],
      routes: seed.routes,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(candidates).toHaveLength(0)

    const plan = buildProcurementPlan({
      forecasts: [criticalRecipient],
      medicines: [medX],
      proposals: [],
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
    expect(plan[0]?.preferTransferFirst).toBe(false)
    expect(plan[0]?.recommendedOrderQty).toBeGreaterThan(0)
  })

  it('computes EWMA, weekday factors, and essentiality-aware risk tiers directly', () => {
    const seed = createSimulatedNetworkSeed()
    const series = seed.consumptionHistory.filter(
      (h) => h.facilityId === 'FAC-A' && h.medicineId === 'MED-X'
    )
    expect(computeEwmaDemand(series)).toBeGreaterThan(0.8)
    expect(computeWeekdayFactor(series, 1)).toBeGreaterThanOrEqual(0.75)
    expect(classifyStockoutRisk(4, true)).toBe('CRITICAL')
    expect(classifyStockoutRisk(4, false)).toBe('HIGH')
  })
})
