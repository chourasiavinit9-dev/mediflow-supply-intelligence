// Facility inventory filter and FEFO batch expiry risk intelligence panel.
'use client'

import { useState } from 'react'
import type { BatchExpiryAssessment, Facility, Medicine } from '@/lib/types'
import { ExpiryActionBadge } from './badges'
import { LabeledSelect, ScrollableTable, TableHeaderRow } from './FormFields'

interface ExpiryInventoryPanelProps {
  title: string
  facilities: Facility[]
  medicines: Medicine[]
  assessments: BatchExpiryAssessment[]
}

const EXPIRY_COLS = ['Batch', 'Facility', 'Medicine', 'Units', 'Expiry', 'At-risk', 'Action']

function ExpiryRow({
  item,
  facilityName,
  medicineName,
}: {
  item: BatchExpiryAssessment
  facilityName: string
  medicineName: string
}) {
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className="px-3 py-2.5 text-left text-xs font-bold text-gray-950">
        {item.lotNumber}
      </th>
      <td className="px-3 py-2.5 text-xs text-gray-800">{facilityName}</td>
      <td className="px-3 py-2.5 text-xs font-semibold text-gray-900">{medicineName}</td>
      <td className="px-3 py-2.5 text-xs font-bold text-gray-950">{item.quantity}</td>
      <td className="px-3 py-2.5 text-xs text-gray-700">
        {item.expiryDate} ({item.daysToExpiry}d)
      </td>
      <td className="px-3 py-2.5 text-xs font-bold text-rose-900">{item.atRiskUnits}</td>
      <td className="px-3 py-2.5">
        <ExpiryActionBadge action={item.action} />
      </td>
    </tr>
  )
}

function ExpiryTable(params: {
  visible: BatchExpiryAssessment[]
  facMap: Map<string, string>
  medMap: Map<string, string>
}) {
  return (
    <ScrollableTable label="Batch expiry table">
      <table className="w-full min-w-[640px] border-collapse">
        <caption className="sr-only">FEFO batch expiry risk and recommended actions</caption>
        <TableHeaderRow columns={EXPIRY_COLS} />
        <tbody>
          {params.visible.map((item) => (
            <ExpiryRow
              key={item.batchId}
              item={item}
              facilityName={params.facMap.get(item.facilityId) ?? item.facilityId}
              medicineName={params.medMap.get(item.medicineId) ?? item.medicineId}
            />
          ))}
        </tbody>
      </table>
    </ScrollableTable>
  )
}

export function ExpiryInventoryPanel(props: ExpiryInventoryPanelProps) {
  const [facilityFilter, setFacilityFilter] = useState('ALL')
  const facMap = new Map(props.facilities.map((f) => [f.id, f.name]))
  const medMap = new Map(props.medicines.map((m) => [m.id, m.name]))
  const visible = props.assessments
    .filter((a) => facilityFilter === 'ALL' || a.facilityId === facilityFilter)
    .sort((a, b) => b.atRiskUnits - a.atRiskUnits || a.daysToExpiry - b.daysToExpiry)
  const filterOptions = [
    { value: 'ALL', label: 'All visible facilities' },
    ...props.facilities.map((f) => ({ value: f.id, label: f.name })),
  ]
  return (
    <section
      id="expiry"
      aria-label={props.title}
      className="mb-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold text-gray-950">{props.title}</h2>
        <LabeledSelect
          id="expiry-facility-filter"
          label="Filter facility"
          value={facilityFilter}
          options={filterOptions}
          onChange={setFacilityFilter}
          className="mt-1 min-h-[44px] rounded-full border border-gray-300 bg-white px-4 text-xs font-bold text-gray-950"
        />
      </div>
      <ExpiryTable visible={visible} facMap={facMap} medMap={medMap} />
    </section>
  )
}
