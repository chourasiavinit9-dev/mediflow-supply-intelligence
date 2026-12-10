// Pure per-feature headline numbers drawn from the live snapshot, shown beside each feature purpose.
import type { DashboardSnapshot } from '@/lib/types'
import { buildNameLookup, nameOf } from './nameLookup'

export interface FeatureStats {
  stockout: { critical: number; high: number; earliest: EarliestStockout | null }
  expiry: { atRiskUnits: number; batches: number; worst: WorstBatch | null }
  redistribution: { pending: number; units: number; blocked: number }
  procurement: { items: number; transferFirst: number; supplierOrders: number }
  ai: { shortages: number }
}

interface EarliestStockout {
  facility: string
  medicine: string
  days: number
  date: string
}

interface WorstBatch {
  facility: string
  lot: string
  units: number
  daysToExpiry: number
}

function findEarliest(snapshot: DashboardSnapshot): EarliestStockout | null {
  const names = buildNameLookup(snapshot.facilities, snapshot.medicines)
  const soonest = snapshot.forecasts
    .filter((f) => f.daysOfCover !== null && f.predictedStockoutDate !== null)
    .sort((a, b) => (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0))[0]
  if (!soonest || soonest.daysOfCover === null || soonest.predictedStockoutDate === null)
    return null
  return {
    facility: nameOf(names.facilities, soonest.facilityId),
    medicine: nameOf(names.medicines, soonest.medicineId),
    days: soonest.daysOfCover,
    date: soonest.predictedStockoutDate,
  }
}

function findWorstBatch(snapshot: DashboardSnapshot): WorstBatch | null {
  const names = buildNameLookup(snapshot.facilities, snapshot.medicines)
  const worst = [...snapshot.expiryAssessments].sort((a, b) => b.atRiskUnits - a.atRiskUnits)[0]
  if (!worst || worst.atRiskUnits <= 0) return null
  return {
    facility: nameOf(names.facilities, worst.facilityId),
    lot: worst.lotNumber,
    units: worst.atRiskUnits,
    daysToExpiry: worst.daysToExpiry,
  }
}

function countRisk(snapshot: DashboardSnapshot, level: 'CRITICAL' | 'HIGH'): number {
  return snapshot.forecasts.filter((f) => f.riskLevel === level).length
}

function summariseExpiry(snapshot: DashboardSnapshot): FeatureStats['expiry'] {
  const atRisk = snapshot.expiryAssessments.filter((e) => e.atRiskUnits > 0)
  return {
    atRiskUnits: atRisk.reduce((sum, e) => sum + e.atRiskUnits, 0),
    batches: atRisk.length,
    worst: findWorstBatch(snapshot),
  }
}

function summariseRedistribution(snapshot: DashboardSnapshot): FeatureStats['redistribution'] {
  const pending = snapshot.proposals.filter((p) => p.status === 'PROPOSED')
  return {
    pending: pending.length,
    units: pending.reduce((sum, p) => sum + p.quantity, 0),
    blocked: snapshot.blockedTransfers.length,
  }
}

function summariseProcurement(snapshot: DashboardSnapshot): FeatureStats['procurement'] {
  const items = snapshot.procurementPlan.length
  const transferFirst = snapshot.procurementPlan.filter((p) => p.preferTransferFirst).length
  return { items, transferFirst, supplierOrders: items - transferFirst }
}

export function buildFeatureStats(snapshot: DashboardSnapshot): FeatureStats {
  const critical = countRisk(snapshot, 'CRITICAL')
  const high = countRisk(snapshot, 'HIGH')
  return {
    stockout: { critical, high, earliest: findEarliest(snapshot) },
    expiry: summariseExpiry(snapshot),
    redistribution: summariseRedistribution(snapshot),
    procurement: summariseProcurement(snapshot),
    ai: { shortages: critical + high },
  }
}
