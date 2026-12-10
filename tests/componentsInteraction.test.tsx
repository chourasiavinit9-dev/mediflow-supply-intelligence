import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ExpiryInventoryPanel } from '@/components/mediflow/ExpiryInventoryPanel'
import { HeaderBar } from '@/components/mediflow/HeaderBar'
import { HeroSection } from '@/components/mediflow/HeroSection'
import { ProcurementAuditPanel } from '@/components/mediflow/ProcurementAuditPanel'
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
    expect(screen.getByText('Return or discount')).toBeInTheDocument()
    expect(screen.getByText('REJECTED')).toBeInTheDocument()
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
        proposals={dataset.proposals}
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
