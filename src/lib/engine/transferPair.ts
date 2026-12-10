// Evaluates one donor/recipient pair against the six transfer constraints and scores valid candidates.
import { FORECAST_CONFIG, HOURS_PER_DAY, PROPOSAL_SCORING } from '../constants'
import type {
  BatchRecord,
  BlockedTransfer,
  ConstraintCheck,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransportRoute,
} from '../types'
import { diffDaysIso } from './dateUtils'
import { roundToTenth } from './rounding'
import { getSafetyThresholdDays } from './surplus'
import { buildTransferChecks, describeFirstFailure } from './transferChecks'
import { scoreCandidate } from './transferScoring'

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

export interface PairContext {
  donor: SurplusAssessment
  donorForecast: StockForecast
  recipient: StockForecast
  medicine: Medicine
  route: TransportRoute | undefined
  batch: BatchRecord
  atRiskUnits: number
  referenceDate: string
}

export type PairOutcome = { proposal: CandidateProposal } | { blocked: BlockedTransfer }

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

export function evaluatePair(ctx: PairContext): PairOutcome | null {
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
