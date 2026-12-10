// Deterministic seeded RNG and 6-facility 90-day supply dataset generator for MediFlow.
import { HISTORY_DAYS, SIMULATION_CONFIG, SIMULATION_REFERENCE_DATE } from '../constants'
import type { BatchRecord, DailyConsumption, Facility, Medicine, TransportRoute } from '../types'
import { addDaysIso, getUtcWeekday } from './dateUtils'
import { roundToHundredth } from './rounding'
import { buildSeedBatches } from './seedBatches'
import { SEED_BASE_DEMAND, SEED_FACILITIES, SEED_MEDICINES, SEED_ROUTES } from './seedCatalog'

const SUNDAY = 0
const MONDAY = 1
const FRIDAY = 5
const UINT32_RANGE = 4_294_967_296
const MULBERRY_INCREMENT = 0x6d2b79f5
const MIX_SHIFT_A = 15
const MIX_SHIFT_B = 7
const MIX_OR_MASK = 61
const MIX_SHIFT_C = 14

function weekdayBoost(weekday: number): number {
  if (weekday === MONDAY || weekday === FRIDAY) return SIMULATION_CONFIG.PEAK_WEEKDAY_BOOST
  return weekday === SUNDAY ? SIMULATION_CONFIG.SUNDAY_FACTOR : 1
}

/** Mulberry32: tiny, fast, reproducible PRNG so the 90-day history is identical on every run. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += MULBERRY_INCREMENT
    let next = Math.imul(state ^ (state >>> MIX_SHIFT_A), state | 1)
    next ^= next + Math.imul(next ^ (next >>> MIX_SHIFT_B), next | MIX_OR_MASK)
    return ((next ^ (next >>> MIX_SHIFT_C)) >>> 0) / UINT32_RANGE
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
    const jitter = SIMULATION_CONFIG.JITTER_MIN + rng() * SIMULATION_CONFIG.JITTER_RANGE
    const units = base <= 0 ? 0 : roundToHundredth(base * weekdayBoost(weekday) * jitter)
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

export function createSimulatedNetworkSeed(
  seed: number = SIMULATION_CONFIG.DEFAULT_SEED
): SimulatedNetworkSeed {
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
