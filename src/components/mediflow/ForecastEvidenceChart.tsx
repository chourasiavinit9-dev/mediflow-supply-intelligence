// SVG evidence for one stockout alert: 30 days of consumption, the forecast line, and the days until stock runs out.
import type { StockForecast } from '@/lib/types'

const CHART = {
  WIDTH: 320,
  HEIGHT: 96,
  PLOT_TOP: 14,
  PLOT_BOTTOM: 80,
  LABEL_Y: 92,
  LABEL_LIFT: 3,
  LABEL_INSET: 2,
  FUTURE_DAYS_SHOWN: 14,
  BAR_GAP: 1,
  HEADROOM: 1.25,
  STRONG_STROKE: 2,
} as const

interface ChartGeometry {
  dayWidth: number
  todayX: number
  stockoutX: number
  yFor: (units: number) => number
}

interface ChartPartProps {
  forecast: StockForecast
  geometry: ChartGeometry
}

function buildGeometry(forecast: StockForecast): ChartGeometry {
  const slots = forecast.recentDailyUnits.length + CHART.FUTURE_DAYS_SHOWN
  const dayWidth = CHART.WIDTH / Math.max(slots, 1)
  const peak = Math.max(...forecast.recentDailyUnits, forecast.effectiveDailyDemand, 1)
  const plotHeight = CHART.PLOT_BOTTOM - CHART.PLOT_TOP
  const todayX = forecast.recentDailyUnits.length * dayWidth
  const coverDays = Math.min(forecast.daysOfCover ?? 0, CHART.FUTURE_DAYS_SHOWN)
  return {
    dayWidth,
    todayX,
    stockoutX: todayX + coverDays * dayWidth,
    yFor: (units) => CHART.PLOT_BOTTOM - (units / (peak * CHART.HEADROOM)) * plotHeight,
  }
}

function ConsumptionBars({ forecast, geometry }: ChartPartProps) {
  return (
    <g className="fill-gray-500">
      {forecast.recentDailyUnits.map((dayUnits, index) => (
        <rect
          key={index}
          x={index * geometry.dayWidth}
          y={geometry.yFor(dayUnits)}
          width={Math.max(geometry.dayWidth - CHART.BAR_GAP, 1)}
          height={CHART.PLOT_BOTTOM - geometry.yFor(dayUnits)}
        />
      ))}
    </g>
  )
}

function VerticalMarker(params: { x: number; strokeClass: string; strokeWidth?: number }) {
  return (
    <line
      x1={params.x}
      x2={params.x}
      y1={CHART.PLOT_TOP}
      y2={CHART.PLOT_BOTTOM}
      strokeWidth={params.strokeWidth ?? 1}
      className={params.strokeClass}
    />
  )
}

function CoverWindow({ forecast, geometry }: ChartPartProps) {
  return (
    <g>
      <rect
        x={geometry.todayX}
        y={CHART.PLOT_TOP}
        width={geometry.stockoutX - geometry.todayX}
        height={CHART.PLOT_BOTTOM - CHART.PLOT_TOP}
        className="fill-amber-100"
      />
      <VerticalMarker x={geometry.todayX} strokeClass="stroke-gray-900" />
      <VerticalMarker
        x={geometry.stockoutX}
        strokeClass="stroke-rose-800"
        strokeWidth={CHART.STRONG_STROKE}
      />
      <TodayLabel x={geometry.todayX} />
      <StockoutLabel date={forecast.predictedStockoutDate} />
    </g>
  )
}

function TodayLabel({ x }: { x: number }) {
  return (
    <text
      x={x + CHART.LABEL_INSET}
      y={CHART.PLOT_TOP - CHART.LABEL_LIFT}
      className="fill-gray-900 text-[9px]"
    >
      today
    </text>
  )
}

function StockoutLabel({ date }: { date: string | null }) {
  return (
    <text
      x={CHART.WIDTH}
      y={CHART.LABEL_Y}
      textAnchor="end"
      className="fill-rose-800 text-[9px] font-bold"
    >
      stock-out {date}
    </text>
  )
}

function ForecastLine({ forecast, geometry }: ChartPartProps) {
  const y = geometry.yFor(forecast.effectiveDailyDemand)
  return (
    <g>
      <line
        x1={0}
        x2={CHART.WIDTH}
        y1={y}
        y2={y}
        strokeWidth={CHART.STRONG_STROKE}
        strokeDasharray="5 3"
        className="stroke-violet-900"
      />
      <text x={0} y={CHART.LABEL_Y} className="fill-gray-900 text-[9px]">
        last {forecast.recentDailyUnits.length} days (units/day) · dashed: forecast
      </text>
    </g>
  )
}

/** The arithmetic behind the alert, in words, so the chart is never the only evidence. */
export function describeForecastEvidence(forecast: StockForecast): string {
  return `Current stock ${forecast.currentStock} units ÷ forecast ${forecast.effectiveDailyDemand} units/day (EWMA ${forecast.ewmaDailyDemand} units/day, adjusted for today's weekday) = ${forecast.daysOfCover} days, so stock runs out on ${forecast.predictedStockoutDate}.`
}

function EvidenceSvg(params: { forecast: StockForecast; label: string; captionId: string }) {
  const geometry = buildGeometry(params.forecast)
  return (
    <svg
      viewBox={`0 0 ${CHART.WIDTH} ${CHART.HEIGHT}`}
      role="img"
      aria-label={params.label}
      aria-describedby={params.captionId}
      className="h-auto w-full max-w-md"
    >
      <CoverWindow forecast={params.forecast} geometry={geometry} />
      <ConsumptionBars forecast={params.forecast} geometry={geometry} />
      <ForecastLine forecast={params.forecast} geometry={geometry} />
    </svg>
  )
}

export function ForecastEvidenceChart({
  forecast,
  label,
}: {
  forecast: StockForecast
  label: string
}) {
  const captionId = `evidence-${forecast.facilityId}-${forecast.medicineId}`
  return (
    <figure className="mt-2 w-full">
      <EvidenceSvg forecast={forecast} label={label} captionId={captionId} />
      <figcaption id={captionId} className="mt-1 text-xs font-semibold text-gray-900">
        {describeForecastEvidence(forecast)}
      </figcaption>
    </figure>
  )
}
