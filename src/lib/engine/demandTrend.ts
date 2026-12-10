// Pure consumption-trend label comparing the recent EWMA with the long-run average.
import { PROCUREMENT_CONFIG } from '../constants'
import type { DemandTrend, StockForecast } from '../types'

export function classifyDemandTrend(forecast: StockForecast): DemandTrend {
  const baseline = forecast.averageDailyDemand
  if (baseline <= 0) return 'STABLE'
  const ratio = forecast.ewmaDailyDemand / baseline
  if (ratio > 1 + PROCUREMENT_CONFIG.TREND_BAND_RATIO) return 'RISING'
  if (ratio < 1 - PROCUREMENT_CONFIG.TREND_BAND_RATIO) return 'FALLING'
  return 'STABLE'
}
