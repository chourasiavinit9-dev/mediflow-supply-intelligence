// Facility inventory filter and FEFO batch expiry risk intelligence panel.
'use client'

import { useState, type ReactNode } from 'react'
import type { BatchExpiryAssessment, Facility, Medicine } from '@/lib/types'
import { ExpiryActionBadge } from './badges'
import { LabeledSelect, type SelectOption } from './FormFields'
import { buildNameLookup, nameOf } from './nameLookup'
import { DataTable, PanelCard } from './PanelPrimitives'

interface ExpiryInventoryPanelProps {
  title: string
  intro?: ReactNode
  facilities: Facility[]
  medicines: Medicine[]
  assessments: BatchExpiryAssessment[]
}

const EXPIRY_COLS = [
  'Batch',
  'Facility',
  'Medicine',
  'Units',
  'Expiry',
  'Used before expiry',
  'At-risk',
  'Action',
]
const ALL_FACILITIES = 'ALL'
const CELL = 'px-3 py-2.5 text-xs'
const FILTER_CLASS =
  'mt-1 min-h-[44px] rounded-full border border-gray-300 bg-white px-4 text-xs font-bold text-gray-950'

interface ExpiryRowProps {
  item: BatchExpiryAssessment
  facilityName: string
  medicineName: string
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

function ExpiryTable(props: ExpiryInventoryPanelProps & { facilityFilter: string }) {
  const names = buildNameLookup(props.facilities, props.medicines)
  return (
    <DataTable
      label="Batch expiry table"
      caption="FEFO batch expiry risk and recommended actions"
      columns={EXPIRY_COLS}
      minWidthClass="min-w-[720px]"
    >
      {selectVisibleBatches(props.assessments, props.facilityFilter).map((item) => (
        <ExpiryRow
          key={item.batchId}
          item={item}
          facilityName={nameOf(names.facilities, item.facilityId)}
          medicineName={nameOf(names.medicines, item.medicineId)}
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
      <ExpiryTable {...props} facilityFilter={facilityFilter} />
    </PanelCard>
  )
}
