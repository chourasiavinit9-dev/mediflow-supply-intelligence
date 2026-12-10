// Data store interfaces and initial deterministic proposal builder for MediFlow.
import { SIMULATION_REFERENCE_DATE } from '../constants'
import { addDaysIso } from '../engine/dateUtils'
import { computePairStateHash } from '../engine/decisionPolicy'
import { assessFacilityMedicineExpiry } from '../engine/expiryRisk'
import { createSimulatedNetworkSeed, type SimulatedNetworkSeed } from '../engine/simulatedData'
import { computeStockForecast } from '../engine/stockoutRisk'
import { computeSurplus } from '../engine/surplus'
import { matchTransfers } from '../engine/transferMatcher'
import type {
  AiExplanationResult,
  AuditLogEntry,
  BatchExpiryAssessment,
  BatchRecord,
  DailyConsumption,
  Facility,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransferProposal,
  TransportRoute,
} from '../types'

export interface NetworkDataset {
  facilities: Facility[]
  medicines: Medicine[]
  batches: BatchRecord[]
  consumptionHistory: DailyConsumption[]
  routes: TransportRoute[]
  proposals: TransferProposal[]
  auditLogs: AuditLogEntry[]
}

export interface CachedAiRecord {
  key: string
  expiresAt: number
  value: AiExplanationResult
}

export interface SupplyDataStore {
  getDataset(): Promise<NetworkDataset>
  saveProposal(proposal: TransferProposal): Promise<void>
  applyProposalDecision(params: {
    proposal: TransferProposal
    newBatch?: BatchRecord
    updatedDonorBatchQty?: number
  }): Promise<void>
  appendAuditLog(entry: AuditLogEntry): Promise<void>
  getCachedAi(key: string): Promise<AiExplanationResult | null>
  setCachedAi(key: string, value: AiExplanationResult, ttlMs: number): Promise<void>
}

function buildSeedForecasts(seed: SimulatedNetworkSeed): StockForecast[] {
  return seed.facilities.flatMap((fac) =>
    seed.medicines.map((med) =>
      computeStockForecast({
        facilityId: fac.id,
        medicine: med,
        batches: seed.batches.filter((b) => b.facilityId === fac.id && b.medicineId === med.id),
        history: seed.consumptionHistory.filter(
          (h) => h.facilityId === fac.id && h.medicineId === med.id
        ),
        referenceDate: SIMULATION_REFERENCE_DATE,
      })
    )
  )
}

function buildSeedExpiry(
  seed: SimulatedNetworkSeed,
  forecasts: StockForecast[]
): BatchExpiryAssessment[] {
  return forecasts.flatMap((fc) =>
    assessFacilityMedicineExpiry({
      batches: seed.batches.filter(
        (b) => b.facilityId === fc.facilityId && b.medicineId === fc.medicineId
      ),
      effectiveDailyDemand: fc.effectiveDailyDemand,
      referenceDate: SIMULATION_REFERENCE_DATE,
    })
  )
}

function buildSeedSurpluses(
  seed: SimulatedNetworkSeed,
  forecasts: StockForecast[],
  expiry: BatchExpiryAssessment[]
): SurplusAssessment[] {
  const medMap = new Map(seed.medicines.map((m) => [m.id, m]))
  return forecasts.flatMap((fc) => {
    const med = medMap.get(fc.medicineId)
    if (!med) return []
    const item = computeSurplus({
      forecast: fc,
      medicine: med,
      expiryAssessments: expiry.filter(
        (e) => e.facilityId === fc.facilityId && e.medicineId === fc.medicineId
      ),
    })
    return [item]
  })
}

function buildSeedProposals(
  seed: SimulatedNetworkSeed,
  candidates: ReturnType<typeof matchTransfers>
): TransferProposal[] {
  const createdAt = `${addDaysIso(SIMULATION_REFERENCE_DATE, 0)}T08:00:00.000Z`
  return candidates.map((cand, index) => ({
    id: `PRP-${String(index + 1).padStart(3, '0')}`,
    ...cand,
    status: 'PENDING',
    stateHash: computePairStateHash({
      donorFacilityId: cand.donorFacilityId,
      recipientFacilityId: cand.recipientFacilityId,
      medicineId: cand.medicineId,
      batches: seed.batches,
      history: seed.consumptionHistory,
    }),
    createdBy: 'system-engine',
    createdAt,
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
  }))
}

function buildSeedAuditLogs(proposals: TransferProposal[]): AuditLogEntry[] {
  return proposals.slice(0, 3).map((prop, idx) => ({
    id: `AUD-INIT-${idx + 1}`,
    eventType: 'PROPOSAL_CREATED',
    actorUid: 'system-engine',
    actorName: 'MediFlow Deterministic Engine',
    actorRole: 'SUPPLY_MANAGER',
    targetId: prop.id,
    summary: `Initial proposal ${prop.donorFacilityId} -> ${prop.recipientFacilityId} (${prop.quantity} units ${prop.medicineId})`,
    timestamp: prop.createdAt,
  }))
}

export function buildSeededDataset(): NetworkDataset {
  const seed = createSimulatedNetworkSeed()
  const forecasts = buildSeedForecasts(seed)
  const expiryAssessments = buildSeedExpiry(seed, forecasts)
  const surpluses = buildSeedSurpluses(seed, forecasts, expiryAssessments)
  const candidates = matchTransfers({
    medicines: seed.medicines,
    forecasts,
    surpluses,
    batches: seed.batches,
    expiryAssessments,
    routes: seed.routes,
    referenceDate: SIMULATION_REFERENCE_DATE,
  })
  const proposals = buildSeedProposals(seed, candidates)
  return { ...seed, proposals, auditLogs: buildSeedAuditLogs(proposals) }
}
