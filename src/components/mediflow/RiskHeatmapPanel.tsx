// Lazy-loaded risk heatmap table and inline SVG risk distribution chart.
'use client'

import type { Facility, Medicine, StockForecast } from '@/lib/types'
import { RiskBadge } from './badges'
import { ScrollableTable, TableHeaderRow } from './FormFields'

interface RiskHeatmapPanelProps {
  title: string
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

function RiskSummarySvg({ forecasts }: { forecasts: StockForecast[] }) {
  const total = Math.max(1, forecasts.length)
  const crit = forecasts.filter((f) => f.riskLevel === 'CRITICAL').length
  const high = forecasts.filter((f) => f.riskLevel === 'HIGH').length
  const med = forecasts.filter((f) => f.riskLevel === 'MEDIUM').length
  const low = forecasts.filter((f) => f.riskLevel === 'LOW').length
  const w = (n: number) => Math.round((n / total) * 400)
  const xHigh = w(crit)
  const xMed = xHigh + w(high)
  const xLow = xMed + w(med)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <svg
        viewBox="0 0 400 18"
        className="h-4 w-64 rounded-full bg-gray-100"
        role="img"
        aria-label={`Risk mix: ${crit} critical, ${high} high, ${med} medium, ${low} low`}
      >
        <rect x={0} y={0} width={xHigh} height={18} fill="#881337" />
        <rect x={xHigh} y={0} width={w(high)} height={18} fill="#78350f" />
        <rect x={xMed} y={0} width={w(med)} height={18} fill="#5b21b6" />
        <rect x={xLow} y={0} width={400 - xLow} height={18} fill="#064e3b" />
      </svg>
      <span className="text-xs font-bold text-gray-800">
        {crit} critical · {high} high · {med} medium · {low} low
      </span>
    </div>
  )
}

function HeatmapRow(params: {
  forecast: StockForecast
  facilityName: string
  medicineName: string
  onInspect: (m: string, f: string) => void
}) {
  const { forecast } = params
  const coverLabel = forecast.daysOfCover === null ? 'No demand' : `${forecast.daysOfCover}d`
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className="px-3 py-3 text-left text-xs font-bold text-gray-950">
        {params.facilityName}
      </th>
      <td className="px-3 py-3 text-xs font-semibold text-gray-800">{params.medicineName}</td>
      <td className="px-3 py-3 text-xs font-bold text-gray-950">{forecast.currentStock}</td>
      <td className="px-3 py-3 text-xs text-gray-700">{forecast.effectiveDailyDemand}/day</td>
      <td className="px-3 py-3 text-xs font-bold text-gray-950">{coverLabel}</td>
      <td className="px-3 py-3 text-xs text-gray-700">{forecast.predictedStockoutDate ?? '—'}</td>
      <td className="px-3 py-3">
        <RiskBadge level={forecast.riskLevel} />
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={() => params.onInspect(forecast.medicineId, forecast.facilityId)}
          className="min-h-[44px] rounded-full bg-[#c8fa1e] px-3.5 py-1.5 text-xs font-bold text-gray-950 hover:bg-lime-400"
        >
          Why?
        </button>
      </td>
    </tr>
  )
}

export default function RiskHeatmapPanel(props: RiskHeatmapPanelProps) {
  const facMap = new Map(props.facilities.map((f) => [f.id, f.name]))
  const medMap = new Map(props.medicines.map((m) => [m.id, m.name]))
  const sorted = [...props.forecasts].sort(
    (a, b) => (a.daysOfCover ?? 999) - (b.daysOfCover ?? 999)
  )
  return (
    <section
      id="heatmap"
      aria-label={props.title}
      className="mb-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5"
    >
      <h2 className="text-2xl font-extrabold text-gray-950">{props.title}</h2>
      <RiskSummarySvg forecasts={props.forecasts} />
      <ScrollableTable label={props.title}>
        <table className="w-full min-w-[640px] border-collapse">
          <caption className="sr-only">
            Predicted stockout dates and risk levels across facilities and medicines
          </caption>
          <TableHeaderRow columns={HEATMAP_COLS} />
          <tbody>
            {sorted.map((fc) => (
              <HeatmapRow
                key={`${fc.facilityId}:${fc.medicineId}`}
                forecast={fc}
                facilityName={facMap.get(fc.facilityId) ?? fc.facilityId}
                medicineName={medMap.get(fc.medicineId) ?? fc.medicineId}
                onInspect={props.onInspect}
              />
            ))}
          </tbody>
        </table>
      </ScrollableTable>
    </section>
  )
}
