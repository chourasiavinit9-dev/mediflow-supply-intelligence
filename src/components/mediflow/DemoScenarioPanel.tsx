// Home-screen worked example: seeded A/B/C stock table, plain-language findings, and one-click demo loader.
'use client'

import { Play } from 'lucide-react'
import type { DashboardSnapshot } from '@/lib/types'
import { DataTable, PanelCard } from './PanelPrimitives'
import {
  buildScenarioFindings,
  buildScenarioMatrix,
  type ScenarioFindings,
  type ScenarioMatrix,
} from './scenarioSummary'

interface DemoScenarioPanelProps {
  snapshot: DashboardSnapshot
  isMutating: boolean
  isLoadingDemo?: boolean
  onLoad: () => void
}

function StockTable({ matrix }: { matrix: ScenarioMatrix }) {
  return (
    <DataTable
      label="Demo scenario stock table"
      caption="Units on hand per facility and medicine in the worked example"
      columns={['Facility', ...matrix.medicines.map((medicine) => medicine.name)]}
      minWidthClass="min-w-[420px]"
    >
      {matrix.facilities.map((facility) => (
        <tr key={facility.id} className="border-t border-gray-100">
          <th scope="row" className="px-3 py-2.5 text-left text-xs font-bold text-gray-950">
            {facility.name}
          </th>
          {matrix.medicines.map((medicine) => (
            <td key={medicine.id} className="px-3 py-2.5 text-xs font-bold text-gray-900">
              {matrix.stockAt(facility.id, medicine.id) ?? '—'}
            </td>
          ))}
        </tr>
      ))}
    </DataTable>
  )
}

function FindingsList({ findings }: { findings: ScenarioFindings }) {
  const lines = [findings.stockout, findings.expiry, findings.transfer, ...findings.medicineLines]
  return (
    <ul aria-label="Scenario findings" className="mt-4 grid gap-2">
      {lines.flatMap((line) =>
        line === null
          ? []
          : [
              <li
                key={line}
                className="rounded-2xl bg-gray-50 px-4 py-2 text-xs font-semibold text-gray-950"
              >
                {line}
              </li>,
            ]
      )}
    </ul>
  )
}

function LoadButton(
  params: Pick<DemoScenarioPanelProps, 'isMutating' | 'isLoadingDemo' | 'onLoad'>
) {
  return (
    <button
      type="button"
      disabled={params.isMutating}
      onClick={params.onLoad}
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-gray-950 px-5 py-2 text-sm font-extrabold text-lime-300 hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-70"
    >
      <Play className="h-4 w-4" aria-hidden="true" />
      {params.isLoadingDemo ? 'Loading scenario...' : 'Load demo scenario'}
    </button>
  )
}

export function DemoScenarioPanel(props: DemoScenarioPanelProps) {
  return (
    <PanelCard
      id="scenario"
      lang="en"
      title="Worked example: Facilities A, B and C"
      spacingClass="mb-6"
      action={
        <LoadButton
          isMutating={props.isMutating}
          isLoadingDemo={props.isLoadingDemo}
          onLoad={props.onLoad}
        />
      }
    >
      <p className="mt-2 text-xs font-semibold text-gray-700">
        Simulated data only. Loading the scenario resets the demo data, signs in as the Regional
        Supply Manager, and explains the first shortage.
      </p>
      <StockTable matrix={buildScenarioMatrix(props.snapshot)} />
      <FindingsList findings={buildScenarioFindings(props.snapshot)} />
    </PanelCard>
  )
}
