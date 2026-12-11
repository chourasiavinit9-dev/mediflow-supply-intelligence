// Client shell orchestrating the hero, scenario demo, network grid, five feature sections, and main landmark.
'use client'

import type { DashboardSnapshot } from '@/lib/types'
import { UI_COPY } from './copy'
import { ExplainConsole } from './ExplainConsole'
import {
  ExpirySection,
  featureIntroFor,
  ProcurementSection,
  RedistributionSection,
  StockoutSection,
  type ShellState,
} from './FeatureSections'
import { HeaderBar } from './HeaderBar'
import { DemoScenarioPanel } from './DemoScenarioPanel'
import { HeroSection } from './HeroSection'
import { NetworkInventoryPanel } from './NetworkInventoryPanel'
import { useMediFlowState } from './useMediFlowState'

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

function ExplainSection({ state }: { state: ShellState }) {
  return (
    <ExplainConsole
      copy={UI_COPY[state.locale]}
      intro={featureIntroFor(state, 'ai')}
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

function HeroArea({ state }: { state: ShellState }) {
  return (
    <HeroSection
      copy={UI_COPY[state.locale]}
      locale={state.locale}
      snapshot={state.snapshot}
      isMutating={state.isMutating}
      pendingRole={state.pendingRole}
      firebaseReady={state.firebaseReady}
      onSwitchRole={state.switchRole}
      onSignInGoogle={state.signInGoogle}
    />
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

function DashboardSections({ state }: { state: ShellState }) {
  return (
    <>
      {state.errorMessage ? <ErrorBanner message={state.errorMessage} /> : null}
      <HeroArea state={state} />
      <DemoScenarioPanel
        snapshot={state.snapshot}
        isMutating={state.isMutating}
        isLoadingDemo={state.busyAction === 'demo'}
        onLoad={state.loadDemoScenario}
      />
      <NetworkInventoryPanel
        snapshot={state.snapshot}
        title={UI_COPY[state.locale].networkTitle}
        intro={UI_COPY[state.locale].networkIntro}
      />
      <StockoutSection state={state} />
      <ExpirySection state={state} />
      <RedistributionSection state={state} />
      <ProcurementSection state={state} />
      <ExplainSection state={state} />
    </>
  )
}

export function MediFlowShell(params: { initialSnapshot: DashboardSnapshot; hasCookie: boolean }) {
  const state = useMediFlowState(params.initialSnapshot, params.hasCookie)
  const motionClass = state.motionPaused ? 'motion-paused' : ''
  return (
    <div lang={state.locale} className={`mx-auto max-w-6xl px-4 py-6 sm:px-6 ${motionClass}`}>
      <ShellHeader state={state} />
      <main id="main-content" tabIndex={-1}>
        <DashboardSections state={state} />
      </main>
      <footer className="border-t border-black/10 pt-4 text-center text-xs font-semibold text-gray-700">
        MediFlow · Deterministic Supply Intelligence · Human Approval Required
      </footer>
    </div>
  )
}
