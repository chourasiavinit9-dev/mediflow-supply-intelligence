// Reusable accessible labeled select field and table header row components.
'use client'

import type { ReactNode } from 'react'

export interface SelectOption {
  value: string
  label: string
}

export function ScrollableTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div tabIndex={0} role="region" aria-label={label} className="mt-4 overflow-x-auto rounded-xl">
      {children}
    </div>
  )
}

export function LabeledSelect(params: {
  id: string
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <div>
      <label htmlFor={params.id} className="block text-xs font-bold">
        {params.label}
      </label>
      <select
        id={params.id}
        value={params.value}
        onChange={(e) => params.onChange(e.target.value)}
        className={
          params.className ??
          'mt-1 min-h-[44px] w-full rounded-2xl bg-white px-3 text-sm font-semibold text-gray-950'
        }
      >
        {params.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  )
}

export function TableHeaderRow({ columns }: { columns: string[] }) {
  return (
    <thead>
      <tr className="border-b border-gray-200 text-left text-xs font-bold uppercase text-gray-600">
        {columns.map((col) => (
          <th key={col} scope="col" className="px-3 py-2">
            {col}
          </th>
        ))}
      </tr>
    </thead>
  )
}
