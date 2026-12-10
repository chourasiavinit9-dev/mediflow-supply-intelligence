// Pure constraint-checked cross-facility transfer matcher and proposal ranker.
import { EXPIRY_THRESHOLDS, FORECAST_CONFIG, PROPOSAL_SCORING } from '../constants'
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
import { roundToTenth } from './rounding'
import { getSafetyThresholdDays } from './surplus'

const HOURS_PER_DAY = 24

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

interface CandidateMetrics {
  safetyDays: number
  needed: number
  quantity: number
  donorCoverAfterDays: number
  recipientCoverAfterDays: number
  expiryAfterArrivalDays: number
}

interface PairInput {
  donor: SurplusAssessment
  recipient: StockForecast
  donorForecast: StockForecast
  medicine: Medicine
  route: TransportRoute
  batches: BatchRecord[]
  expiryMap: Map<string, BatchExpiryAssessment>
  referenceDate: string
}

interface MatchContext {
  surpluses: SurplusAssessment[]
  routes: TransportRoute[]
  fcMap: Map<string, StockForecast>
  batches: BatchRecord[]
  expMap: Map<string, BatchExpiryAssessment>
  referenceDate: string
}

/** FEFO donor batch that still has shelf life left after transit. */
function findBestTransferBatch(params: {
  batches: BatchRecord[]
  medicineId: string
  facilityId: string
  transitDays: number
  referenceDate: string
}): BatchRecord | null {
  const usable = params.batches.filter(
    (batch) =>
      batch.facilityId === params.facilityId &&
      batch.medicineId === params.medicineId &&
      batch.quantity > 0 &&
      diffDaysIso(batch.expiryDate, params.referenceDate) - params.transitDays > 0
  )
  return usable.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0] ?? null
}

function checkStock(quantity: number, batchQty: number): ConstraintCheck {
  return {
    code: 'STOCK_AVAILABLE',
    label: 'Donor batch stock',
    passed: quantity > 0 && batchQty >= quantity,
    detail: `${quantity} / ${batchQty} units available`,
  }
}

function checkExpiry(expiryAfterArrivalDays: number): ConstraintCheck {
  return {
    code: 'EXPIRY_AFTER_ARRIVAL',
    label: 'Shelf life after arrival',
    passed: expiryAfterArrivalDays >= EXPIRY_THRESHOLDS.MIN_POST_ARRIVAL_SHELF_LIFE_DAYS,
    detail: `${expiryAfterArrivalDays.toFixed(1)}d remaining`,
  }
}

function checkDonorCover(coverAfterDays: number, safetyDays: number): ConstraintCheck {
  return {
    code: 'DONOR_SAFETY_COVER',
    label: 'Donor post-transfer cover',
    passed: coverAfterDays >= safetyDays,
    detail: `${coverAfterDays.toFixed(1)}d (min ${safetyDays}d)`,
  }
}

function checkTransport(
  quantity: number,
  route: TransportRoute,
  requiresColdChain: boolean
): ConstraintCheck {
  const coldChainOk = !requiresColdChain || route.supportsColdChain
  return {
    code: 'TRANSPORT_CAPACITY',
    label: 'Route & cold-chain capacity',
    passed: route.isAvailable && coldChainOk && quantity <= route.maxBatchUnits,
    detail: `${route.distanceKm}km, ${route.transitHours}h, cap ${route.maxBatchUnits}`,
  }
}

function computeCoverDays(stockUnits: number, dailyDemand: number): number {
  if (dailyDemand <= 0) return FORECAST_CONFIG.NO_DEMAND_COVER_DAYS
  return roundToTenth(stockUnits / dailyDemand)
}

function computeNeededUnits(recipient: StockForecast, safetyDays: number): number {
  const bufferedDays = safetyDays + PROPOSAL_SCORING.TARGET_COVER_BUFFER_DAYS
  const targetUnits = Math.ceil(bufferedDays * recipient.effectiveDailyDemand)
  return Math.max(0, targetUnits - recipient.currentStock)
}

function coverAfterChange(forecast: StockForecast, unitsDelta: number): number {
  return computeCoverDays(forecast.currentStock + unitsDelta, forecast.effectiveDailyDemand)
}

function computeShelfDaysAfterArrival(params: PairInput, batch: BatchRecord): number {
  const daysToExpiry = diffDaysIso(batch.expiryDate, params.referenceDate)
  return roundToTenth(daysToExpiry - params.route.transitHours / HOURS_PER_DAY)
}

function computeCandidateMetrics(params: PairInput & { batch: BatchRecord }): CandidateMetrics {
  const { donorForecast, recipient, route, batch } = params
  const safetyDays = getSafetyThresholdDays(params.medicine.isEssential)
  const needed = computeNeededUnits(recipient, safetyDays)
  const limits = [needed, params.donor.transferableUnits, batch.quantity, route.maxBatchUnits]
  const quantity = Math.min(...limits)
  return {
    safetyDays,
    needed,
    quantity,
    donorCoverAfterDays: coverAfterChange(donorForecast, -quantity),
    recipientCoverAfterDays: coverAfterChange(recipient, quantity),
    expiryAfterArrivalDays: computeShelfDaysAfterArrival(params, batch),
  }
}

function buildConstraintChecks(params: PairInput, batch: BatchRecord, m: CandidateMetrics) {
  return [
    checkStock(m.quantity, batch.quantity),
    checkExpiry(m.expiryAfterArrivalDays),
    checkDonorCover(m.donorCoverAfterDays, m.safetyDays),
    checkTransport(m.quantity, params.route, params.medicine.requiresColdChain),
  ]
}

function scoreCandidate(params: PairInput, batch: BatchRecord, m: CandidateMetrics): number {
  const atRiskUnits = params.expiryMap.get(batch.id)?.atRiskUnits ?? 0
  const fill = m.needed > 0 ? Math.min(1, m.quantity / m.needed) : 0
  const rescue =
    atRiskUnits > 0
      ? Math.min(1, m.quantity / atRiskUnits)
      : PROPOSAL_SCORING.UNKNOWN_EXPIRY_RESCUE_RATIO
  const coverHeadroom =
    (m.donorCoverAfterDays - m.safetyDays) / PROPOSAL_SCORING.COVER_SCORE_RANGE_DAYS
  const proximity = Math.max(0, 1 - params.route.distanceKm / PROPOSAL_SCORING.MAX_DISTANCE_KM)
  const raw =
    fill * PROPOSAL_SCORING.QUANTITY_WEIGHT +
    rescue * PROPOSAL_SCORING.EXPIRY_RESCUE_WEIGHT +
    Math.min(1, Math.max(0, coverHeadroom)) * PROPOSAL_SCORING.DONOR_COVER_WEIGHT +
    proximity * PROPOSAL_SCORING.TRANSPORT_WEIGHT +
    (params.medicine.isEssential ? PROPOSAL_SCORING.ESSENTIAL_BONUS : 0)
  return Math.min(PROPOSAL_SCORING.MAX_SCORE, Math.round(raw))
}

function findBatchForPair(params: PairInput): BatchRecord | null {
  return findBestTransferBatch({
    batches: params.batches,
    medicineId: params.medicine.id,
    facilityId: params.donor.facilityId,
    transitDays: params.route.transitHours / HOURS_PER_DAY,
    referenceDate: params.referenceDate,
  })
}

function toCandidateProposal(
  params: PairInput,
  batch: BatchRecord,
  metrics: CandidateMetrics,
  constraints: ConstraintCheck[]
): CandidateProposal {
  return {
    donorFacilityId: params.donor.facilityId,
    recipientFacilityId: params.recipient.facilityId,
    medicineId: params.medicine.id,
    batchId: batch.id,
    constraints,
    score: scoreCandidate(params, batch, metrics),
    quantity: metrics.quantity,
    donorCoverAfterDays: metrics.donorCoverAfterDays,
    recipientCoverAfterDays: metrics.recipientCoverAfterDays,
    expiryAfterArrivalDays: metrics.expiryAfterArrivalDays,
    transitHours: params.route.transitHours,
    distanceKm: params.route.distanceKm,
  }
}

function evaluatePair(params: PairInput): CandidateProposal | null {
  const batch = findBatchForPair(params)
  if (!batch) return null
  const metrics = computeCandidateMetrics({ ...params, batch })
  if (metrics.quantity <= 0) return null
  const constraints = buildConstraintChecks(params, batch, metrics)
  if (!constraints.every((check) => check.passed)) return null
  return toCandidateProposal(params, batch, metrics, constraints)
}

function evaluateDonor(
  donor: SurplusAssessment,
  ctx: MatchContext,
  recipient: StockForecast,
  medicine: Medicine
): CandidateProposal | null {
  const route = ctx.routes.find(
    (r) => r.fromFacilityId === donor.facilityId && r.toFacilityId === recipient.facilityId
  )
  const donorForecast = ctx.fcMap.get(`${donor.facilityId}:${medicine.id}`)
  if (!route || !donorForecast) return null
  const { batches, expMap: expiryMap, referenceDate } = ctx
  return evaluatePair({
    donor,
    recipient,
    donorForecast,
    medicine,
    route,
    batches,
    expiryMap,
    referenceDate,
  })
}

function collectForRecipient(
  ctx: MatchContext,
  recipient: StockForecast,
  medicine: Medicine
): CandidateProposal[] {
  return ctx.surpluses
    .filter((s) => s.medicineId === medicine.id && s.transferableUnits > 0)
    .flatMap((donor) => {
      const candidate = evaluateDonor(donor, ctx, recipient, medicine)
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
  const ctx: MatchContext = {
    surpluses: params.surpluses,
    routes: params.routes,
    fcMap: new Map(params.forecasts.map((f) => [`${f.facilityId}:${f.medicineId}`, f])),
    batches: params.batches,
    expMap: new Map(params.expiryAssessments.map((e) => [e.batchId, e])),
    referenceDate: params.referenceDate,
  }
  const needy = params.forecasts.filter((f) => f.riskLevel === 'CRITICAL' || f.riskLevel === 'HIGH')
  const proposals = needy.flatMap((recipient) => {
    const medicine = medMap.get(recipient.medicineId)
    return medicine ? collectForRecipient(ctx, recipient, medicine) : []
  })
  return proposals.sort((a, b) => b.score - a.score).slice(0, PROPOSAL_SCORING.MAX_CANDIDATES)
}
