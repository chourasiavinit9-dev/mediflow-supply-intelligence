// Cross-facility visibility: one medicine x facility grid with units, cover, risk icon and text, and soonest expiry.
import type { DashboardSnapshot } from '@/lib/types'
import { RiskBadge } from './badges'
import { countLabel } from './copy'
import { buildNetworkGrid, type NetworkCell, type NetworkRow } from './networkGrid'
import { DataTable, PanelCard } from './PanelPrimitives'

const CELL = 'px-3 py-2.5 align-top text-xs'

function coverText(daysOfCover: number | null): string {
  return daysOfCover === null ? 'no recorded use' : `${countLabel(daysOfCover, 'day')} of cover`
}

function GridCell({ cell }: { cell: NetworkCell }) {
  return (
    <td className={CELL}>
      <p className="text-sm font-extrabold text-gray-950">{countLabel(cell.units, 'unit')}</p>
      <p className="text-gray-800">{coverText(cell.daysOfCover)}</p>
      <div className="my-1">
        <RiskBadge level={cell.riskLevel} />
      </div>
      <p className="text-gray-800">
        {cell.soonestBatch
          ? `Soonest expiry: ${cell.soonestBatch.lotNumber}, ${cell.soonestBatch.expiryDate} (${countLabel(cell.soonestBatch.daysToExpiry, 'day')})`
          : 'No unexpired batch'}
      </p>
    </td>
  )
}

function GridRow({ row }: { row: NetworkRow }) {
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-gray-950`}>
        {row.medicine.name}
      </th>
      {row.cells.map((cell) => (
        <GridCell key={cell.facilityId} cell={cell} />
      ))}
    </tr>
  )
}

function GridTable({ snapshot }: { snapshot: DashboardSnapshot }) {
  const grid = buildNetworkGrid(snapshot)
  const columns = ['Medicine', ...grid.facilities.map((facility) => `Facility ${facility.code}`)]
  return (
    <DataTable
      label="Network inventory grid"
      caption="Units on hand, days of cover, stockout risk and soonest-expiring batch for each medicine at each facility"
      columns={columns}
      minWidthClass="min-w-[1040px]"
    >
      {grid.rows.map((row) => (
        <GridRow key={row.medicine.id} row={row} />
      ))}
    </DataTable>
  )
}

export function NetworkInventoryPanel(props: {
  snapshot: DashboardSnapshot
  title: string
  intro: string
}) {
  return (
    <PanelCard
      id="network"
      title={props.title}
      intro={<p className="mt-2 text-sm text-gray-800">{props.intro}</p>}
      spacingClass="mb-6"
    >
      <GridTable snapshot={props.snapshot} />
    </PanelCard>
  )
}
