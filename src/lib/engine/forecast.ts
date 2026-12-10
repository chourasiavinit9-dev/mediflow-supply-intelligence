// Pure demand forecasting using EWMA and weekday seasonality over historical consumption.
import { FORECAST_CONFIG } from '../constants'
import type { DailyConsumption } from '../types'
import { getUtcWeekday } from './dateUtils'
import { roundToHundredth } from './rounding'

export function computeEwmaDemand(series: DailyConsumption[]): number {
  if (series.length === 0) return 0
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date))
  let ewma = sorted[0]?.units ?? 0
  for (let idx = 1; idx < sorted.length; idx++) {
    const units = sorted[idx]?.units ?? 0
    ewma = FORECAST_CONFIG.EWMA_ALPHA * units + (1 - FORECAST_CONFIG.EWMA_ALPHA) * ewma
  }
  return roundToHundredth(ewma)
}

export function computeWeekdayFactor(series: DailyConsumption[], targetWeekday: number): number {
  if (series.length === 0) return 1
  const totalMean = series.reduce((sum, item) => sum + item.units, 0) / series.length
  if (totalMean <= 0) return 1
  const dayPoints = series.filter((item) => item.weekday === targetWeekday)
  if (dayPoints.length === 0) return 1
  const dayMean = dayPoints.reduce((sum, item) => sum + item.units, 0) / dayPoints.length
  return Math.min(
    FORECAST_CONFIG.WEEKDAY_FACTOR_MAX,
    Math.max(FORECAST_CONFIG.WEEKDAY_FACTOR_MIN, roundToHundredth(dayMean / totalMean))
  )
}

export interface DemandEstimate {
  averageDailyDemand: number
  ewmaDailyDemand: number
  weekdayFactor: number
  effectiveDailyDemand: number
}

export function estimateDailyDemand(
  series: DailyConsumption[],
  referenceDate: string
): DemandEstimate {
  if (series.length === 0) {
    return { averageDailyDemand: 0, ewmaDailyDemand: 0, weekdayFactor: 1, effectiveDailyDemand: 0 }
  }
  const averageDailyDemand = roundToHundredth(
    series.reduce((sum, item) => sum + item.units, 0) / series.length
  )
  const ewmaDailyDemand = computeEwmaDemand(series)
  const weekdayFactor = computeWeekdayFactor(series, getUtcWeekday(referenceDate))
  const adjusted =
    ewmaDailyDemand * (1 + FORECAST_CONFIG.WEEKDAY_TREND_WEIGHT * (weekdayFactor - 1))
  const effectiveDailyDemand =
    adjusted < FORECAST_CONFIG.MIN_DAILY_DEMAND ? 0 : roundToHundredth(adjusted)
  return { averageDailyDemand, ewmaDailyDemand, weekdayFactor, effectiveDailyDemand }
}
