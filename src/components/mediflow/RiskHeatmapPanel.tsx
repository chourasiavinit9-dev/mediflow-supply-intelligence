// Lazy-loaded risk heatmap table and inline SVG risk distribution chart.
'use client'

import type { ReactNode } from 'react'
import type { Facility, Medicine, RiskLevel, StockForecast } from '@/lib/types'
import { RiskBadge } from './badges'
import { buildNameLookup, nameOf } from './nameLookup'
import { DataTable, PanelCard } from './PanelPrimitives'
import { RiskTimeline } from './RiskTimeline'
import { StockoutAlerts } from './StockoutAlerts'

interface RiskHeatmapPanelProps {
  title: string
  intro?: ReactNode
  facilities: Facility[]
  medicines: Medicine[]
  forecasts: StockForecast[]
  onInspect: (medicineId: string, facilityId: string) => void
}

const HEATMAP_COLS = [
  'Facility',
  'Medicine',
  'Stock',
  'EWMA/day',
  'Cover',
  'Stockout',
  'Risk',
  'Inspect',
]
const BAR_WIDTH = 400
const BAR_HEIGHT = 18
const CELL = 'px-3 py-3 text-xs'
const NO_DEMAND_SORT_DAYS = Number.MAX_SAFE_INTEGER

const RISK_SEGMENTS: { level: RiskLevel; label: string; fill: string }[] = [
  { level: 'CRITICAL', label: 'critical', fill: '#881337' },
  { level: 'HIGH', label: 'high', fill: '#78350f' },
  { level: 'MEDIUM', label: 'medium', fill: '#5b21b6' },
  { level: 'LOW', label: 'low', fill: '#064e3b' },
]

function buildRiskSegments(forecasts: StockForecast[]) {
  const total = Math.max(1, forecasts.length)
  let offsetX = 0
  return RISK_SEGMENTS.map((segment, index) => {
    const count = forecasts.filter((forecast) => forecast.riskLevel === segment.level).length
    const isLast = index === RISK_SEGMENTS.length - 1
    const width = isLast ? BAR_WIDTH - offsetX : Math.round((count / total) * BAR_WIDTH)
    const placed = { ...segment, count, x: offsetX, width }
    offsetX += width
    return placed
  })
}

function RiskSummarySvg({ forecasts }: { forecasts: StockForecast[] }) {
  const segments = buildRiskSegments(forecasts)
  const mix = segments.map((s) => `${s.count} ${s.label}`)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <svg
        viewBox={`0 0 ${BAR_WIDTH} ${BAR_HEIGHT}`}
        className="h-4 w-64 rounded-full bg-gray-100"
        role="img"
        aria-label={`Risk mix: ${mix.join(', ')}`}
      >
        {segments.map((s) => (
          <rect key={s.level} x={s.x} y={0} width={s.width} height={BAR_HEIGHT} fill={s.fill} />
        ))}
      </svg>
      <span className="text-xs font-bold text-gray-800">{mix.join(' · ')}</span>
    </div>
  )
}

function InspectButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[44px] rounded-full bg-[#c8fa1e] px-3.5 py-1.5 text-xs font-bold text-gray-950 hover:bg-lime-400"
    >
      Why?
    </button>
  )
}

interface HeatmapRowProps {
  forecast: StockForecast
  facilityName: string
  medicineName: string
  onInspect: RiskHeatmapPanelProps['onInspect']
}

function HeatmapRow(params: HeatmapRowProps) {
  const { forecast } = params
  const cover = forecast.daysOfCover === null ? 'No demand' : `${forecast.daysOfCover}d`
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-gray-950`}>
        {params.facilityName}
      </th>
      <td className={`${CELL} font-semibold text-gray-800`}>{params.medicineName}</td>
      <td className={`${CELL} font-bold text-gray-950`}>{forecast.currentStock}</td>
      <td className={`${CELL} text-gray-700`}>{forecast.effectiveDailyDemand}/day</td>
      <td className={`${CELL} font-bold text-gray-950`}>{cover}</td>
      <td className={`${CELL} text-gray-700`}>{forecast.predictedStockoutDate ?? '—'}</td>
      <td className="px-3 py-3">
        <RiskBadge level={forecast.riskLevel} />
      </td>
      <td className="px-3 py-3">
        <InspectButton onClick={() => params.onInspect(forecast.medicineId, forecast.facilityId)} />
      </td>
    </tr>
  )
}

function HeatmapTable(props: RiskHeatmapPanelProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  const sorted = [...props.forecasts].sort(
    (a, b) => (a.daysOfCover ?? NO_DEMAND_SORT_DAYS) - (b.daysOfCover ?? NO_DEMAND_SORT_DAYS)
  )
  return (
    <DataTable
      label={props.title}
      caption="Predicted stockout dates and risk levels across facilities and medicines"
      columns={HEATMAP_COLS}
      minWidthClass="min-w-[640px]"
    >
      {sorted.map((forecast) => (
        <HeatmapRow
          key={`${forecast.facilityId}:${forecast.medicineId}`}
          forecast={forecast}
          facilityName={nameOf(names.facilities, forecast.facilityId)}
          medicineName={nameOf(names.medicines, forecast.medicineId)}
          onInspect={props.onInspect}
        />
      ))}
    </DataTable>
  )
}

export default function RiskHeatmapPanel(props: RiskHeatmapPanelProps) {
  return (
    <PanelCard id="stockout" title={props.title} intro={props.intro} spacingClass="mb-6">
      <RiskSummarySvg forecasts={props.forecasts} />
      <StockoutAlerts {...props} />
      <RiskTimeline {...props} />
      <h3 className="mt-6 text-base font-extrabold text-gray-950">Risk by facility and medicine</h3>
      <HeatmapTable {...props} />
    </PanelCard>
  )
}
