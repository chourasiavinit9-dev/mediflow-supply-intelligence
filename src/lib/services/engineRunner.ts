// Deterministic engine runner and role-scoped snapshot projection for supply service.
import 'server-only'
import { SIMULATION_REFERENCE_DATE } from '../constants'
import type { NetworkDataset } from '../data/storeTypes'
import { canViewFacility } from '../engine/decisionPolicy'
import { assessFacilityMedicineExpiry } from '../engine/expiryRisk'
import { fnv1a32 } from '../engine/hashUtils'
import { buildProcurementPlan } from '../engine/procurementPlanner'
import { computeStockForecast } from '../engine/stockoutRisk'
import { computeSurplus } from '../engine/surplus'
import type {
  BatchExpiryAssessment,
  DashboardSnapshot,
  StockForecast,
  SurplusAssessment,
  VerifiedActor,
} from '../types'

export interface EngineRunResult {
  forecasts: StockForecast[]
  expiryAssessments: BatchExpiryAssessment[]
  surpluses: SurplusAssessment[]
  stateHash: string
}

function buildForecasts(dataset: NetworkDataset): StockForecast[] {
  return dataset.facilities.flatMap((fac) =>
    dataset.medicines.map((med) =>
      computeStockForecast({
        facilityId: fac.id,
        medicine: med,
        batches: dataset.batches.filter((b) => b.facilityId === fac.id && b.medicineId === med.id),
        history: dataset.consumptionHistory.filter(
          (h) => h.facilityId === fac.id && h.medicineId === med.id
        ),
        referenceDate: SIMULATION_REFERENCE_DATE,
      })
    )
  )
}

function computeSurplusList(
  dataset: NetworkDataset,
  forecasts: StockForecast[],
  expiry: BatchExpiryAssessment[]
): SurplusAssessment[] {
  const medMap = new Map(dataset.medicines.map((m) => [m.id, m]))
  return forecasts.flatMap((fc) => {
    const med = medMap.get(fc.medicineId)
    if (!med) return []
    const items = expiry.filter(
      (e) => e.facilityId === fc.facilityId && e.medicineId === fc.medicineId
    )
    return [computeSurplus({ forecast: fc, medicine: med, expiryAssessments: items })]
  })
}

export function runDeterministicEngine(dataset: NetworkDataset): EngineRunResult {
  const forecasts = buildForecasts(dataset)
  const expiryAssessments = forecasts.flatMap((fc) =>
    assessFacilityMedicineExpiry({
      batches: dataset.batches.filter(
        (b) => b.facilityId === fc.facilityId && b.medicineId === fc.medicineId
      ),
      effectiveDailyDemand: fc.effectiveDailyDemand,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
  )
  const surpluses = computeSurplusList(dataset, forecasts, expiryAssessments)
  const sig = dataset.batches
    .map((b) => `${b.id}:${b.quantity}`)
    .sort()
    .join('|')
  const propSig = dataset.proposals
    .map((p) => `${p.id}:${p.status}`)
    .sort()
    .join('|')
  return { forecasts, expiryAssessments, surpluses, stateHash: fnv1a32(`${sig}#${propSig}`) }
}

export function scopeSnapshotForActor(
  actor: VerifiedActor,
  dataset: NetworkDataset,
  engine: EngineRunResult
): DashboardSnapshot {
  const proposals = dataset.proposals.filter(
    (p) =>
      canViewFacility(actor, p.recipientFacilityId) || canViewFacility(actor, p.donorFacilityId)
  )
  const procurementPlan = buildProcurementPlan({
    forecasts: engine.forecasts,
    medicines: dataset.medicines,
    proposals,
    referenceDate: SIMULATION_REFERENCE_DATE,
  }).filter((i) => canViewFacility(actor, i.facilityId))
  return {
    actor,
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    batches: dataset.batches.filter((b) => canViewFacility(actor, b.facilityId)),
    forecasts: engine.forecasts.filter((f) => canViewFacility(actor, f.facilityId)),
    expiryAssessments: engine.expiryAssessments.filter((e) => canViewFacility(actor, e.facilityId)),
    proposals,
    procurementPlan,
    auditLogs: dataset.auditLogs.slice(0, 40),
    stateHash: engine.stateHash,
  }
}
