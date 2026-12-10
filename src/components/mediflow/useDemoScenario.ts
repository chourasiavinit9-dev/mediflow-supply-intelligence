// Client hook that loads the seeded demo scenario: reset, manager sign-in, and first explanation.
'use client'

import { useCallback } from 'react'

const DEMO_FACILITY_ID = 'FAC-A'
const DEMO_MEDICINE_ID = 'MED-X'

interface DemoScenarioDeps {
  runMutation: (url: string, body: unknown) => Promise<void>
  selectTarget: (medicineId: string, facilityId: string) => void
  explain: (medicineId: string, facilityId: string) => Promise<void>
}

export function useDemoScenario(deps: DemoScenarioDeps) {
  const { runMutation, selectTarget, explain } = deps
  return useCallback(async () => {
    await runMutation('/api/demo/reset', {})
    await runMutation('/api/auth/demo', { role: 'SUPPLY_MANAGER' })
    selectTarget(DEMO_MEDICINE_ID, DEMO_FACILITY_ID)
    await explain(DEMO_MEDICINE_ID, DEMO_FACILITY_ID)
  }, [runMutation, selectTarget, explain])
}
