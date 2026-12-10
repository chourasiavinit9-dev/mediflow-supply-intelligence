// Pure donor/recipient matcher: ranks constraint-valid proposals and keeps blocked candidates visible.
import { FORECAST_CONFIG, MAX_BLOCKED_TRANSFERS, PROPOSAL_SCORING } from '../constants'
import type {
  BatchExpiryAssessment,
  BatchRecord,
  BlockedTransfer,
  Medicine,
  StockForecast,
  SurplusAssessment,
  TransportRoute,
} from '../types'
import { isShortage } from './reorderPoint'
import { pickDonorBatch } from './transferScoring'
import {
  evaluatePair,
  type CandidateProposal,
  type PairContext,
  type PairOutcome,
} from './transferPair'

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
