// Demo scenario loader: restores the seeded A/B/C dataset for demo sessions only, never for real accounts.
import 'server-only'
import { forbiddenError } from '../errors'
import { getSupplyStore } from '../data/store'
import type { VerifiedActor } from '../types'
import { buildAuditEntry } from './auditEntry'

export interface DemoLoadResult {
  /** Always true: both stores restore the seeded scenario. */
  reset: true
}

export async function loadDemoScenario(actor: VerifiedActor): Promise<DemoLoadResult> {
  if (actor.authSource !== 'demo') {
    throw forbiddenError('The demo scenario can only be loaded from a demo session')
  }
  const store = getSupplyStore()
  await Promise.all([
    store.resetDemoData(),
    store.appendAuditLog(
      buildAuditEntry({
        actor,
        eventType: 'DEMO_SCENARIO_LOADED',
        targetId: 'seed-dataset',
        summary: 'Demo scenario reloaded from the seeded dataset',
      })
    ),
  ])
  return { reset: true }
}
