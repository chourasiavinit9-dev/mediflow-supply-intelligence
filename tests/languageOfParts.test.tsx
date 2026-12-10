// WCAG 3.1.2: English-only parts carry lang="en" so they are announced correctly inside the Hindi view.
import { render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { ConstraintChecklist } from '@/components/mediflow/ConstraintChecklist'
import { DemoScenarioPanel } from '@/components/mediflow/DemoScenarioPanel'
import { RiskBadge } from '@/components/mediflow/badges'
import { buildDemoActor } from '@/lib/auth/session'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { getDashboardSnapshot } from '@/lib/services/supplyService'
import type { DashboardSnapshot } from '@/lib/types'

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

let snapshot: DashboardSnapshot

beforeAll(async () => {
  resetMemoryStore()
  snapshot = await getDashboardSnapshot(buildDemoActor('SUPPLY_MANAGER'))
})

function renderInsideHindiView(element: React.ReactElement) {
  return render(<div lang="hi">{element}</div>)
}

describe('language of parts inside the Hindi view', () => {
  it('marks the worked-example card and its stock table as English', () => {
    renderInsideHindiView(
      <DemoScenarioPanel snapshot={snapshot} isMutating={false} onLoad={vi.fn()} />
    )
    const card = screen.getByRole('region', { name: 'Worked example: Facilities A, B and C' })
    expect(card).toHaveAttribute('lang', 'en')
    expect(screen.getByRole('table')).toHaveAttribute('lang', 'en')
  })

  it('marks the six-check transfer list as English', () => {
    const checks = snapshot.proposals[0].constraints
    renderInsideHindiView(<ConstraintChecklist checks={checks} label="Constraint checks" />)
    expect(screen.getByRole('list', { name: 'Constraint checks' })).toHaveAttribute('lang', 'en')
  })

  it('marks status badges as English while the surrounding view stays Hindi', () => {
    const { container } = renderInsideHindiView(<RiskBadge level="CRITICAL" />)
    expect(screen.getByText('CRITICAL').closest('[lang]')).toHaveAttribute('lang', 'en')
    expect(container.firstElementChild).toHaveAttribute('lang', 'hi')
  })
})
