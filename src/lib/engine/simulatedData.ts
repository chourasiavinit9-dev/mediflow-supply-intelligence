// Deterministic seeded RNG and 6-facility 90-day supply dataset generator for MediFlow.
import { HISTORY_DAYS, SIMULATION_REFERENCE_DATE } from '../constants'
import type { BatchRecord, DailyConsumption, Facility, Medicine, TransportRoute } from '../types'
import { addDaysIso, getUtcWeekday } from './dateUtils'
import { buildSeedBatches } from './seedBatches'
import { SEED_BASE_DEMAND, SEED_FACILITIES, SEED_MEDICINES, SEED_ROUTES } from './seedCatalog'

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let next = Math.imul(state ^ (state >>> 15), state | 1)
    next ^= next + Math.imul(next ^ (next >>> 7), next | 61)
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296
  }
}

function generateSeries(
  facilityId: string,
  medicineId: string,
  base: number,
  rng: () => number
): DailyConsumption[] {
  const entries: DailyConsumption[] = []
  for (let offset = HISTORY_DAYS; offset >= 1; offset--) {
    const date = addDaysIso(SIMULATION_REFERENCE_DATE, -offset)
    const weekday = getUtcWeekday(date)
    const weekdayBoost = weekday === 1 || weekday === 5 ? 1.12 : weekday === 0 ? 0.85 : 1.0
    const jitter = 0.86 + rng() * 0.28
    const units = base <= 0 ? 0 : Math.round(base * weekdayBoost * jitter * 100) / 100
    entries.push({ facilityId, medicineId, date, units, weekday })
  }
  return entries
}

export interface SimulatedNetworkSeed {
  facilities: Facility[]
  medicines: Medicine[]
  batches: BatchRecord[]
  consumptionHistory: DailyConsumption[]
  routes: TransportRoute[]
}

export function createSimulatedNetworkSeed(seed = 20261210): SimulatedNetworkSeed {
  const rng = createSeededRng(seed)
  const consumptionHistory: DailyConsumption[] = []
  for (const facility of SEED_FACILITIES) {
    for (const medicine of SEED_MEDICINES) {
      const base = SEED_BASE_DEMAND[facility.id]?.[medicine.id] ?? 0
      consumptionHistory.push(...generateSeries(facility.id, medicine.id, base, rng))
    }
  }
  return {
    facilities: SEED_FACILITIES.map((item) => ({ ...item })),
    medicines: SEED_MEDICINES.map((item) => ({ ...item })),
    batches: buildSeedBatches(),
    consumptionHistory,
    routes: SEED_ROUTES.map((item) => ({ ...item })),
  }
}
