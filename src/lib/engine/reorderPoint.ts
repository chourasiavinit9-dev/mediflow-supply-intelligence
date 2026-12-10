// Pure reorder-point arithmetic shared by procurement planning and shortage detection.
import { PROCUREMENT_CONFIG } from '../constants'
import type { Medicine, StockForecast } from '../types'
import { getSafetyThresholdDays } from './surplus'

export interface ReorderNumbers {
  safetyStockUnits: number
  expectedDemandDuringLeadUnits: number
  reorderPointUnits: number
  targetStockUnits: number
}

/** reorder point = expected demand over the supplier lead time + safety stock. */
export function computeReorderNumbers(forecast: StockForecast, medicine: Medicine): ReorderNumbers {
  const demand = forecast.effectiveDailyDemand
  const safetyStockUnits = Math.ceil(getSafetyThresholdDays(medicine.isEssential) * demand)
  const expectedDemandDuringLeadUnits = Math.ceil(demand * medicine.supplierLeadTimeDays)
  return {
    safetyStockUnits,
    expectedDemandDuringLeadUnits,
    reorderPointUnits: expectedDemandDuringLeadUnits + safetyStockUnits,
    targetStockUnits: Math.ceil(demand * PROCUREMENT_CONFIG.ORDER_CYCLE_DAYS) + safetyStockUnits,
  }
}

/** A facility is short when it is CRITICAL/HIGH or has already fallen to its reorder point. */
export function isShortage(forecast: StockForecast, medicine: Medicine): boolean {
  if (forecast.riskLevel === 'CRITICAL' || forecast.riskLevel === 'HIGH') return true
  if (forecast.effectiveDailyDemand <= 0) return false
  return forecast.currentStock <= computeReorderNumbers(forecast, medicine).reorderPointUnits
}
