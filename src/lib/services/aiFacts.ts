// Pure builder of the engine-computed facts that ground every AI or rule-based explanation.
import { classifyDemandTrend } from '../engine/demandTrend'
import { computeReorderNumbers } from '../engine/reorderPoint'
import type { AiExplainRequest } from '../schemas'
import type {
  DashboardSnapshot,
  DemandTrend,
  ProcurementPlanItem,
  RiskLevel,
  TransferProposal,
} from '../types'

export interface TransferFacts {
  id: string
  donor: string
  quantity: number
  transitHours: number
  distanceKm: number
  recipientCoverAfterDays: number
  donorCoverAfterDays: number
  expiryAfterArrivalDays: number
  rescuedAtRiskUnits: number
}

export interface ProcurementFacts {
  orderQuantity: number
  orderDate: string
  leadTimeDays: number
  reorderPointUnits: number
  expectedDemandDuringLeadUnits: number
  demandTrend: DemandTrend
  preferTransferFirst: boolean
  purchaseCostUsd: number
  transferCostUsd: number | null
}

export interface ExplanationFacts {
  facility: string
  medicine: string
  stock: number
  dailyDemand: number
  demandTrend: DemandTrend
  daysOfCover: number | null
  stockoutDate: string | null
  riskLevel: RiskLevel
  supplierLeadTimeDays: number
  reorderPointUnits: number
  transfer: TransferFacts | null
  procurement: ProcurementFacts | null
  expiryRisks: { facility: string; lot: string; atRiskUnits: number; daysToExpiry: number }[]
}

function nameOf(snapshot: DashboardSnapshot, facilityId: string): string {
  return snapshot.facilities.find((f) => f.id === facilityId)?.name ?? facilityId
}

function toTransferFacts(
  snapshot: DashboardSnapshot,
  proposal: TransferProposal | undefined
): TransferFacts | null {
  if (!proposal) return null
  const batchRisk = snapshot.expiryAssessments.find((e) => e.batchId === proposal.batchId)
  return {
    id: proposal.id,
    donor: nameOf(snapshot, proposal.donorFacilityId),
    quantity: proposal.quantity,
    transitHours: proposal.transitHours,
    distanceKm: proposal.distanceKm,
    recipientCoverAfterDays: proposal.recipientCoverAfterDays,
    donorCoverAfterDays: proposal.donorCoverAfterDays,
    expiryAfterArrivalDays: proposal.expiryAfterArrivalDays,
    rescuedAtRiskUnits: Math.min(proposal.quantity, batchRisk?.atRiskUnits ?? 0),
  }
}

function toProcurementFacts(
  item: ProcurementPlanItem | undefined,
  reorderPointUnits: number
): ProcurementFacts | null {
  if (!item) return null
  return {
    orderQuantity: item.recommendedOrderQty,
    orderDate: item.recommendedOrderDate,
    leadTimeDays: item.supplierLeadTimeDays,
    reorderPointUnits,
    expectedDemandDuringLeadUnits: item.expectedDemandDuringLeadUnits,
    demandTrend: item.demandTrend,
    preferTransferFirst: item.preferTransferFirst,
    purchaseCostUsd: item.purchaseCostUsd,
    transferCostUsd: item.transferCostUsd,
  }
}

function listExpiryRisks(snapshot: DashboardSnapshot, medicineId: string) {
  return snapshot.expiryAssessments
    .filter((e) => e.medicineId === medicineId && e.atRiskUnits > 0)
    .map((e) => ({
      facility: nameOf(snapshot, e.facilityId),
      lot: e.lotNumber,
      atRiskUnits: e.atRiskUnits,
      daysToExpiry: e.daysToExpiry,
    }))
}

function isRequestedPair(
  item: { medicineId: string },
  input: AiExplainRequest,
  facilityId: string
) {
  return item.medicineId === input.medicineId && facilityId === input.recipientFacilityId
}

function findOpenProposal(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return snapshot.proposals.find(
    (p) => isRequestedPair(p, input, p.recipientFacilityId) && p.status !== 'REJECTED'
  )
}

function findPlanItem(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return snapshot.procurementPlan.find((p) => isRequestedPair(p, input, p.facilityId))
}

/** Returns null when the visible snapshot has no forecast for the requested facility and medicine. */
export function buildExplanationFacts(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest
): ExplanationFacts | null {
  const forecast = snapshot.forecasts.find((f) => isRequestedPair(f, input, f.facilityId))
  const medicine = snapshot.medicines.find((m) => m.id === input.medicineId)
  if (!forecast || !medicine) return null
  const reorder = computeReorderNumbers(forecast, medicine)
  return {
    facility: nameOf(snapshot, forecast.facilityId),
    medicine: medicine.name,
    stock: forecast.currentStock,
    dailyDemand: forecast.effectiveDailyDemand,
    demandTrend: classifyDemandTrend(forecast),
    daysOfCover: forecast.daysOfCover,
    stockoutDate: forecast.predictedStockoutDate,
    riskLevel: forecast.riskLevel,
    supplierLeadTimeDays: medicine.supplierLeadTimeDays,
    reorderPointUnits: reorder.reorderPointUnits,
    transfer: toTransferFacts(snapshot, findOpenProposal(snapshot, input)),
    procurement: toProcurementFacts(findPlanItem(snapshot, input), reorder.reorderPointUnits),
    expiryRisks: listExpiryRisks(snapshot, input.medicineId),
  }
}
