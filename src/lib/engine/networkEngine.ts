// Pure deterministic engine pass: forecasts, FEFO expiry, surplus, and a state hash for one dataset.
import { SIMULATION_REFERENCE_DATE } from '../constants'
import type {
  BatchExpiryAssessment,
  NetworkDataset,
  StockForecast,
  SurplusAssessment,
} from '../types'
import { assessFacilityMedicineExpiry } from './expiryRisk'
import { fnv1a32 } from './hashUtils'
import { computeStockForecast } from './stockoutRisk'
import { computeSurplus } from './surplus'

export interface EngineRunResult {
  forecasts: StockForecast[]
  expiryAssessments: BatchExpiryAssessment[]
  surpluses: SurplusAssessment[]
  stateHash: string
}

interface FacilityMedicinePair {
  facilityId: string
  medicineId: string
}

function forPair<T extends FacilityMedicinePair>(items: T[], pair: FacilityMedicinePair): T[] {
  return items.filter(
    (item) => item.facilityId === pair.facilityId && item.medicineId === pair.medicineId
  )
}

function buildForecasts(dataset: NetworkDataset): StockForecast[] {
  return dataset.facilities.flatMap((facility) =>
    dataset.medicines.map((medicine) => {
      const pair = { facilityId: facility.id, medicineId: medicine.id }
      return computeStockForecast({
        facilityId: facility.id,
        medicine,
        batches: forPair(dataset.batches, pair),
        history: forPair(dataset.consumptionHistory, pair),
        referenceDate: SIMULATION_REFERENCE_DATE,
      })
    })
  )
}

function buildSurpluses(
  dataset: NetworkDataset,
  forecasts: StockForecast[],
  expiry: BatchExpiryAssessment[]
): SurplusAssessment[] {
  const medicines = new Map(dataset.medicines.map((m) => [m.id, m]))
  return forecasts.flatMap((forecast) => {
    const medicine = medicines.get(forecast.medicineId)
    if (!medicine) return []
    return [computeSurplus({ forecast, medicine, expiryAssessments: forPair(expiry, forecast) })]
  })
}

/** Changes whenever stock or proposal status changes, so AI cache entries expire with the data. */
function buildStateHash(dataset: NetworkDataset): string {
  const stock = dataset.batches.map((b) => `${b.id}:${b.quantity}`).sort()
  const proposals = dataset.proposals.map((p) => `${p.id}:${p.status}`).sort()
  return fnv1a32(`${stock.join('|')}#${proposals.join('|')}`)
}

export function runDeterministicEngine(dataset: NetworkDataset): EngineRunResult {
  const forecasts = buildForecasts(dataset)
  const expiryAssessments = forecasts.flatMap((forecast) =>
    assessFacilityMedicineExpiry({
      batches: forPair(dataset.batches, forecast),
      effectiveDailyDemand: forecast.effectiveDailyDemand,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
  )
  return {
    forecasts,
    expiryAssessments,
    surpluses: buildSurpluses(dataset, forecasts, expiryAssessments),
    stateHash: buildStateHash(dataset),
  }
}
