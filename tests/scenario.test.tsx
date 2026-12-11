// Verifies the A/B/C worked example and per-feature sections against the real seeded engine output.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { BlockedTransfers } from '@/components/mediflow/BlockedTransfers'
import { DemoScenarioPanel } from '@/components/mediflow/DemoScenarioPanel'
import { ExplainConsole } from '@/components/mediflow/ExplainConsole'
import { ProcurementAuditPanel } from '@/components/mediflow/ProcurementAuditPanel'
import { UI_COPY } from '@/components/mediflow/copy'
import { FEATURE_COPY } from '@/components/mediflow/featureCopy'
import { buildFeatureStats } from '@/components/mediflow/featureStats'
import { buildScenarioFindings } from '@/components/mediflow/scenarioSummary'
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

describe('worked example Facilities A, B and C', () => {
  it('shows the exact seeded stock table', () => {
    render(<DemoScenarioPanel snapshot={snapshot} isMutating={false} onLoad={vi.fn()} />)
    const table = screen.getByRole('table', { name: /Units on hand per facility/ })
    const rowOf = (name: RegExp) =>
      within(within(table).getByRole('row', { name }))
        .getAllByRole('cell')
        .map((c) => c.textContent)
    expect(rowOf(/Facility A/)).toEqual(['5', '80', '20'])
    expect(rowOf(/Facility B/)).toEqual(['100', '10', '15'])
    expect(rowOf(/Facility C/)).toEqual(['20', '15', '120'])
  })

  it('states the stockout, expiry and transfer findings from the engine', () => {
    const findings = buildScenarioFindings(snapshot)
    expect(findings.stockout).toMatch(
      /^Facility A runs out of Medicine X .* in about 4 days \(predicted 2026-12-14\)\.$/
    )
    expect(findings.expiry).toMatch(/^Facility B has 30 units of Medicine X .* at risk of expiring/)
    expect(findings.transfer).toMatch(
      /move 22 units of Medicine X .* from Facility B to Facility A/
    )
    expect(findings.transfer).toContain(
      'Pending an authorised approver; never executed automatically'
    )
  })

  it('names the recipients and donor for every medicine', () => {
    const { medicineLines } = buildScenarioFindings(snapshot)
    expect(medicineLines).toEqual([
      expect.stringMatching(/^Medicine X .*: short at Facility A; donor Facility B\.$/),
      expect.stringMatching(
        /^Medicine Y .*: short at Facility B and Facility C; donor Facility A\.$/
      ),
      expect.stringMatching(
        /^Medicine Z .*: short at Facility B and Facility A; donor Facility C\.$/
      ),
    ])
  })

  it('drops the transfer line once every scenario proposal has been decided', () => {
    const decided = {
      ...snapshot,
      proposals: snapshot.proposals.map((proposal) => ({
        ...proposal,
        status: 'APPROVED' as const,
      })),
    }
    const findings = buildScenarioFindings(decided)
    expect(findings.transfer).toBeNull()
    expect(findings.expiry).toMatch(/at risk of expiring/)
  })

  it('reports nothing for a network without demo facilities and falls back to ids', () => {
    const empty = {
      ...snapshot,
      facilities: snapshot.facilities.map((facility) => ({ ...facility, isDemoScenario: false })),
    }
    const findings = buildScenarioFindings(empty)
    expect([findings.stockout, findings.expiry, findings.transfer]).toEqual([null, null, null])
    expect(findings.medicineLines[0]).toMatch(/: no transfer needed\.$/)
  })

  it('loads the scenario with one click', () => {
    const onLoad = vi.fn()
    render(<DemoScenarioPanel snapshot={snapshot} isMutating={false} onLoad={onLoad} />)
    fireEvent.click(screen.getByRole('button', { name: 'Load demo scenario' }))
    expect(onLoad).toHaveBeenCalledOnce()
  })
})

describe('feature sections', () => {
  it('gives each of the five features a title, one-sentence purpose and a problem with numbers', () => {
    const features = FEATURE_COPY.en.features
    const texts = Object.values(features).map((build) => build(buildFeatureStats(snapshot)))
    expect(texts.map((t) => t.title)).toEqual([
      'Predictive Stockout Intelligence',
      'Medicine Expiry Intelligence',
      'Smart Resource Redistribution',
      'Intelligent Procurement Planning',
      'AI Decision Intelligence',
    ])
    texts.forEach((text) => expect(text.purpose.endsWith('.')).toBe(true))
    expect(texts[0]!.problem).toMatch(/\d+ critical and \d+ high/)
    expect(texts[1]!.problem).toMatch(/\d+ units across \d+ batches/)
  })

  it('gives the same five features in Hindi with the engine numbers', () => {
    const stats = buildFeatureStats(snapshot)
    const texts = Object.values(FEATURE_COPY.hi.features).map((build) => build(stats))
    expect(texts).toHaveLength(5)
    texts.forEach((text) => expect(text.title).toMatch(/[\u0900-\u097F]/))
    expect(texts[0]!.problem).toContain(`${stats.stockout.critical} गंभीर`)
    expect(FEATURE_COPY.hi.badge(2)).toBe('मुख्य सुविधा 2 / 5')
  })

  it('states that nothing is at risk when the network has no forecasts or expiring stock', () => {
    const quiet = { ...snapshot, forecasts: [], expiryAssessments: [] }
    const stats = buildFeatureStats(quiet)
    for (const locale of ['en', 'hi'] as const) {
      const { stockout, expiry } = FEATURE_COPY[locale].features
      expect(stockout(stats).problem).not.toMatch(/\d{4}-\d{2}-\d{2}/)
      expect(expiry(stats).problem).not.toMatch(/LOT-/)
    }
  })

  it('inflects singular nouns and uses proposed transfer wording when counts are one', () => {
    const singularStats = {
      stockout: {
        critical: 1,
        high: 1,
        earliest: { facility: 'Facility A', medicine: 'Medicine X', days: 1, date: '2026-12-11' },
      },
      expiry: {
        atRiskUnits: 1,
        batches: 1,
        worst: { facility: 'Facility B', lot: 'LOT-BX1', units: 1, daysToExpiry: 1 },
      },
      redistribution: { pending: 1, units: 1, blocked: 1 },
      procurement: { items: 1, transferFirst: 1, supplierOrders: 1 },
      ai: { shortages: 1 },
    }
    expect(FEATURE_COPY.en.features.stockout(singularStats).problem).toContain('1 high risk;')
    expect(FEATURE_COPY.en.features.expiry(singularStats).problem).toContain(
      '1 unit across 1 batch is at risk'
    )
    expect(FEATURE_COPY.en.features.redistribution(singularStats).problem).toContain(
      '1 proposed transfer would move 1 unit; 1 candidate was blocked'
    )
    expect(FEATURE_COPY.en.features.procurement(singularStats).problem).toContain(
      '1 facility is at its reorder point; 1 can be solved by transfer first, 1 needs a supplier order.'
    )
    expect(FEATURE_COPY.en.features.ai(singularStats).problem).toContain(
      '1 high-risk facility and medicine pair can be explained'
    )
    expect(FEATURE_COPY.hi.features.redistribution(singularStats).problem).toContain(
      '1 प्रस्तावित ट्रांसफ़र 1 इकाई ले जाएगा'
    )
  })

  it('shows procurement formula inputs and the transfer-first statement', () => {
    render(
      <ProcurementAuditPanel
        procurementTitle="Plan"
        auditTitle="Audit"
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        procurementPlan={snapshot.procurementPlan}
        auditLogs={snapshot.auditLogs}
      />
    )
    const table = screen.getByRole('table', { name: /Recommended supplier reorders/ })
    for (const label of ['Consumption trend', 'Available stock', 'Safety stock', 'Reorder point']) {
      expect(within(table).getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(
      within(table).getAllByText(/Expected demand over \d+d lead time/).length
    ).toBeGreaterThan(0)
    expect(within(table).getAllByText('Transfer first').length).toBeGreaterThan(0)
    expect(
      within(table).getAllByText(/Transfer .* arrives in \d+h versus a \d+d supplier lead time/)
        .length
    ).toBeGreaterThan(0)
  })

  it('lists rejected transfer candidates with the failing check', () => {
    render(
      <BlockedTransfers
        blocked={snapshot.blockedTransfers}
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
      />
    )
    expect(screen.getByRole('heading', { name: 'Rejected candidates (blocked)' })).toBeVisible()
    expect(screen.getAllByText(/^FAIL ·/).length).toBeGreaterThan(0)
  })
})

describe('AI answer layout', () => {
  it('labels the three questions and the AI source', () => {
    render(
      <ExplainConsole
        copy={UI_COPY.en}
        facilities={snapshot.facilities}
        medicines={snapshot.medicines}
        selectedFacility="FAC-A"
        selectedMedicine="MED-X"
        focusQuestion=""
        isLoadingAi={false}
        explanation={{
          source: 'gemini',
          model: 'gemini-3.5-flash-lite',
          cached: false,
          summary: 'Facility A holds 5 units.',
          whyShortage: 'Demand is 1.2 units/day.',
          affectedFacilities: ['Facility A (short)'],
          recommendedActions: ['Request the transfer.'],
          expectedEffect: 'Cover rises to 22.5 days.',
          generatedAt: '2026-12-10T00:00:00.000Z',
        }}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    expect(screen.getByRole('region', { name: 'Why a shortage may occur' })).toHaveTextContent(
      '1.2 units/day'
    )
    expect(screen.getByRole('region', { name: 'Which facilities are affected' })).toBeVisible()
    expect(screen.getByRole('region', { name: 'Which action reduces the risk' })).toHaveTextContent(
      '22.5 days'
    )
    expect(screen.getByText(/AI · Gemini/)).toBeVisible()
  })
})
