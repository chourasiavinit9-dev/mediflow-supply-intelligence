// Pure constraint-checked cross-facility transfer matcher and proposal ranker.
import { EXPIRY_THRESHOLDS, PROPOSAL_SCORING } from '../constants'
import type {
  BatchExpiryAssessment,
  BatchRecord,
  ConstraintCheck,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransportRoute,
} from '../types'
import { diffDaysIso } from './dateUtils'
import { getSafetyThresholdDays } from './surplus'

export interface CandidateProposal {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
  batchId: string
  quantity: number
  score: number
  constraints: ConstraintCheck[]
  donorCoverAfterDays: number
  recipientCoverAfterDays: number
  expiryAfterArrivalDays: number
  transitHours: number
  distanceKm: number
}

function findBestTransferBatch(params: {
  batches: BatchRecord[]
  medicineId: string
  facilityId: string
  transitDays: number
  referenceDate: string
}): BatchRecord | null {
  return (
    params.batches
      .filter(
        (b) =>
          b.facilityId === params.facilityId && b.medicineId === params.medicineId && b.quantity > 0
      )
      .filter((b) => diffDaysIso(b.expiryDate, params.referenceDate) - params.transitDays > 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0] ?? null
  )
}

function buildConstraintChecks(params: {
  quantity: number
  batchQty: number
  expiryAfterArrivalDays: number
  donorCoverAfterDays: number
  safetyDays: number
  route: TransportRoute
  requiresColdChain: boolean
}): ConstraintCheck[] {
  const coldOk = !params.requiresColdChain || params.route.supportsColdChain
  const transportOk =
    params.route.isAvailable && coldOk && params.quantity <= params.route.maxBatchUnits
  const minShelf = EXPIRY_THRESHOLDS.MIN_POST_ARRIVAL_SHELF_LIFE_DAYS
  return [
    {
      code: 'STOCK_AVAILABLE',
      label: 'Donor batch stock',
      passed: params.quantity > 0 && params.batchQty >= params.quantity,
      detail: `${params.quantity} / ${params.batchQty} units available`,
    },
    {
      code: 'EXPIRY_AFTER_ARRIVAL',
      label: 'Shelf life after arrival',
      passed: params.expiryAfterArrivalDays >= minShelf,
      detail: `${params.expiryAfterArrivalDays.toFixed(1)}d remaining`,
    },
    {
      code: 'DONOR_SAFETY_COVER',
      label: 'Donor post-transfer cover',
      passed: params.donorCoverAfterDays >= params.safetyDays,
      detail: `${params.donorCoverAfterDays.toFixed(1)}d (min ${params.safetyDays}d)`,
    },
    {
      code: 'TRANSPORT_CAPACITY',
      label: 'Route & cold-chain capacity',
      passed: transportOk,
      detail: `${params.route.distanceKm}km, ${params.route.transitHours}h, cap ${params.route.maxBatchUnits}`,
    },
  ]
}

function scoreCandidate(params: {
  quantity: number
  needed: number
  atRiskUnits: number
  donorCoverAfterDays: number
  safetyDays: number
  distanceKm: number
  isEssential: boolean
}): number {
  const fill = params.needed > 0 ? Math.min(1, params.quantity / params.needed) : 0
  const rescue = params.atRiskUnits > 0 ? Math.min(1, params.quantity / params.atRiskUnits) : 0.35
  const cover = Math.min(1, Math.max(0, (params.donorCoverAfterDays - params.safetyDays) / 25))
  const dist = Math.max(0, 1 - params.distanceKm / PROPOSAL_SCORING.MAX_DISTANCE_KM)
  const raw =
    fill * PROPOSAL_SCORING.QUANTITY_WEIGHT +
    rescue * PROPOSAL_SCORING.EXPIRY_RESCUE_WEIGHT +
    cover * PROPOSAL_SCORING.DONOR_COVER_WEIGHT +
    dist * PROPOSAL_SCORING.TRANSPORT_WEIGHT +
    (params.isEssential ? PROPOSAL_SCORING.ESSENTIAL_BONUS : 0)
  return Math.min(100, Math.round(raw))
}

function computeCoverDays(stockUnits: number, dailyDemand: number): number {
  return dailyDemand <= 0 ? 999 : Math.round((stockUnits / dailyDemand) * 10) / 10
}

function computeCandidateMetrics(params: {
  donor: SurplusAssessment
  recipient: StockForecast
  donorForecast: StockForecast
  medicine: Medicine
  route: TransportRoute
  batch: BatchRecord
  referenceDate: string
}) {
  const safetyDays = getSafetyThresholdDays(params.medicine.isEssential)
  const target = Math.ceil((safetyDays + 12) * params.recipient.effectiveDailyDemand)
  const needed = Math.max(0, target - params.recipient.currentStock)
  const quantity = Math.min(
    needed,
    params.donor.transferableUnits,
    params.batch.quantity,
    params.route.maxBatchUnits
  )
  const donorCoverAfterDays = computeCoverDays(
    params.donorForecast.currentStock - quantity,
    params.donorForecast.effectiveDailyDemand
  )
  const recipientCoverAfterDays = computeCoverDays(
    params.recipient.currentStock + quantity,
    params.recipient.effectiveDailyDemand
  )
  const rawShelf =
    diffDaysIso(params.batch.expiryDate, params.referenceDate) - params.route.transitHours / 24
  return {
    safetyDays,
    needed,
    quantity,
    donorCoverAfterDays,
    recipientCoverAfterDays,
    expiryAfterArrivalDays: Math.round(rawShelf * 10) / 10,
  }
}

function buildProposalResult(params: {
  donor: SurplusAssessment
  recipient: StockForecast
  medicine: Medicine
  batch: BatchRecord
  route: TransportRoute
  metrics: ReturnType<typeof computeCandidateMetrics>
  constraints: ConstraintCheck[]
  score: number
}): CandidateProposal {
  const { metrics: m } = params
  return {
    donorFacilityId: params.donor.facilityId,
    recipientFacilityId: params.recipient.facilityId,
    medicineId: params.medicine.id,
    batchId: params.batch.id,
    quantity: m.quantity,
    score: params.score,
    constraints: params.constraints,
    donorCoverAfterDays: m.donorCoverAfterDays,
    recipientCoverAfterDays: m.recipientCoverAfterDays,
    expiryAfterArrivalDays: m.expiryAfterArrivalDays,
    transitHours: params.route.transitHours,
    distanceKm: params.route.distanceKm,
  }
}

function evaluatePair(params: {
  donor: SurplusAssessment
  recipient: StockForecast
  donorForecast: StockForecast
  medicine: Medicine
  route: TransportRoute
  batches: BatchRecord[]
  expiryMap: Map<string, BatchExpiryAssessment>
  referenceDate: string
}): CandidateProposal | null {
  const batch = findBestTransferBatch({
    batches: params.batches,
    medicineId: params.medicine.id,
    facilityId: params.donor.facilityId,
    transitDays: params.route.transitHours / 24,
    referenceDate: params.referenceDate,
  })
  if (!batch) return null
  const metrics = computeCandidateMetrics({ ...params, batch })
  if (metrics.quantity <= 0) return null
  const constraints = buildConstraintChecks({
    ...metrics,
    batchQty: batch.quantity,
    route: params.route,
    requiresColdChain: params.medicine.requiresColdChain,
  })
  if (!constraints.every((item) => item.passed)) return null
  const atRiskUnits = params.expiryMap.get(batch.id)?.atRiskUnits ?? 0
  const score = scoreCandidate({
    ...metrics,
    atRiskUnits,
    distanceKm: params.route.distanceKm,
    isEssential: params.medicine.isEssential,
  })
  return buildProposalResult({ ...params, batch, metrics, constraints, score })
}

function collectForRecipient(params: {
  recipient: StockForecast
  medicine: Medicine
  surpluses: SurplusAssessment[]
  routes: TransportRoute[]
  fcMap: Map<string, StockForecast>
  batches: BatchRecord[]
  expMap: Map<string, BatchExpiryAssessment>
  referenceDate: string
}): CandidateProposal[] {
  return params.surpluses
    .filter((s) => s.medicineId === params.medicine.id && s.transferableUnits > 0)
    .flatMap((donor) => {
      const route = params.routes.find(
        (r) =>
          r.fromFacilityId === donor.facilityId && r.toFacilityId === params.recipient.facilityId
      )
      const donorForecast = params.fcMap.get(`${donor.facilityId}:${params.medicine.id}`)
      if (!route || !donorForecast) return []
      const candidate = evaluatePair({
        donor,
        recipient: params.recipient,
        donorForecast,
        medicine: params.medicine,
        route,
        batches: params.batches,
        expiryMap: params.expMap,
        referenceDate: params.referenceDate,
      })
      return candidate ? [candidate] : []
    })
}

export function matchTransfers(params: {
  medicines: Medicine[]
  forecasts: StockForecast[]
  surpluses: SurplusAssessment[]
  batches: BatchRecord[]
  expiryAssessments: BatchExpiryAssessment[]
  routes: TransportRoute[]
  referenceDate: string
}): CandidateProposal[] {
  const medMap = new Map(params.medicines.map((m) => [m.id, m]))
  const fcMap = new Map(params.forecasts.map((f) => [`${f.facilityId}:${f.medicineId}`, f]))
  const expMap = new Map(params.expiryAssessments.map((e) => [e.batchId, e]))
  const needy = params.forecasts.filter((f) => f.riskLevel === 'CRITICAL' || f.riskLevel === 'HIGH')
  const proposals = needy.flatMap((recipient) => {
    const medicine = medMap.get(recipient.medicineId)
    return medicine
      ? collectForRecipient({
          recipient,
          medicine,
          surpluses: params.surpluses,
          routes: params.routes,
          fcMap,
          batches: params.batches,
          expMap,
          referenceDate: params.referenceDate,
        })
      : []
  })
  return proposals.sort((a, b) => b.score - a.score).slice(0, PROPOSAL_SCORING.MAX_CANDIDATES)
}
