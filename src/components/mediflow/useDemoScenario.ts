// Client hook that loads the seeded demo scenario: reset, manager sign-in, and first explanation.
'use client'

import { useCallback } from 'react'
import type { ActorRole } from '@/lib/types'

const DEMO_FACILITY_ID = 'FAC-A'
const DEMO_MEDICINE_ID = 'MED-X'

interface DemoScenarioDeps {
  runReset: () => Promise<boolean>
  runRoleSwitch: (role: ActorRole) => Promise<void>
  selectTarget: (medicineId: string, facilityId: string) => void
  explain: (medicineId: string, facilityId: string) => Promise<void>
}

export function useDemoScenario(deps: DemoScenarioDeps) {
  const { runReset, runRoleSwitch, selectTarget, explain } = deps
  return useCallback(async () => {
    if (!(await runReset())) return
    await runRoleSwitch('SUPPLY_MANAGER')
    selectTarget(DEMO_MEDICINE_ID, DEMO_FACILITY_ID)
    void explain(DEMO_MEDICINE_ID, DEMO_FACILITY_ID)
  }, [runReset, runRoleSwitch, selectTarget, explain])
}
