// Pure forward-looking stock projection and days-to-stockout alert ordering.
import { TIMELINE_CONFIG } from '../constants'
import type { StockForecast } from '../types'
import { roundToTenth } from './rounding'

export interface RiskTimelineRow {
  facilityId: string
  medicineId: string
  riskLevel: StockForecast['riskLevel']
  daysOfCover: number
  predictedStockoutDate: string
  /** Projected units on hand at the end of day 1..horizon, never below zero. */
  projectedStock: number[]
}

function projectStock(forecast: StockForecast, horizonDays: number): number[] {
  return Array.from({ length: horizonDays }, (_, index) =>
    Math.max(0, roundToTenth(forecast.currentStock - forecast.effectiveDailyDemand * (index + 1)))
  )
}

function isStockingOutWithin(forecast: StockForecast, horizonDays: number): boolean {
  return (
    forecast.daysOfCover !== null &&
    forecast.predictedStockoutDate !== null &&
    forecast.daysOfCover <= horizonDays
  )
}

function toTimelineRow(forecast: StockForecast, horizonDays: number): RiskTimelineRow | null {
  if (forecast.daysOfCover === null || forecast.predictedStockoutDate === null) return null
  return {
    facilityId: forecast.facilityId,
    medicineId: forecast.medicineId,
    riskLevel: forecast.riskLevel,
    daysOfCover: forecast.daysOfCover,
    predictedStockoutDate: forecast.predictedStockoutDate,
    projectedStock: projectStock(forecast, horizonDays),
  }
}

/** Facilities that will run out inside the horizon, soonest first, with day-by-day projections. */
export function buildRiskTimeline(
  forecasts: StockForecast[],
  horizonDays: number = TIMELINE_CONFIG.HORIZON_DAYS
): RiskTimelineRow[] {
  return forecasts
    .filter((forecast) => isStockingOutWithin(forecast, horizonDays))
    .sort((a, b) => (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0))
    .slice(0, TIMELINE_CONFIG.MAX_ROWS)
    .map((forecast) => toTimelineRow(forecast, horizonDays))
    .filter((row): row is RiskTimelineRow => row !== null)
}
