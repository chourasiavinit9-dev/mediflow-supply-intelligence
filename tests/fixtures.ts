// Shared builders for engine tests so each case states only the fields it cares about.
import { SIMULATION_REFERENCE_DATE } from '@/lib/constants'
import { addDaysIso } from '@/lib/engine/dateUtils'
import type {
  BatchRecord,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransportRoute,
} from '@/lib/types'

export function buildMedicine(overrides: Partial<Medicine> = {}): Medicine {
  return {
    id: 'MED-X',
    code: 'X',
    name: 'Medicine X',
    unit: 'units',
    isEssential: true,
    requiresColdChain: false,
    supplierLeadTimeDays: 7,
    unitCostUsd: 1,
    ...overrides,
  }
}

export function buildBatch(overrides: Partial<BatchRecord> = {}, expiresInDays = 60): BatchRecord {
  return {
    id: 'BAT-1',
    facilityId: 'FAC-B',
    medicineId: 'MED-X',
    quantity: 100,
    expiryDate: addDaysIso(SIMULATION_REFERENCE_DATE, expiresInDays),
    lotNumber: 'LOT-1',
    ...overrides,
  }
}

export function buildForecast(overrides: Partial<StockForecast> = {}): StockForecast {
  return {
    facilityId: 'FAC-B',
    medicineId: 'MED-X',
    currentStock: 100,
    averageDailyDemand: 1,
    ewmaDailyDemand: 1,
    effectiveDailyDemand: 1,
    weekdayFactor: 1,
    daysOfCover: 100,
    predictedStockoutDate: addDaysIso(SIMULATION_REFERENCE_DATE, 100),
    riskLevel: 'LOW',
    recentDailyUnits: [],
    ...overrides,
  }
}

export function buildSurplus(overrides: Partial<SurplusAssessment> = {}): SurplusAssessment {
  return {
    facilityId: 'FAC-B',
    medicineId: 'MED-X',
    currentStock: 100,
    safetyStockUnits: 10,
    transferableUnits: 76,
    nearExpiryTransferUnits: 0,
    ...overrides,
  }
}

export function buildRoute(overrides: Partial<TransportRoute> = {}): TransportRoute {
  return {
    fromFacilityId: 'FAC-B',
    toFacilityId: 'FAC-A',
    distanceKm: 20,
    transitHours: 6,
    maxBatchUnits: 200,
    supportsColdChain: true,
    isAvailable: true,
    ...overrides,
  }
}

export const CRITICAL_RECIPIENT = buildForecast({
  facilityId: 'FAC-A',
  currentStock: 4,
  effectiveDailyDemand: 1.2,
  daysOfCover: 3.3,
  riskLevel: 'CRITICAL',
})
