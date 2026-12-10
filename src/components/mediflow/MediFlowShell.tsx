// Client shell orchestrating dynamic panels, bilingual UI copy, and accessible main landmark.
'use client'

import dynamic from 'next/dynamic'
import type { DashboardSnapshot } from '@/lib/types'
import { UI_COPY, type UiCopy } from './copy'
import { ExplainConsole } from './ExplainConsole'
import { ExpiryInventoryPanel } from './ExpiryInventoryPanel'
import { HeaderBar } from './HeaderBar'
import { HeroSection } from './HeroSection'
import { ProcurementAuditPanel } from './ProcurementAuditPanel'
import { useMediFlowState } from './useMediFlowState'

type ShellState = ReturnType<typeof useMediFlowState>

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

function ErrorBanner({ message }: { message: string }) {
  return (
    <div
      role="alert"
      aria-label="Error notification"
      className="mb-4 rounded-2xl bg-rose-900 px-4 py-3 text-sm font-bold text-white"
    >
      {message}
    </div>
  )
}

function ExplainSection({ state, copy }: { state: ShellState; copy: UiCopy }) {
  return (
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
  )
}

function TopDashboardSections({ state }: { state: ShellState }) {
  const copy = UI_COPY[state.locale]
  return (
    <>
      {state.errorMessage ? <ErrorBanner message={state.errorMessage} /> : null}
      <HeroSection
        copy={copy}
        locale={state.locale}
        snapshot={state.snapshot}
        isMutating={state.isMutating}
        firebaseReady={state.firebaseReady}
        onSwitchRole={state.switchRole}
        onSignInGoogle={state.signInGoogle}
      />
      <ExplainSection state={state} copy={copy} />
    </>
  )
}

function PrimaryDataPanels({ state }: { state: ShellState }) {
  const copy = UI_COPY[state.locale]
  const inspect = (medicineId: string, facilityId: string) => {
    state.setSelectedMedicine(medicineId)
    state.setSelectedFacility(facilityId)
    void state.requestExplanation(medicineId, facilityId)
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

function ActionDataPanels({ state }: { state: ShellState }) {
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

function ShellHeader({ state }: { state: ShellState }) {
  return (
    <HeaderBar
      copy={UI_COPY[state.locale]}
      locale={state.locale}
      onLocaleChange={state.setLocale}
      motionPaused={state.motionPaused}
      onToggleMotion={() => state.setMotionPaused((paused) => !paused)}
    />
  )
}

export function MediFlowShell(params: { initialSnapshot: DashboardSnapshot; hasCookie: boolean }) {
  const state = useMediFlowState(params.initialSnapshot, params.hasCookie)
  const motionClass = state.motionPaused ? 'motion-paused' : ''
  return (
    <div lang={state.locale} className={`mx-auto max-w-6xl px-4 py-6 sm:px-6 ${motionClass}`}>
      <ShellHeader state={state} />
      <main id="main-content" tabIndex={-1}>
        <TopDashboardSections state={state} />
        <PrimaryDataPanels state={state} />
        <ActionDataPanels state={state} />
      </main>
      <footer className="border-t border-black/10 pt-4 text-center text-xs font-semibold text-gray-700">
        MediFlow · Deterministic Supply Intelligence · Human Approval Required
      </footer>
    </div>
  )
}
