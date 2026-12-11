// The four data-driven feature sections (stockout, expiry, redistribution, procurement) wired to shell state.
'use client'

import dynamic from 'next/dynamic'
import { FEATURE_COPY, type FeatureKey } from './featureCopy'
import { FeatureIntro } from './FeatureIntro'
import { buildFeatureStats } from './featureStats'
import { UI_COPY } from './copy'
import { ExpiryInventoryPanel } from './ExpiryInventoryPanel'
import { ProcurementAuditPanel } from './ProcurementAuditPanel'
import type { useMediFlowState } from './useMediFlowState'

export type ShellState = ReturnType<typeof useMediFlowState>

const FEATURE_ORDER: FeatureKey[] = ['stockout', 'expiry', 'redistribution', 'procurement', 'ai']

function PanelLoading({ label }: { label: string }) {
  return (
    <p role="status" className="mb-6 rounded-3xl bg-white p-6 text-sm font-semibold">
      {label}
    </p>
  )
}

const RiskHeatmapPanel = dynamic(() => import('./RiskHeatmapPanel'), {
  loading: () => <PanelLoading label="Loading risk heatmap..." />,
})

const ProposalsPanel = dynamic(() => import('./ProposalsPanel'), {
  loading: () => <PanelLoading label="Loading transfer proposals..." />,
})

export function featureIntroFor(state: ShellState, key: FeatureKey) {
  const bundle = FEATURE_COPY[state.locale]
  const text = bundle.features[key](buildFeatureStats(state.snapshot))
  const badge = bundle.badge(FEATURE_ORDER.indexOf(key) + 1)
  return <FeatureIntro badge={badge} problemLabel={bundle.problemLabel} text={text} />
}

export function StockoutSection({ state }: { state: ShellState }) {
  const inspect = (medicineId: string, facilityId: string) => {
    state.setSelectedMedicine(medicineId)
    state.setSelectedFacility(facilityId)
    void state.requestExplanation(medicineId, facilityId)
  }
  return (
    <RiskHeatmapPanel
      title={UI_COPY[state.locale].heatmapTitle}
      intro={featureIntroFor(state, 'stockout')}
      facilities={state.snapshot.facilities}
      medicines={state.snapshot.medicines}
      forecasts={state.snapshot.forecasts}
      onInspect={inspect}
    />
  )
}

export function ExpirySection({ state }: { state: ShellState }) {
  return (
    <ExpiryInventoryPanel
      title={UI_COPY[state.locale].expiryTitle}
      intro={featureIntroFor(state, 'expiry')}
      facilities={state.snapshot.facilities}
      medicines={state.snapshot.medicines}
      assessments={state.snapshot.expiryAssessments}
      proposals={state.snapshot.proposals}
    />
  )
}

export function RedistributionSection({ state }: { state: ShellState }) {
  const { snapshot } = state
  return (
    <ProposalsPanel
      title={UI_COPY[state.locale].proposalsTitle}
      intro={featureIntroFor(state, 'redistribution')}
      blocked={snapshot.blockedTransfers}
      actorRole={snapshot.actor.role}
      actorFacilityId={snapshot.actor.facilityId}
      proposalNotice={state.proposalNotice}
      facilities={snapshot.facilities}
      medicines={snapshot.medicines}
      proposals={snapshot.proposals}
      assessments={snapshot.expiryAssessments}
      isMutating={state.isMutating}
      busyAction={state.busyAction}
      onDecide={state.decideProposal}
      onCreate={state.createProposal}
    />
  )
}

export function ProcurementSection({ state }: { state: ShellState }) {
  const { snapshot } = state
  const copy = UI_COPY[state.locale]
  return (
    <ProcurementAuditPanel
      procurementTitle={copy.procurementTitle}
      procurementIntro={featureIntroFor(state, 'procurement')}
      auditTitle={copy.auditTitle}
      facilities={snapshot.facilities}
      medicines={snapshot.medicines}
      procurementPlan={snapshot.procurementPlan}
      auditLogs={snapshot.auditLogs}
    />
  )
}
