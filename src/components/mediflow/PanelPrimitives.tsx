// Shared dashboard panel shell and accessible data table (caption, scoped headers, scroll region, English lang).
'use client'

import type { ReactNode } from 'react'

function ScrollableTable({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div tabIndex={0} role="region" aria-label={label} className="mt-4 overflow-x-auto rounded-xl">
      {children}
    </div>
  )
}

function TableHeaderRow({ columns }: { columns: string[] }) {
  return (
    <thead>
      <tr className="border-b border-gray-200 text-left text-xs font-bold uppercase text-gray-600">
        {columns.map((column) => (
          <th key={column} scope="col" className="px-3 py-2">
            {column}
          </th>
        ))}
      </tr>
    </thead>
  )
}

export function DataTable(params: {
  label: string
  caption: string
  columns: string[]
  minWidthClass: string
  children: ReactNode
}) {
  return (
    <ScrollableTable label={params.label}>
      <table lang="en" className={`w-full ${params.minWidthClass} border-collapse`}>
        <caption className="sr-only">{params.caption}</caption>
        <TableHeaderRow columns={params.columns} />
        <tbody>{params.children}</tbody>
      </table>
    </ScrollableTable>
  )
}

interface PanelCardProps {
  id: string
  title: string
  spacingClass: string
  action?: ReactNode
  intro?: ReactNode
  /** Set to "en" when the whole card is English-only, so it is announced correctly inside the Hindi view. */
  lang?: string
  children: ReactNode
}

export function PanelCard(params: PanelCardProps) {
  return (
    <section
      id={params.id}
      lang={params.lang}
      aria-label={params.title}
      className={`${params.spacingClass} rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold text-gray-950">{params.title}</h2>
        {params.action}
      </div>
      {params.intro}
      {params.children}
    </section>
  )
}
