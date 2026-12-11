// Alerts ordered by days to stockout so the next shortage is always at the top.
import type { Facility, Medicine, StockForecast } from '@/lib/types'
import { RiskBadge } from './badges'
import { countLabel } from './copy'
import { ForecastEvidenceChart } from './ForecastEvidenceChart'
import { buildNameLookup, nameOf, type NameLookup } from './nameLookup'

const MAX_ALERTS = 6

interface StockoutAlertsProps {
  facilities: Facility[]
  medicines: Medicine[]
  forecasts: StockForecast[]
}

function selectAlerts(forecasts: StockForecast[]): StockForecast[] {
  return forecasts
    .filter((f) => f.daysOfCover !== null && f.riskLevel !== 'LOW')
    .sort((a, b) => (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0))
    .slice(0, MAX_ALERTS)
}

function AlertRow({ alert, names }: { alert: StockForecast; names: NameLookup }) {
  const facility = nameOf(names.facilities, alert.facilityId)
  const medicine = nameOf(names.medicines, alert.medicineId)
  return (
    <li className="rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-950">
      <div className="flex flex-wrap items-center gap-2">
        <RiskBadge level={alert.riskLevel} />
        <span className="font-bold">
          {facility} · {medicine}
        </span>
        <span>
          runs out in {countLabel(alert.daysOfCover ?? 0, 'day')} ({alert.predictedStockoutDate})
        </span>
      </div>
      <ForecastEvidenceChart
        forecast={alert}
        label={`Consumption over the last ${alert.recentDailyUnits.length} days and forecast for ${medicine} at ${facility}`}
      />
    </li>
  )
}

export function StockoutAlerts(props: StockoutAlertsProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  const alerts = selectAlerts(props.forecasts)
  return (
    <div lang="en" className="mt-4">
      <h3 className="text-base font-extrabold text-gray-950">Alerts by days to stockout</h3>
      {alerts.length === 0 ? (
        <p className="mt-2 text-xs font-semibold text-gray-700">No stockout is forecast.</p>
      ) : (
        <ol className="mt-2 grid gap-2" aria-label="Stockout alerts, soonest first">
          {alerts.map((alert) => (
            <AlertRow key={`${alert.facilityId}:${alert.medicineId}`} alert={alert} names={names} />
          ))}
        </ol>
      )}
    </div>
  )
}
