// Verifies the forward-looking views: 14-day timeline, reorder-point shortage rule, trend label and AI grounding.
import { describe, expect, it } from 'vitest'
import { TIMELINE_CONFIG } from '@/lib/constants'
import { classifyDemandTrend } from '@/lib/engine/demandTrend'
import { computeReorderNumbers, isShortage } from '@/lib/engine/reorderPoint'
import { buildRiskTimeline } from '@/lib/engine/riskTimeline'
import type { ExplanationFacts } from '@/lib/services/aiFacts'
import { findUngroundedNumbers } from '@/lib/services/aiGrounding'
import type { AiExplanationOutput } from '@/lib/schemas'
import { buildForecast, buildMedicine } from './fixtures'

describe('buildRiskTimeline', () => {
  it('lists only pairs that run out inside the horizon, soonest first', () => {
    const rows = buildRiskTimeline([
      buildForecast({
        facilityId: 'FAC-C',
        daysOfCover: 9,
        currentStock: 9,
        effectiveDailyDemand: 1,
      }),
      buildForecast({
        facilityId: 'FAC-A',
        daysOfCover: 4,
        currentStock: 4,
        effectiveDailyDemand: 1,
      }),
      buildForecast({ facilityId: 'FAC-D', daysOfCover: 40, currentStock: 40 }),
      buildForecast({ facilityId: 'FAC-E', daysOfCover: null, predictedStockoutDate: null }),
    ])
    expect(rows.map((row) => row.facilityId)).toEqual(['FAC-A', 'FAC-C'])
  })

  it('projects units per day and never goes below zero', () => {
    const [row] = buildRiskTimeline([
      buildForecast({ daysOfCover: 3, currentStock: 3, effectiveDailyDemand: 1 }),
    ])
    expect(row!.projectedStock).toHaveLength(TIMELINE_CONFIG.HORIZON_DAYS)
    expect(row!.projectedStock.slice(0, 4)).toEqual([2, 1, 0, 0])
  })

  it('caps the table so the page stays readable', () => {
    const many = Array.from({ length: TIMELINE_CONFIG.MAX_ROWS + 4 }, (_, index) =>
      buildForecast({ facilityId: `FAC-${index}`, daysOfCover: 5, currentStock: 5 })
    )
    expect(buildRiskTimeline(many)).toHaveLength(TIMELINE_CONFIG.MAX_ROWS)
  })
})

describe('reorder point and shortage rule', () => {
  const medicine = buildMedicine({ isEssential: true, supplierLeadTimeDays: 7 })

  it('adds expected lead-time demand to safety stock', () => {
    const numbers = computeReorderNumbers(buildForecast({ effectiveDailyDemand: 2 }), medicine)
    expect(numbers).toMatchObject({
      safetyStockUnits: 20,
      expectedDemandDuringLeadUnits: 14,
      reorderPointUnits: 34,
    })
  })

  it('treats a LOW-risk facility at its reorder point as short, but not one above it', () => {
    const atPoint = buildForecast({ riskLevel: 'LOW', effectiveDailyDemand: 2, currentStock: 34 })
    const above = buildForecast({ riskLevel: 'LOW', effectiveDailyDemand: 2, currentStock: 35 })
    expect(isShortage(atPoint, medicine)).toBe(true)
    expect(isShortage(above, medicine)).toBe(false)
  })

  it('never reports a shortage when nothing is consumed', () => {
    const idle = buildForecast({ riskLevel: 'LOW', effectiveDailyDemand: 0, currentStock: 0 })
    expect(isShortage(idle, medicine)).toBe(false)
  })
})

describe('classifyDemandTrend', () => {
  it('labels rising, falling and stable demand around a 5% band', () => {
    const base = { averageDailyDemand: 10 }
    expect(classifyDemandTrend(buildForecast({ ...base, ewmaDailyDemand: 11 }))).toBe('RISING')
    expect(classifyDemandTrend(buildForecast({ ...base, ewmaDailyDemand: 9 }))).toBe('FALLING')
    expect(classifyDemandTrend(buildForecast({ ...base, ewmaDailyDemand: 10.2 }))).toBe('STABLE')
    expect(classifyDemandTrend(buildForecast({ averageDailyDemand: 0 }))).toBe('STABLE')
  })
})

describe('findUngroundedNumbers', () => {
  const facts: ExplanationFacts = {
    facility: 'Facility A',
    medicine: 'Medicine X',
    stock: 5,
    dailyDemand: 1.2,
    demandTrend: 'STABLE',
    daysOfCover: 4.2,
    stockoutDate: '2026-12-14',
    riskLevel: 'CRITICAL',
    supplierLeadTimeDays: 7,
    reorderPointUnits: 20,
    transfer: null,
    procurement: null,
    expiryRisks: [],
  }
  const output = (overrides: Partial<AiExplanationOutput>): AiExplanationOutput => ({
    summary: 'Facility A holds 5 units with 4 days of cover.',
    whyShortage: 'Demand is 1.2 units per day and supplier lead time is 7 days.',
    affectedFacilities: ['Facility A'],
    recommendedActions: ['Order before 2026-12-14.'],
    expectedEffect: 'Stock stays above the 20 unit reorder point.',
    ...overrides,
  })

  it('accepts figures from the engine, including rounded forms', () => {
    expect(findUngroundedNumbers(output({}), facts)).toEqual([])
  })

  it('returns every invented figure', () => {
    const invented = output({ summary: 'Facility A holds 500 units, enough for 99 days.' })
    expect(findUngroundedNumbers(invented, facts)).toEqual([500, 99])
  })
})
