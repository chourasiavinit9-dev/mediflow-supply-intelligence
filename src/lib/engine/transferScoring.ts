// Pure donor-batch selection (FEFO) and proposal scoring for the transfer matcher.
import { EXPIRY_THRESHOLDS, HOURS_PER_DAY, PROPOSAL_SCORING } from '../constants'
import type { BatchRecord } from '../types'
import { diffDaysIso } from './dateUtils'

export interface DonorBatchQuery {
  batches: BatchRecord[]
  facilityId: string
  medicineId: string
  transitHours: number
  referenceDate: string
}

/** Earliest-expiring unexpired batch that still has useful shelf life on arrival (FEFO). */
export function pickDonorBatch(query: DonorBatchQuery): BatchRecord | null {
  const live = query.batches
    .filter(
      (batch) =>
        batch.facilityId === query.facilityId &&
        batch.medicineId === query.medicineId &&
        batch.quantity > 0 &&
        diffDaysIso(batch.expiryDate, query.referenceDate) > 0
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  const transitDays = query.transitHours / HOURS_PER_DAY
  const usable = live.find(
    (batch) =>
      diffDaysIso(batch.expiryDate, query.referenceDate) - transitDays >=
      EXPIRY_THRESHOLDS.MIN_POST_ARRIVAL_SHELF_LIFE_DAYS
  )
  return usable ?? live[0] ?? null
}

export interface ScoreInput {
  quantity: number
  needed: number
  atRiskUnits: number
  donorCoverAfterDays: number
  safetyDays: number
  distanceKm: number
  isEssential: boolean
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** 0..100: need coverage, expiry rescue, donor headroom, proximity, plus an essential-medicine bonus. */
export function scoreCandidate(input: ScoreInput): number {
  const fill = input.needed > 0 ? clampUnit(input.quantity / input.needed) : 0
  const rescue =
    input.atRiskUnits > 0
      ? clampUnit(input.quantity / input.atRiskUnits)
      : PROPOSAL_SCORING.UNKNOWN_EXPIRY_RESCUE_RATIO
  const headroom = clampUnit(
    (input.donorCoverAfterDays - input.safetyDays) / PROPOSAL_SCORING.COVER_SCORE_RANGE_DAYS
  )
  const proximity = clampUnit(1 - input.distanceKm / PROPOSAL_SCORING.MAX_DISTANCE_KM)
  const raw =
    fill * PROPOSAL_SCORING.QUANTITY_WEIGHT +
    rescue * PROPOSAL_SCORING.EXPIRY_RESCUE_WEIGHT +
    headroom * PROPOSAL_SCORING.DONOR_COVER_WEIGHT +
    proximity * PROPOSAL_SCORING.TRANSPORT_WEIGHT +
    (input.isEssential ? PROPOSAL_SCORING.ESSENTIAL_BONUS : 0)
  return Math.min(PROPOSAL_SCORING.MAX_SCORE, Math.round(raw))
}
