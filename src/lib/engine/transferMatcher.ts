// Pure donor/recipient matcher: ranks constraint-valid proposals and keeps blocked candidates visible.
import {
  FORECAST_CONFIG,
  HOURS_PER_DAY,
  MAX_BLOCKED_TRANSFERS,
  PROPOSAL_SCORING,
} from '../constants'
import type {
  BatchExpiryAssessment,
  BatchRecord,
  BlockedTransfer,
  ConstraintCheck,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransportRoute,
} from '../types'
import { diffDaysIso } from './dateUtils'
import { isShortage } from './reorderPoint'
import { roundToTenth } from './rounding'
import { getSafetyThresholdDays } from './surplus'
import { buildTransferChecks, describeFirstFailure } from './transferChecks'
import { pickDonorBatch, scoreCandidate } from './transferScoring'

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

export interface TransferMatchResult {
  proposals: CandidateProposal[]
  blocked: BlockedTransfer[]
}

export interface MatchParams {
  medicines: Medicine[]
  forecasts: StockForecast[]
  surpluses: SurplusAssessment[]
  batches: BatchRecord[]
  expiryAssessments: BatchExpiryAssessment[]
  routes: TransportRoute[]
  referenceDate: string
}

interface MatchLookups {
  medicineById: Map<string, Medicine>
  forecastByKey: Map<string, StockForecast>
  atRiskByBatch: Map<string, number>
}

interface PairContext {
  donor: SurplusAssessment
  donorForecast: StockForecast
  recipient: StockForecast
  medicine: Medicine
  route: TransportRoute | undefined
  batch: BatchRecord
  atRiskUnits: number
  referenceDate: string
}

type PairOutcome = { proposal: CandidateProposal } | { blocked: BlockedTransfer }

function coverDays(stockUnits: number, dailyDemand: number): number {
  if (dailyDemand <= 0) return FORECAST_CONFIG.NO_DEMAND_COVER_DAYS
  return roundToTenth(stockUnits / dailyDemand)
}

function neededUnits(recipient: StockForecast, safetyDays: number): number {
  const targetDays = safetyDays + PROPOSAL_SCORING.TARGET_COVER_BUFFER_DAYS
  const target = Math.ceil(targetDays * recipient.effectiveDailyDemand)
  return Math.max(0, target - recipient.currentStock)
}

/** Need, batch size and the donor's surplus bound the quantity; a zero-surplus donor is still evaluated. */
function chooseQuantity(ctx: PairContext, needed: number): number {
  const surplusLimit = ctx.donor.transferableUnits > 0 ? ctx.donor.transferableUnits : needed
  return Math.min(needed, ctx.batch.quantity, surplusLimit)
}

function computeMetrics(ctx: PairContext, quantity: number) {
  const transitDays = (ctx.route?.transitHours ?? 0) / HOURS_PER_DAY
  const shelfDays = diffDaysIso(ctx.batch.expiryDate, ctx.referenceDate) - transitDays
  return {
    donorCoverAfterDays: coverDays(
      ctx.donorForecast.currentStock - quantity,
      ctx.donorForecast.effectiveDailyDemand
    ),
    recipientCoverAfterDays: coverDays(
      ctx.recipient.currentStock + quantity,
      ctx.recipient.effectiveDailyDemand
    ),
    expiryAfterArrivalDays: roundToTenth(shelfDays),
  }
}

function toBlocked(ctx: PairContext, quantity: number, checks: ConstraintCheck[]): BlockedTransfer {
  return {
    donorFacilityId: ctx.donor.facilityId,
    recipientFacilityId: ctx.recipient.facilityId,
    medicineId: ctx.medicine.id,
    quantity,
    constraints: checks,
    blockedReason: describeFirstFailure(checks),
  }
}

interface EvaluatedPair {
  quantity: number
  needed: number
  safetyDays: number
  metrics: ReturnType<typeof computeMetrics>
}

function scorePair(ctx: PairContext, route: TransportRoute, pair: EvaluatedPair): number {
  return scoreCandidate({
    quantity: pair.quantity,
    needed: pair.needed,
    safetyDays: pair.safetyDays,
    atRiskUnits: ctx.atRiskUnits,
    donorCoverAfterDays: pair.metrics.donorCoverAfterDays,
    distanceKm: route.distanceKm,
    isEssential: ctx.medicine.isEssential,
  })
}

function toProposal(
  ctx: PairContext,
  route: TransportRoute,
  pair: EvaluatedPair,
  checks: ConstraintCheck[]
): CandidateProposal {
  const { quantity, metrics } = pair
  return {
    donorFacilityId: ctx.donor.facilityId,
    recipientFacilityId: ctx.recipient.facilityId,
    medicineId: ctx.medicine.id,
    batchId: ctx.batch.id,
    quantity,
    constraints: checks,
    score: scorePair(ctx, route, pair),
    transitHours: route.transitHours,
    distanceKm: route.distanceKm,
    ...metrics,
  }
}

function evaluatePair(ctx: PairContext): PairOutcome | null {
  const safetyDays = getSafetyThresholdDays(ctx.medicine.isEssential)
  const needed = neededUnits(ctx.recipient, safetyDays)
  const quantity = chooseQuantity(ctx, needed)
  if (quantity <= 0) return null
  const metrics = computeMetrics(ctx, quantity)
  const checks = buildTransferChecks({
    quantity,
    batchQuantity: ctx.batch.quantity,
    shelfDaysAfterArrival: metrics.expiryAfterArrivalDays,
    donorCoverAfterDays: metrics.donorCoverAfterDays,
    safetyDays,
    requiresColdChain: ctx.medicine.requiresColdChain,
    route: ctx.route,
  })
  if (ctx.route && checks.every((check) => check.passed)) {
    const pair = { quantity, needed, safetyDays, metrics }
    return { proposal: toProposal(ctx, ctx.route, pair, checks) }
  }
  return { blocked: toBlocked(ctx, quantity, checks) }
}

function buildLookups(params: MatchParams): MatchLookups {
  return {
    medicineById: new Map(params.medicines.map((medicine) => [medicine.id, medicine])),
    forecastByKey: new Map(params.forecasts.map((f) => [`${f.facilityId}:${f.medicineId}`, f])),
    atRiskByBatch: new Map(params.expiryAssessments.map((e) => [e.batchId, e.atRiskUnits])),
  }
}

function findRoute(params: MatchParams, from: string, to: string): TransportRoute | undefined {
  return params.routes.find((r) => r.fromFacilityId === from && r.toFacilityId === to)
}

function pickBatchFor(
  params: MatchParams,
  donor: SurplusAssessment,
  route: TransportRoute | undefined
): BatchRecord | null {
  return pickDonorBatch({
    batches: params.batches,
    facilityId: donor.facilityId,
    medicineId: donor.medicineId,
    transitHours: route?.transitHours ?? 0,
    referenceDate: params.referenceDate,
  })
}

function buildPairContext(
  params: MatchParams,
  lookups: MatchLookups,
  recipient: StockForecast,
  donor: SurplusAssessment
): PairContext | null {
  const medicine = lookups.medicineById.get(donor.medicineId)
  const donorForecast = lookups.forecastByKey.get(`${donor.facilityId}:${donor.medicineId}`)
  const route = findRoute(params, donor.facilityId, recipient.facilityId)
  const batch = pickBatchFor(params, donor, route)
  if (!medicine || !donorForecast || !batch) return null
  return {
    donor,
    donorForecast,
    recipient,
    medicine,
    route,
    batch,
    atRiskUnits: lookups.atRiskByBatch.get(batch.id) ?? 0,
    referenceDate: params.referenceDate,
  }
}

function evaluateDonor(
  params: MatchParams,
  lookups: MatchLookups,
  recipient: StockForecast,
  donor: SurplusAssessment
): PairOutcome[] {
  const ctx = buildPairContext(params, lookups, recipient, donor)
  const outcome = ctx ? evaluatePair(ctx) : null
  return outcome ? [outcome] : []
}

function evaluateRecipient(
  params: MatchParams,
  lookups: MatchLookups,
  recipient: StockForecast
): PairOutcome[] {
  const medicine = lookups.medicineById.get(recipient.medicineId)
  if (!medicine || !isShortage(recipient, medicine)) return []
  return params.surpluses
    .filter((s) => s.medicineId === recipient.medicineId && s.facilityId !== recipient.facilityId)
    .flatMap((donor) => evaluateDonor(params, lookups, recipient, donor))
}

function compareUrgency(a: StockForecast, b: StockForecast): number {
  const coverA = a.daysOfCover ?? FORECAST_CONFIG.NO_DEMAND_COVER_DAYS
  const coverB = b.daysOfCover ?? FORECAST_CONFIG.NO_DEMAND_COVER_DAYS
  return coverA - coverB
}

/** Ranked constraint-valid proposals plus the strongest blocked candidates, with every check shown. */
export function matchTransfers(params: MatchParams): TransferMatchResult {
  const lookups = buildLookups(params)
  const mostUrgentFirst = [...params.forecasts].sort(compareUrgency)
  const outcomes = mostUrgentFirst.flatMap((f) => evaluateRecipient(params, lookups, f))
  const proposals = outcomes.flatMap((o) => ('proposal' in o ? [o.proposal] : []))
  const blocked = outcomes.flatMap((o) => ('blocked' in o ? [o.blocked] : []))
  return {
    proposals: proposals
      .sort((a, b) => b.score - a.score)
      .slice(0, PROPOSAL_SCORING.MAX_CANDIDATES),
    blocked: blocked.slice(0, MAX_BLOCKED_TRANSFERS),
  }
}
