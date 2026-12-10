// Pure stockout cover calculation and risk tier classification by medicine criticality.
import { FORECAST_CONFIG, RISK_THRESHOLDS } from '../constants'
import type { BatchRecord, DailyConsumption, Medicine, RiskLevel, StockForecast } from '../types'
import { addDaysIso, diffDaysIso } from './dateUtils'
import { estimateDailyDemand } from './forecast'
import { roundToTenth } from './rounding'

export function classifyStockoutRisk(daysOfCover: number | null, isEssential: boolean): RiskLevel {
  if (daysOfCover === null) return 'LOW'
  const crit = isEssential
    ? RISK_THRESHOLDS.CRITICAL_COVER_DAYS
    : RISK_THRESHOLDS.CRITICAL_COVER_DAYS - RISK_THRESHOLDS.STANDARD_CRITICAL_OFFSET_DAYS
  const high = isEssential
    ? RISK_THRESHOLDS.HIGH_COVER_DAYS
    : RISK_THRESHOLDS.HIGH_COVER_DAYS - RISK_THRESHOLDS.STANDARD_HIGH_OFFSET_DAYS
  const med = isEssential
    ? RISK_THRESHOLDS.MEDIUM_COVER_DAYS
    : RISK_THRESHOLDS.MEDIUM_COVER_DAYS - RISK_THRESHOLDS.STANDARD_MEDIUM_OFFSET_DAYS
  if (daysOfCover <= crit) return 'CRITICAL'
  if (daysOfCover <= high) return 'HIGH'
  if (daysOfCover <= med) return 'MEDIUM'
  return 'LOW'
}

export function sumActiveStock(batches: BatchRecord[], referenceDate: string): number {
  return batches.reduce((sum, batch) => {
    const daysLeft = diffDaysIso(batch.expiryDate, referenceDate)
    return daysLeft > 0 ? sum + Math.max(0, batch.quantity) : sum
  }, 0)
}

/** Last 30 recorded days of consumption, oldest first. */
export function recentDailyUnits(history: DailyConsumption[]): number[] {
  return [...history]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-FORECAST_CONFIG.EVIDENCE_WINDOW_DAYS)
    .map((day) => day.units)
}

export function computeStockForecast(params: {
  facilityId: string
  medicine: Medicine
  batches: BatchRecord[]
  history: DailyConsumption[]
  referenceDate: string
}): StockForecast {
  const currentStock = sumActiveStock(params.batches, params.referenceDate)
  const demand = estimateDailyDemand(params.history, params.referenceDate)
  const daily = demand.effectiveDailyDemand
  const daysOfCover = daily > 0 ? roundToTenth(currentStock / daily) : null
  const predictedStockoutDate =
    daysOfCover === null ? null : addDaysIso(params.referenceDate, Math.floor(daysOfCover))
  const riskLevel = classifyStockoutRisk(daysOfCover, params.medicine.isEssential)
  return {
    facilityId: params.facilityId,
    medicineId: params.medicine.id,
    currentStock,
    ...demand,
    daysOfCover,
    predictedStockoutDate,
    riskLevel,
    recentDailyUnits: recentDailyUnits(params.history),
  }
}
