import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExplainConsole } from '@/components/mediflow/ExplainConsole'
import { ExpiryInventoryPanel } from '@/components/mediflow/ExpiryInventoryPanel'
import { HeaderBar } from '@/components/mediflow/HeaderBar'
import { HeroSection } from '@/components/mediflow/HeroSection'
import { ProcurementAuditPanel } from '@/components/mediflow/ProcurementAuditPanel'
import ProposalsPanel from '@/components/mediflow/ProposalsPanel'
import { ExpiryActionBadge, ProposalStatusBadge, RiskBadge } from '@/components/mediflow/badges'
import { UI_COPY } from '@/components/mediflow/copy'
import { buildDemoActor } from '@/lib/auth/session'
import { SECURITY_LIMITS } from '@/lib/constants'
import { buildSeededDataset } from '@/lib/data/seedDataset'
import { runDeterministicEngine } from '@/lib/engine/networkEngine'
import { buildProcurementPlan } from '@/lib/engine/procurementPlanner'
import type { DashboardSnapshot, RiskLevel } from '@/lib/types'

const dataset = buildSeededDataset()
const engine = runDeterministicEngine(dataset)
const procurementPlan = buildProcurementPlan({
  forecasts: engine.forecasts,
  medicines: dataset.medicines,
  proposals: dataset.proposals,
  referenceDate: '2026-12-10',
})

function snapshotFor(role: 'PHARMACIST' | 'APPROVER'): DashboardSnapshot {
  return {
    actor: buildDemoActor(role),
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    batches: dataset.batches,
    forecasts: engine.forecasts,
    expiryAssessments: engine.expiryAssessments,
    proposals: dataset.proposals,
    procurementPlan,
    blockedTransfers: engine.transfers.blocked,
    auditLogs: dataset.auditLogs,
    stateHash: engine.stateHash,
  }
}

describe('status badges never rely on colour alone', () => {
  it.each(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as RiskLevel[])(
    'risk %s shows text and a decorative icon',
    (level) => {
      const { container } = render(<RiskBadge level={level} />)
      expect(screen.getByText(level)).toBeInTheDocument()
      expect(container.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    }
  )

  it('expiry and proposal badges spell out their state in text', () => {
    render(
      <>
        <ExpiryActionBadge action="DISCOUNT_OR_RETURN" />
        <ProposalStatusBadge status="REJECTED" />
      </>
    )
    expect(screen.getByText('DISCOUNT OR RETURN')).toBeInTheDocument()
    expect(screen.getByText('REJECTED')).toBeInTheDocument()
  })
})

describe('ProposalsPanel interactions', () => {
  const baseProps = {
    title: 'Proposals',
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    proposals: dataset.proposals.slice(0, 1),
    blocked: [],
    assessments: [],
    isMutating: false,
  }

  it('sends the typed approval note with the chosen decision', () => {
    const onDecide = vi.fn()
    render(
      <ProposalsPanel {...baseProps} actorRole="APPROVER" onDecide={onDecide} onCreate={vi.fn()} />
    )
    const proposalId = baseProps.proposals[0]!.id
    fireEvent.change(screen.getByLabelText(`Approval note for ${proposalId}`), {
      target: { value: 'Cold chain verified' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(onDecide).toHaveBeenCalledWith(proposalId, 'REJECTED', 'Cold chain verified')
  })

  it('disables decisions while a request is in flight and hides them for decided proposals', () => {
    const { rerender } = render(
      <ProposalsPanel
        {...baseProps}
        isMutating
        actorRole="APPROVER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
    const decided = [{ ...baseProps.proposals[0]!, status: 'APPROVED' as const }]
    rerender(
      <ProposalsPanel
        {...baseProps}
        proposals={decided}
        actorRole="APPROVER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('submits the default Facility B to Facility A request for Medicine X', () => {
    const onCreate = vi.fn()
    render(
      <ProposalsPanel
        {...baseProps}
        actorRole="PHARMACIST"
        onDecide={vi.fn()}
        onCreate={onCreate}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Request Transfer' }))
    expect(onCreate).toHaveBeenCalledWith({
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
    })
  })

  it('shows every constraint check as pass or fail text with an icon', () => {
    render(
      <ProposalsPanel
        {...baseProps}
        actorRole="SUPPLY_MANAGER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    const proposalId = baseProps.proposals[0]!.id
    const checklist = screen.getByRole('list', { name: `Constraint checks for ${proposalId}` })
    const checks = within(checklist).getAllByRole('listitem')
    expect(checks).toHaveLength(6)
    expect(checks[0]).toHaveTextContent('PASS · Donor batch stock:')
  })
})

describe('ExplainConsole interactions', () => {
  const baseProps = {
    copy: UI_COPY.en,
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    selectedFacility: 'FAC-A',
    selectedMedicine: 'MED-X',
    focusQuestion: 'Why now?',
    explanation: null,
  }

  it('announces loading in the live region and disables the action button', () => {
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent(UI_COPY.en.explaining)
    expect(screen.getByRole('button', { name: UI_COPY.en.explaining })).toBeDisabled()
  })

  it('requests an explanation for the selected pair and question', () => {
    const onExplain = vi.fn()
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi={false}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={onExplain}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: UI_COPY.en.explainButton }))
    expect(onExplain).toHaveBeenCalledWith('MED-X', 'FAC-A', 'Why now?')
    expect(screen.getByLabelText(/Optional question/)).toHaveAttribute(
      'maxLength',
      String(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS)
    )
  })

  it('applies a scenario preset to all three inputs and explains it', () => {
    const handlers = {
      onSelectFacility: vi.fn(),
      onSelectMedicine: vi.fn(),
      onChangeQuestion: vi.fn(),
      onExplain: vi.fn(),
    }
    render(<ExplainConsole {...baseProps} isLoadingAi={false} {...handlers} />)
    fireEvent.click(screen.getByRole('button', { name: /Fac B · Med Y/ }))
    expect(handlers.onSelectFacility).toHaveBeenCalledWith('FAC-B')
    expect(handlers.onSelectMedicine).toHaveBeenCalledWith('MED-Y')
    expect(handlers.onExplain).toHaveBeenCalledWith(
      'MED-Y',
      'FAC-B',
      expect.stringContaining('Facility A')
    )
  })

  it('marks cached Gemini answers and labels the model', () => {
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi={false}
        explanation={{
          source: 'gemini',
          model: 'gemini-3.5-flash',
          cached: true,
          summary: 'Facility A is short.',
          whyShortage: 'Demand exceeds stock.',
          affectedFacilities: ['FAC-A'],
          recommendedActions: ['Transfer from B.'],
          expectedEffect: 'Cover rises to 22.5 days after the transfer.',
          generatedAt: '2026-12-10T00:00:00.000Z',
        }}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent('Gemini (gemini-3.5-flash)')
    expect(screen.getByRole('status')).toHaveTextContent('Cache hit')
  })
})

describe('HeaderBar and HeroSection controls', () => {
  it('exposes language and motion state through aria-pressed and switches locale', () => {
    const onLocaleChange = vi.fn()
    const onToggleMotion = vi.fn()
    render(
      <HeaderBar
        copy={UI_COPY.en}
        locale="en"
        onLocaleChange={onLocaleChange}
        motionPaused
        onToggleMotion={onToggleMotion}
      />
    )
    expect(screen.getByRole('button', { name: 'EN' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'हिन्दी' }))
    expect(onLocaleChange).toHaveBeenCalledWith('hi')
    fireEvent.click(screen.getByRole('button', { name: UI_COPY.en.resumeMotion }))
    expect(onToggleMotion).toHaveBeenCalledOnce()
    expect(screen.getByRole('navigation', { name: 'Section navigation' })).toBeInTheDocument()
  })

  it('marks the active role, switches roles, and offers Google sign-in only when configured', () => {
    const onSwitchRole = vi.fn()
    const props = {
      copy: UI_COPY.en,
      locale: 'en' as const,
      snapshot: snapshotFor('APPROVER'),
      isMutating: false,
      onSwitchRole,
      onSignInGoogle: vi.fn(),
    }
    const { rerender } = render(<HeroSection {...props} firebaseReady={false} />)
    expect(screen.getByRole('button', { name: /Authorised Approver/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
    fireEvent.click(screen.getByRole('button', { name: /Hospital Pharmacist/ }))
    expect(onSwitchRole).toHaveBeenCalledWith('PHARMACIST')
    expect(screen.queryByRole('button', { name: 'Google Sign-In' })).not.toBeInTheDocument()
    rerender(<HeroSection {...props} firebaseReady />)
    expect(screen.getByRole('button', { name: 'Google Sign-In' })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('not medical advice')
  })

  it('renders the disclaimer in Hindi when the locale changes', () => {
    render(
      <HeroSection
        copy={UI_COPY.hi}
        locale="hi"
        snapshot={snapshotFor('PHARMACIST')}
        isMutating={false}
        firebaseReady={false}
        onSwitchRole={vi.fn()}
        onSignInGoogle={vi.fn()}
      />
    )
    expect(screen.getByRole('note')).toHaveTextContent('चिकित्सीय सलाह नहीं')
  })
})

describe('data tables', () => {
  it('filters expiry batches by facility and keeps captions and column scopes', () => {
    render(
      <ExpiryInventoryPanel
        title="Expiry"
        facilities={dataset.facilities}
        medicines={dataset.medicines}
        assessments={engine.expiryAssessments}
      />
    )
    expect(screen.getByRole('table')).toHaveAccessibleName(/FEFO batch expiry/)
    const before = screen.getAllByRole('row').length
    fireEvent.change(screen.getByLabelText('Filter facility'), { target: { value: 'FAC-B' } })
    const after = screen.getAllByRole('row')
    expect(after.length).toBeLessThan(before)
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('scope', 'col')
    expect(
      screen.getAllByRole('rowheader').every((cell) => cell.textContent?.includes('LOT'))
    ).toBe(true)
  })

  it('shows procurement strategy as text and caps the audit table rows', () => {
    const manyLogs = Array.from(
      { length: SECURITY_LIMITS.AUDIT_LOG_TABLE_ROWS + 5 },
      (_, index) => ({
        ...dataset.auditLogs[0]!,
        id: `AUD-${index}`,
      })
    )
    render(
      <ProcurementAuditPanel
        procurementTitle="Procurement"
        auditTitle="Audit"
        facilities={dataset.facilities}
        medicines={dataset.medicines}
        procurementPlan={procurementPlan}
        auditLogs={manyLogs}
      />
    )
    expect(screen.getAllByText(/Transfer first|Supplier order/).length).toBeGreaterThan(0)
    const auditTable = screen.getByRole('table', { name: /Append-only audit log/ })
    expect(within(auditTable).getAllByRole('row')).toHaveLength(
      SECURITY_LIMITS.AUDIT_LOG_TABLE_ROWS + 1
    )
  })
})
