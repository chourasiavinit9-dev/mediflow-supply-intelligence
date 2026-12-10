// FEFO batch expiry risk assessment and per-batch recommended action engine.
import { EXPIRY_THRESHOLDS } from '../constants'
import type { BatchExpiryAssessment, BatchRecord, ExpiryAction } from '../types'
import { diffDaysIso } from './dateUtils'
import { roundToTenth } from './rounding'

function classifyExpiryAction(daysToExpiry: number, atRiskUnits: number): ExpiryAction {
  if (daysToExpiry <= 0) return 'EXPIRED_DISPOSE'
  if (atRiskUnits > 0 && daysToExpiry > EXPIRY_THRESHOLDS.DISCOUNT_WINDOW_DAYS)
    return 'TRANSFER_OUT'
  if (atRiskUnits > 0) return 'DISCOUNT_OR_RETURN'
  if (daysToExpiry <= EXPIRY_THRESHOLDS.USE_FIRST_HORIZON_DAYS) return 'USE_FIRST'
  return 'MONITOR'
}

function buildAssessment(
  batch: BatchRecord,
  metrics: {
    daysToExpiry: number
    projectedConsumedBeforeExpiry: number
    atRiskUnits: number
    action: ExpiryAction
  }
): BatchExpiryAssessment {
  return {
    batchId: batch.id,
    lotNumber: batch.lotNumber,
    facilityId: batch.facilityId,
    medicineId: batch.medicineId,
    quantity: batch.quantity,
    expiryDate: batch.expiryDate,
    ...metrics,
  }
}

function assessExpiredBatch(batch: BatchRecord, daysToExpiry: number): BatchExpiryAssessment {
  return buildAssessment(batch, {
    daysToExpiry,
    projectedConsumedBeforeExpiry: 0,
    atRiskUnits: batch.quantity,
    action: 'EXPIRED_DISPOSE',
  })
}

function assessSingleBatch(
  batch: BatchRecord,
  dailyDemand: number,
  referenceDate: string,
  consumedBeforeBatch: number
): { assessment: BatchExpiryAssessment; nextConsumed: number } {
  const daysToExpiry = diffDaysIso(batch.expiryDate, referenceDate)
  if (daysToExpiry <= 0) {
    return {
      assessment: assessExpiredBatch(batch, daysToExpiry),
      nextConsumed: consumedBeforeBatch,
    }
  }
  const capacity = Math.max(0, daysToExpiry * dailyDemand - consumedBeforeBatch)
  const projected = Math.min(batch.quantity, roundToTenth(capacity))
  const atRiskUnits = Math.max(0, Math.round(batch.quantity - projected))
  const action = classifyExpiryAction(daysToExpiry, atRiskUnits)
  const metrics = { daysToExpiry, projectedConsumedBeforeExpiry: projected, atRiskUnits, action }
  return {
    assessment: buildAssessment(batch, metrics),
    nextConsumed: consumedBeforeBatch + projected,
  }
}

export function assessFacilityMedicineExpiry(params: {
  batches: BatchRecord[]
  effectiveDailyDemand: number
  referenceDate: string
}): BatchExpiryAssessment[] {
  const sorted = [...params.batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
  let consumed = 0
  return sorted.map((batch) => {
    const step = assessSingleBatch(
      batch,
      params.effectiveDailyDemand,
      params.referenceDate,
      consumed
    )
    consumed = step.nextConsumed
    return step.assessment
  })
}
