// Pure donor surplus calculation preserving safety stock and donor cover horizons.
import { SAFETY_STOCK_DAYS } from '../constants'
import type { BatchExpiryAssessment, Medicine, StockForecast, SurplusAssessment } from '../types'

export function getSafetyThresholdDays(isEssential: boolean): number {
  return isEssential ? SAFETY_STOCK_DAYS.ESSENTIAL : SAFETY_STOCK_DAYS.STANDARD
}

export function computeSurplus(params: {
  forecast: StockForecast
  medicine: Medicine
  expiryAssessments: BatchExpiryAssessment[]
}): SurplusAssessment {
  const safetyDays = getSafetyThresholdDays(params.medicine.isEssential)
  const demand = params.forecast.effectiveDailyDemand
  const safetyStockUnits = Math.ceil(safetyDays * demand)
  const holdUnits = Math.ceil((safetyDays + SAFETY_STOCK_DAYS.DONOR_HOLD_HORIZON_DAYS) * demand)
  const transferableUnits = Math.max(0, Math.floor(params.forecast.currentStock - holdUnits))
  const atRiskTotal = params.expiryAssessments.reduce(
    (sum, item) => (item.daysToExpiry > 0 ? sum + item.atRiskUnits : sum),
    0
  )
  return {
    facilityId: params.forecast.facilityId,
    medicineId: params.forecast.medicineId,
    currentStock: params.forecast.currentStock,
    safetyStockUnits,
    transferableUnits,
    nearExpiryTransferUnits: Math.min(transferableUnits, atRiskTotal),
  }
}
