// Client shell orchestrating dynamic panels, bilingual UI copy, and accessible main landmark.
'use client'

import dynamic from 'next/dynamic'
import type { DashboardSnapshot } from '@/lib/types'
import { UI_COPY } from './copy'
import { ExplainConsole } from './ExplainConsole'
import { ExpiryInventoryPanel } from './ExpiryInventoryPanel'
import { HeaderBar } from './HeaderBar'
import { HeroSection } from './HeroSection'
import { ProcurementAuditPanel } from './ProcurementAuditPanel'
import { useMediFlowState } from './useMediFlowState'

const RiskHeatmapPanel = dynamic(() => import('./RiskHeatmapPanel'), {
  loading: () => (
    <p role="status" className="mb-6 rounded-3xl bg-white p-6 text-sm font-semibold">
      Loading risk heatmap...
    </p>
  ),
})

const ProposalsPanel = dynamic(() => import('./ProposalsPanel'), {
  loading: () => (
    <p role="status" className="mb-6 rounded-3xl bg-white p-6 text-sm font-semibold">
      Loading transfer proposals...
    </p>
  ),
})

function TopDashboardSections({ state }: { state: ReturnType<typeof useMediFlowState> }) {
  const copy = UI_COPY[state.locale]
  return (
    <>
      {state.errorMessage ? (
        <div
          role="alert"
          aria-label="Error notification"
          className="mb-4 rounded-2xl bg-rose-900 px-4 py-3 text-sm font-bold text-white"
        >
          {state.errorMessage}
        </div>
      ) : null}
      <HeroSection
        copy={copy}
        locale={state.locale}
        snapshot={state.snapshot}
        isMutating={state.isMutating}
        firebaseReady={state.firebaseReady}
        onSwitchRole={state.switchRole}
        onSignInGoogle={state.signInGoogle}
      />
      <ExplainConsole
        copy={copy}
        facilities={state.snapshot.facilities}
        medicines={state.snapshot.medicines}
        selectedFacility={state.selectedFacility}
        selectedMedicine={state.selectedMedicine}
        focusQuestion={state.focusQuestion}
        isLoadingAi={state.isLoadingAi}
        explanation={state.explanation}
        onSelectFacility={state.setSelectedFacility}
        onSelectMedicine={state.setSelectedMedicine}
        onChangeQuestion={state.setFocusQuestion}
        onExplain={state.requestExplanation}
      />
    </>
  )
}

function PrimaryDataPanels({ state }: { state: ReturnType<typeof useMediFlowState> }) {
  const copy = UI_COPY[state.locale]
  const inspect = (m: string, f: string) => {
    state.setSelectedMedicine(m)
    state.setSelectedFacility(f)
    void state.requestExplanation(m, f)
  }
  return (
    <>
      <RiskHeatmapPanel
        title={copy.heatmapTitle}
        facilities={state.snapshot.facilities}
        medicines={state.snapshot.medicines}
        forecasts={state.snapshot.forecasts}
        onInspect={inspect}
      />
      <ExpiryInventoryPanel
        title={copy.expiryTitle}
        facilities={state.snapshot.facilities}
        medicines={state.snapshot.medicines}
        assessments={state.snapshot.expiryAssessments}
      />
    </>
  )
}

function ActionDataPanels({ state }: { state: ReturnType<typeof useMediFlowState> }) {
  const copy = UI_COPY[state.locale]
  return (
    <>
      <ProposalsPanel
        title={copy.proposalsTitle}
        actorRole={state.snapshot.actor.role}
        facilities={state.snapshot.facilities}
        medicines={state.snapshot.medicines}
        proposals={state.snapshot.proposals}
        isMutating={state.isMutating}
        onDecide={state.decideProposal}
        onCreate={state.createProposal}
      />
      <ProcurementAuditPanel
        procurementTitle={copy.procurementTitle}
        auditTitle={copy.auditTitle}
        facilities={state.snapshot.facilities}
        medicines={state.snapshot.medicines}
        procurementPlan={state.snapshot.procurementPlan}
        auditLogs={state.snapshot.auditLogs}
      />
    </>
  )
}

function DataPanels({ state }: { state: ReturnType<typeof useMediFlowState> }) {
  return (
    <>
      <PrimaryDataPanels state={state} />
      <ActionDataPanels state={state} />
    </>
  )
}

export function MediFlowShell({
  initialSnapshot,
  hasCookie,
}: {
  initialSnapshot: DashboardSnapshot
  hasCookie: boolean
}) {
  const state = useMediFlowState(initialSnapshot, hasCookie)
  const copy = UI_COPY[state.locale]
  return (
    <div
      className={`mx-auto max-w-6xl px-4 py-6 sm:px-6 ${state.motionPaused ? 'motion-paused' : ''}`}
    >
      <HeaderBar
        copy={copy}
        locale={state.locale}
        onLocaleChange={state.setLocale}
        motionPaused={state.motionPaused}
        onToggleMotion={() => state.setMotionPaused((v) => !v)}
      />
      <main id="main-content" tabIndex={-1}>
        <TopDashboardSections state={state} />
        <DataPanels state={state} />
      </main>
      <footer className="border-t border-black/10 pt-4 text-center text-xs font-semibold text-gray-700">
        MediFlow · Deterministic Supply Intelligence · Human Approval Required
      </footer>
    </div>
  )
}
