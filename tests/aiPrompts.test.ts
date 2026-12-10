// Rule-based explanation and Gemini prompt builders across every branch the seeded network reaches.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { buildDemoActor } from '@/lib/auth/session'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { buildExplanationFacts } from '@/lib/services/aiFacts'
import { buildGeminiPrompt, buildRuleBasedFallback } from '@/lib/services/aiPrompts'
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

function fallbackFor(recipientFacilityId: string, medicineId: string) {
  return buildRuleBasedFallback(snapshot, { recipientFacilityId, medicineId })
}

describe('rule-based explanation', () => {
  it('names the transfer first and the supplier order as the backup when stock runs out before a delivery', () => {
    const answer = fallbackFor('FAC-A', 'MED-X')
    expect(answer.whyShortage).toContain('before a supplier order (7-day lead time) could arrive')
    expect(answer.recommendedActions[0]).toMatch(/^Request transfer .*: 22 units from Facility B/)
    expect(answer.recommendedActions[1]).toMatch(/^If the transfer is declined, order \d+ units/)
    expect(answer.affectedFacilities).toHaveLength(2)
    expect(answer.expectedEffect).toMatch(/^Cover rises to .* near-expiry units are used\.$/)
  })

  it('recommends a supplier order alone when no donor passes the checks', () => {
    const answer = fallbackFor('FAC-D', 'MED-Y')
    expect(answer.recommendedActions[0]).toMatch(/^Order \d+ units by \d{4}-\d{2}-\d{2}\.$/)
    expect(answer.expectedEffect).toMatch(/^A supplier order of \d+ units restores stock above/)
    expect(answer.affectedFacilities).toHaveLength(1)
  })

  it('advises monitoring only when stock outlasts the supplier lead time', () => {
    const answer = fallbackFor('FAC-A', 'MED-Y')
    expect(answer.whyShortage).toContain('a supplier order takes 9 days')
    expect(answer.expectedEffect).toBe(
      'No action is needed now; keep monitoring consumption and expiry.'
    )
    expect(answer.recommendedActions).toEqual([
      'An Authorised Approver must sign off before any stock moves.',
    ])
  })

  it('says no stockout is forecast when a medicine has no recorded consumption', () => {
    const answer = fallbackFor('FAC-F', 'MED-Y')
    expect(answer.summary).toContain('no recorded consumption')
    expect(answer.whyShortage).toMatch(/No stockout is forecast\.$/)
  })

  it('returns an honest no-data answer for a facility the engine does not know', () => {
    const answer = fallbackFor('FAC-UNKNOWN', 'MED-X')
    expect(answer.source).toBe('rule-based')
    expect(answer.summary).toBe('No computed figures are available for this facility and medicine.')
    expect(answer.affectedFacilities).toEqual(['FAC-UNKNOWN'])
  })
})

describe('Gemini prompt', () => {
  it('carries only engine facts and falls back to the default three-part question', () => {
    const facts = buildExplanationFacts(snapshot, {
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
    })
    expect(facts).not.toBeNull()
    if (!facts) return
    const prompt = JSON.parse(buildGeminiPrompt(facts, ''))
    expect(prompt.facts).toEqual(facts)
    expect(prompt.ask).toBe(
      'Why may this shortage occur, who is affected, and which action reduces the risk?'
    )
    expect(Object.keys(prompt.outputContract)).toEqual([
      'summary',
      'whyShortage',
      'affectedFacilities',
      'recommendedActions',
      'expectedEffect',
    ])
    expect(JSON.parse(buildGeminiPrompt(facts, 'Is B safe?')).ask).toBe('Is B safe?')
  })
})
