// Demo scenario loader: restores the seeded A/B/C dataset for demo sessions only, never for real accounts.
import 'server-only'
import { forbiddenError } from '../errors'
import { getSupplyStore } from '../data/store'
import type { VerifiedActor } from '../types'
import { buildAuditEntry } from './auditEntry'

export interface DemoLoadResult {
  /** True when in-memory data was reset; false when a persistent store was deliberately left alone. */
  reset: boolean
}

export async function loadDemoScenario(actor: VerifiedActor): Promise<DemoLoadResult> {
  if (actor.authSource !== 'demo') {
    throw forbiddenError('The demo scenario can only be loaded from a demo session')
  }
  const store = getSupplyStore()
  const reset = await store.resetDemoData()
  await store.appendAuditLog(
    buildAuditEntry({
      actor,
      eventType: 'DEMO_SCENARIO_LOADED',
      targetId: 'seed-dataset',
      summary: reset
        ? 'Demo scenario reloaded from the seeded dataset'
        : 'Demo scenario opened; persistent data left untouched',
    })
  )
  return { reset }
}
