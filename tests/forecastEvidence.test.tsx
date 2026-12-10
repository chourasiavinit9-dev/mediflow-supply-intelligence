// Evidence for predictions: each alert shows 30 days of consumption, the forecast and the arithmetic behind "4 days".
import { render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { describeForecastEvidence } from '@/components/mediflow/ForecastEvidenceChart'
import { StockoutAlerts } from '@/components/mediflow/StockoutAlerts'
import { buildDemoActor } from '@/lib/auth/session'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { buildSeededDataset } from '@/lib/data/seedDataset'
import { recentDailyUnits } from '@/lib/engine/stockoutRisk'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import type { DashboardSnapshot, StockForecast } from '@/lib/types'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

let snapshot: DashboardSnapshot
let facilityAX: StockForecast

beforeAll(async () => {
  resetMemoryStore()
  snapshot = await getDashboardSnapshot(buildDemoActor('SUPPLY_MANAGER'))
  const found = snapshot.forecasts.find(
    (forecast) => forecast.facilityId === 'FAC-A' && forecast.medicineId === 'MED-X'
  )
  if (!found) throw new Error('seed has no Facility A Medicine X forecast')
  facilityAX = found
})

describe('forecast evidence', () => {
  it('keeps the last 30 recorded days of consumption, oldest first', () => {
    const history = buildSeededDataset()
      .consumptionHistory.filter((day) => day.facilityId === 'FAC-A' && day.medicineId === 'MED-X')
      .sort((a, b) => a.date.localeCompare(b.date))
    expect(facilityAX.recentDailyUnits).toEqual(history.slice(-30).map((day) => day.units))
    expect(recentDailyUnits([])).toEqual([])
  })

  it('explains "about 4 days" as current stock divided by the forecast daily demand', () => {
    expect(facilityAX.currentStock / facilityAX.effectiveDailyDemand).toBeCloseTo(
      facilityAX.daysOfCover ?? 0,
      1
    )
    expect(describeForecastEvidence(facilityAX)).toBe(
      `Current stock 5 units ÷ forecast ${facilityAX.effectiveDailyDemand} units/day (EWMA ${facilityAX.ewmaDailyDemand} units/day, adjusted for today's weekday) = 4.2 days, so stock runs out on 2026-12-14.`
    )
  })

  it('draws a labelled chart with one bar per day beside every stockout alert', () => {
    render(
      <StockoutAlerts
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        forecasts={snapshot.forecasts}
      />
    )
    const alerts = within(screen.getByRole('list', { name: /Stockout alerts/ })).getAllByRole(
      'listitem'
    )
    const charts = screen.getAllByRole('img', { name: /^Consumption over the last 30 days/ })
    expect(charts).toHaveLength(alerts.length)
    const facilityAChart = screen.getByRole('img', {
      name: /Medicine X .* at Facility A/,
    })
    expect(facilityAChart.querySelectorAll('rect')).toHaveLength(30 + 1)
    expect(facilityAChart).toHaveAccessibleDescription(
      /= 4\.2 days, so stock runs out on 2026-12-14/
    )
    expect(within(facilityAChart).getByText('stock-out 2026-12-14')).toBeInTheDocument()
  })
})
