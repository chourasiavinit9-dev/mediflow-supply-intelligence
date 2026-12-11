// Uses @testing-library/react backed by react-dom to verify ARIA roles and landmarks.
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExplainConsole } from '@/components/mediflow/ExplainConsole'
import { HeroSection } from '@/components/mediflow/HeroSection'
import ProposalsPanel from '@/components/mediflow/ProposalsPanel'
import RiskHeatmapPanel from '@/components/mediflow/RiskHeatmapPanel'
import { UI_COPY } from '@/components/mediflow/copy'
import { buildDemoActor } from '@/lib/auth/session'
import { buildSeededDataset } from '@/lib/data/seedDataset'
import type { DashboardSnapshot } from '@/lib/types'
import { buildForecast } from './fixtures'

function makeSnapshot(role: 'PHARMACIST' | 'SUPPLY_MANAGER' | 'APPROVER'): DashboardSnapshot {
  const data = buildSeededDataset()
  return {
    actor: buildDemoActor(role),
    facilities: data.facilities,
    medicines: data.medicines,
    batches: data.batches,
    forecasts: [
      {
        facilityId: 'FAC-A',
        medicineId: 'MED-X',
        currentStock: 5,
        averageDailyDemand: 1.25,
        ewmaDailyDemand: 1.25,
        effectiveDailyDemand: 1.25,
        weekdayFactor: 1,
        daysOfCover: 4,
        predictedStockoutDate: '2026-12-14',
        riskLevel: 'CRITICAL',
        recentDailyUnits: [1, 1.5, 1.25],
      },
    ],
    expiryAssessments: [],
    proposals: data.proposals,
    procurementPlan: [],
    blockedTransfers: [],
    auditLogs: data.auditLogs,
    stateHash: 'test-hash',
  }
}

describe('MediFlow accessible UI components', () => {
  it('renders hero landmark, role buttons, and simulated data disclaimer', () => {
    const snap = makeSnapshot('SUPPLY_MANAGER')
    render(
      <HeroSection
        copy={UI_COPY.en}
        locale="en"
        snapshot={snap}
        isMutating={false}
        firebaseReady={false}
        onSwitchRole={vi.fn()}
        onSignInGoogle={vi.fn()}
      />
    )
    expect(screen.getByRole('heading', { level: 1, name: 'MediFlow' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent(/Decision support only/i)
    expect(screen.getByRole('button', { name: /Authorised Approver/i })).toBeInTheDocument()
    expect(screen.getByText(/1 critical shortage · \d+ proposed transfers/)).toBeInTheDocument()
    expect(screen.queryByText(/pending proposals/i)).not.toBeInTheDocument()
  })

  it('uses singular nouns in overview when single counts occur', () => {
    const snap = makeSnapshot('PHARMACIST')
    snap.facilities = snap.facilities.slice(0, 1)
    snap.medicines = snap.medicines.slice(0, 1)
    snap.proposals = snap.proposals.slice(0, 1)
    render(
      <HeroSection
        copy={UI_COPY.en}
        locale="en"
        snapshot={snap}
        isMutating={false}
        firebaseReady={false}
        onSwitchRole={vi.fn()}
        onSignInGoogle={vi.fn()}
      />
    )
    expect(screen.getByText('1 critical shortage · 1 proposed transfer')).toBeInTheDocument()
    expect(screen.getByText('1 facility')).toBeInTheDocument()
    expect(screen.getByText('1 medicine')).toBeInTheDocument()
  })

  it('announces AI explanation output via polite live status region', () => {
    const snap = makeSnapshot('SUPPLY_MANAGER')
    render(
      <ExplainConsole
        copy={UI_COPY.en}
        facilities={snap.facilities}
        medicines={snap.medicines}
        selectedFacility="FAC-A"
        selectedMedicine="MED-X"
        focusQuestion=""
        isLoadingAi={false}
        explanation={{
          source: 'rule-based',
          model: 'deterministic-fallback',
          cached: false,
          summary: 'Facility A holds 5 units of Medicine X.',
          whyShortage: 'Daily demand exceeds cover.',
          affectedFacilities: ['FAC-A', 'FAC-B'],
          recommendedActions: ['Approve transfer from Facility B.'],
          expectedEffect: 'Cover rises to 22.5 days after the transfer.',
          generatedAt: '2026-12-10T08:00:00.000Z',
        }}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    const statusRegion = screen.getByRole('status')
    expect(statusRegion).toHaveAttribute('aria-live', 'polite')
    expect(statusRegion).toHaveAttribute('aria-atomic', 'true')
    expect(statusRegion).toHaveTextContent('Rule-based fallback')
  })

  it('exposes approve/reject buttons only for Authorised Approver role', () => {
    const snap = makeSnapshot('APPROVER')
    const { rerender } = render(
      <ProposalsPanel
        title="Proposals"
        actorRole="APPROVER"
        facilities={snap.facilities}
        medicines={snap.medicines}
        proposals={snap.proposals.slice(0, 1)}
        blocked={snap.blockedTransfers}
        assessments={snap.expiryAssessments}
        isMutating={false}
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()

    rerender(
      <ProposalsPanel
        title="Proposals"
        actorRole="PHARMACIST"
        facilities={snap.facilities}
        medicines={snap.medicines}
        proposals={snap.proposals.slice(0, 1)}
        blocked={snap.blockedTransfers}
        assessments={snap.expiryAssessments}
        isMutating={false}
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Request Transfer' })).toBeInTheDocument()
  })

  it('renders semantic risk heatmap table with caption and status badges', () => {
    const snap = makeSnapshot('SUPPLY_MANAGER')
    render(
      <RiskHeatmapPanel
        title="Network Stockout Risk Heatmap"
        facilities={snap.facilities}
        medicines={snap.medicines}
        forecasts={snap.forecasts}
        onInspect={vi.fn()}
      />
    )
    expect(screen.getByRole('table', { name: /Predicted stockout dates/ })).toBeInTheDocument()
    expect(screen.getAllByText('CRITICAL').length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: /Risk mix:/i })).toBeInTheDocument()
  })

  it('lists alerts soonest first and a 14-day timeline for pairs that run out', () => {
    const snap = makeSnapshot('SUPPLY_MANAGER')
    snap.forecasts = [
      buildForecast({
        facilityId: 'FAC-C',
        medicineId: 'MED-Y',
        daysOfCover: 7.8,
        riskLevel: 'HIGH',
        currentStock: 15,
      }),
      ...snap.forecasts,
      buildForecast({
        facilityId: 'FAC-B',
        medicineId: 'MED-Y',
        daysOfCover: 4.7,
        riskLevel: 'CRITICAL',
        currentStock: 10,
      }),
    ]
    render(
      <RiskHeatmapPanel
        title="Network Stockout Risk Heatmap"
        facilities={snap.facilities}
        medicines={snap.medicines}
        forecasts={snap.forecasts}
        onInspect={vi.fn()}
      />
    )
    const alerts = within(screen.getByRole('list', { name: /Stockout alerts, soonest first/ }))
    const days = alerts
      .getAllByRole('listitem')
      .map((item) => Number(/runs out in ([\d.]+) days/.exec(item.textContent ?? '')?.[1]))
    expect(days.length).toBeGreaterThan(1)
    expect(days).toEqual([...days].sort((a, b) => a - b))
    const timeline = screen.getByRole('table', { name: /Projected units on hand/ })
    expect(within(timeline).getAllByRole('columnheader')).toHaveLength(15)
    expect(within(timeline).getAllByText('OUT').length).toBeGreaterThan(0)
  })
})
