// 14-day forward projection table: units on hand per day for every pair that stocks out in the window.
import { TIMELINE_CONFIG } from '@/lib/constants'
import { buildRiskTimeline, type RiskTimelineRow } from '@/lib/engine/riskTimeline'
import type { Facility, Medicine, StockForecast } from '@/lib/types'
import { buildNameLookup, nameOf, type NameLookup } from './nameLookup'
import { DataTable } from './PanelPrimitives'

interface RiskTimelineProps {
  facilities: Facility[]
  medicines: Medicine[]
  forecasts: StockForecast[]
}

const DAY_COLUMNS = Array.from(
  { length: TIMELINE_CONFIG.HORIZON_DAYS },
  (_, index) => `D${index + 1}`
)
const CELL = 'px-2 py-2 text-center text-xs'

function TimelineCell({ units }: { units: number }) {
  const isOut = units <= 0
  const tone = isOut ? 'bg-rose-900 font-extrabold text-white' : 'text-gray-900'
  return <td className={`${CELL} ${tone}`}>{isOut ? 'OUT' : units}</td>
}

function TimelineRow({ row, names }: { row: RiskTimelineRow; names: NameLookup }) {
  const facility = nameOf(names.facilities, row.facilityId)
  const medicine = nameOf(names.medicines, row.medicineId)
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className="px-2 py-2 text-left text-xs font-bold text-gray-950">
        {facility} · {medicine}
      </th>
      {row.projectedStock.map((units, index) => (
        <TimelineCell key={DAY_COLUMNS[index]} units={units} />
      ))}
    </tr>
  )
}

function TimelineTable(params: { rows: RiskTimelineRow[]; names: NameLookup }) {
  return (
    <DataTable
      label="Forward risk timeline"
      caption={`Projected units on hand for each of the next ${TIMELINE_CONFIG.HORIZON_DAYS} days; OUT means stock is exhausted`}
      columns={['Facility · Medicine', ...DAY_COLUMNS]}
      minWidthClass="min-w-[900px]"
    >
      {params.rows.map((row) => (
        <TimelineRow key={`${row.facilityId}:${row.medicineId}`} row={row} names={params.names} />
      ))}
    </DataTable>
  )
}

export function RiskTimeline(props: RiskTimelineProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  const rows = buildRiskTimeline(props.forecasts)
  const horizon = TIMELINE_CONFIG.HORIZON_DAYS
  return (
    <div lang="en" className="mt-6">
      <h3 className="text-base font-extrabold text-gray-950">
        Next {horizon} days: projected units on hand
      </h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs font-semibold text-gray-700">
          Nothing runs out in the next {horizon} days.
        </p>
      ) : (
        <TimelineTable rows={rows} names={names} />
      )}
    </div>
  )
}
