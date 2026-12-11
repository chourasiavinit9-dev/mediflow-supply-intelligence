// FEFO batch expiry panel: units likely unused, the recommended action, and avoidable wastage prevented by transfers.
'use client'

import { useState, type ReactNode } from 'react'
import type { BatchExpiryAssessment, Facility, Medicine, TransferProposal } from '@/lib/types'
import { ExpiryActionBadge } from './badges'
import { countLabel } from './copy'
import { LabeledSelect, type SelectOption } from './FormFields'
import { buildNameLookup, nameOf } from './nameLookup'
import { DataTable, PanelCard } from './PanelPrimitives'
import { buildWastageSummary, type WastageSummary } from './wastageSummary'

interface ExpiryInventoryPanelProps {
  title: string
  intro?: ReactNode
  facilities: Facility[]
  medicines: Medicine[]
  assessments: BatchExpiryAssessment[]
  proposals: TransferProposal[]
}

const EXPIRY_COLS = [
  'Batch',
  'Facility',
  'Medicine',
  'Units',
  'Expiry',
  'Used before expiry',
  'Likely unused',
  'Recommended action',
  'Prevented by proposed transfer',
]
const ALL_FACILITIES = 'ALL'
const CELL = 'px-3 py-2.5 text-xs'
const FILTER_CLASS =
  'mt-1 min-h-[44px] rounded-full border border-gray-300 bg-white px-4 text-xs font-bold text-gray-950'

interface ExpiryRowProps {
  item: BatchExpiryAssessment
  facilityName: string
  medicineName: string
  preventedUnits: number
}

function ExpiryRow(params: ExpiryRowProps) {
  const { item } = params
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-gray-950`}>
        {item.lotNumber}
      </th>
      <td className={`${CELL} text-gray-800`}>{params.facilityName}</td>
      <td className={`${CELL} font-semibold text-gray-900`}>{params.medicineName}</td>
      <td className={`${CELL} font-bold text-gray-950`}>{item.quantity}</td>
      <td className={`${CELL} text-gray-700`}>
        {item.expiryDate} ({item.daysToExpiry}d)
      </td>
      <td className={`${CELL} text-gray-800`}>{item.projectedConsumedBeforeExpiry}</td>
      <td className={`${CELL} font-bold text-rose-900`}>{item.atRiskUnits}</td>
      <td className="px-3 py-2.5">
        <ExpiryActionBadge action={item.action} />
      </td>
      <td className={`${CELL} font-bold text-emerald-900`}>
        {params.preventedUnits > 0 ? countLabel(params.preventedUnits, 'unit') : 'None proposed'}
      </td>
    </tr>
  )
}

function selectVisibleBatches(assessments: BatchExpiryAssessment[], facilityId: string) {
  return assessments
    .filter((a) => facilityId === ALL_FACILITIES || a.facilityId === facilityId)
    .sort((a, b) => b.atRiskUnits - a.atRiskUnits || a.daysToExpiry - b.daysToExpiry)
}

function buildFilterOptions(facilities: Facility[]): SelectOption[] {
  return [
    { value: ALL_FACILITIES, label: 'All visible facilities' },
    ...facilities.map((facility) => ({ value: facility.id, label: facility.name })),
  ]
}

function WastageBanner({ summary }: { summary: WastageSummary }) {
  return (
    <p
      lang="en"
      className="mt-4 rounded-2xl bg-amber-100 px-4 py-3 text-sm font-bold text-amber-950"
    >
      Avoidable wastage: {countLabel(summary.avoidableUnits, 'unit')} (about $
      {summary.avoidableCostUsd}) across {countLabel(summary.atRiskBatches, 'batch', 'batches')}.{' '}
      Proposed transfers would prevent {countLabel(summary.preventedUnits, 'unit')}, leaving{' '}
      {countLabel(summary.remainingUnits, 'unit')} at risk.
    </p>
  )
}

function ExpiryTable(
  props: ExpiryInventoryPanelProps & { facilityFilter: string; summary: WastageSummary }
) {
  const names = buildNameLookup(props.facilities, props.medicines)
  return (
    <DataTable
      label="Batch expiry table"
      caption="FEFO batch expiry risk and recommended actions"
      columns={EXPIRY_COLS}
      minWidthClass="min-w-[880px]"
    >
      {selectVisibleBatches(props.assessments, props.facilityFilter).map((item) => (
        <ExpiryRow
          key={item.batchId}
          item={item}
          facilityName={nameOf(names.facilities, item.facilityId)}
          medicineName={nameOf(names.medicines, item.medicineId)}
          preventedUnits={props.summary.preventedByBatch.get(item.batchId) ?? 0}
        />
      ))}
    </DataTable>
  )
}

function FacilityFilter(params: {
  facilities: ExpiryInventoryPanelProps['facilities']
  value: string
  onChange: (facilityId: string) => void
}) {
  return (
    <div lang="en">
      <LabeledSelect
        id="expiry-facility-filter"
        label="Filter facility"
        value={params.value}
        options={buildFilterOptions(params.facilities)}
        onChange={params.onChange}
        className={FILTER_CLASS}
      />
    </div>
  )
}

export function ExpiryInventoryPanel(props: ExpiryInventoryPanelProps) {
  const [facilityFilter, setFacilityFilter] = useState(ALL_FACILITIES)
  const summary = buildWastageSummary(props)
  const filter = (
    <FacilityFilter
      facilities={props.facilities}
      value={facilityFilter}
      onChange={setFacilityFilter}
    />
  )
  return (
    <PanelCard
      id="expiry"
      title={props.title}
      intro={props.intro}
      spacingClass="mb-6"
      action={filter}
    >
      <WastageBanner summary={summary} />
      <ExpiryTable {...props} facilityFilter={facilityFilter} summary={summary} />
    </PanelCard>
  )
}
