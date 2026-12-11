// Pure avoidable-wastage figures: units likely to expire unused, their cost, and how much proposed transfers prevent.
import type { BatchExpiryAssessment, Medicine, ProposalStatus, TransferProposal } from '@/lib/types'
import { chooseForm, countLabel } from './copy'

export interface WastageSummary {
  avoidableUnits: number
  avoidableCostUsd: number
  atRiskBatches: number
  preventedUnits: number
  remainingUnits: number
  /** Units each proposed transfer saves from expiry, keyed by proposal id. */
  preventedByProposal: Map<string, number>
  /** Units saved from each batch by proposed transfers, keyed by batch id. */
  preventedByBatch: Map<string, number>
}

/** Expired stock can no longer be saved, so only unexpired at-risk units count as avoidable. */
function avoidableBatches(assessments: BatchExpiryAssessment[]): BatchExpiryAssessment[] {
  return assessments.filter((batch) => batch.daysToExpiry > 0 && batch.atRiskUnits > 0)
}

function allocatePrevention(
  proposals: TransferProposal[],
  atRiskByBatch: Map<string, number>
): Pick<WastageSummary, 'preventedByProposal' | 'preventedByBatch'> {
  const preventedByProposal = new Map<string, number>()
  const preventedByBatch = new Map<string, number>()
  for (const proposal of proposals.filter((item) => item.status === 'PROPOSED')) {
    const stillAtRisk =
      (atRiskByBatch.get(proposal.batchId) ?? 0) - (preventedByBatch.get(proposal.batchId) ?? 0)
    const saved = Math.max(0, Math.min(proposal.quantity, stillAtRisk))
    preventedByProposal.set(proposal.id, saved)
    preventedByBatch.set(proposal.batchId, (preventedByBatch.get(proposal.batchId) ?? 0) + saved)
  }
  return { preventedByProposal, preventedByBatch }
}

function costOf(batches: BatchExpiryAssessment[], medicines: Medicine[]): number {
  const unitCost = new Map(medicines.map((medicine) => [medicine.id, medicine.unitCostUsd]))
  const total = batches.reduce(
    (sum, batch) => sum + batch.atRiskUnits * (unitCost.get(batch.medicineId) ?? 0),
    0
  )
  return Math.round(total)
}

export function buildWastageSummary(params: {
  assessments: BatchExpiryAssessment[]
  medicines: Medicine[]
  proposals: TransferProposal[]
}): WastageSummary {
  const batches = avoidableBatches(params.assessments)
  const avoidableUnits = batches.reduce((sum, batch) => sum + batch.atRiskUnits, 0)
  const prevention = allocatePrevention(
    params.proposals,
    new Map(batches.map((batch) => [batch.batchId, batch.atRiskUnits]))
  )
  const preventedUnits = [...prevention.preventedByBatch.values()].reduce((a, b) => a + b, 0)
  return {
    avoidableUnits,
    avoidableCostUsd: costOf(batches, params.medicines),
    atRiskBatches: batches.length,
    preventedUnits,
    remainingUnits: avoidableUnits - preventedUnits,
    ...prevention,
  }
}

/** Plain sentence for a proposal card; never shows a bare "0 of 0" when there is nothing to save. */
export function describeWastagePrevented(params: {
  status: ProposalStatus
  preventedUnits: number
  batchAtRiskUnits: number
}): string {
  if (params.batchAtRiskUnits === 0) {
    return 'No near-expiry stock in this batch: this transfer covers a shortage.'
  }
  if (params.status !== 'PROPOSED') {
    return `Wastage figures count proposed transfers only; this one is ${params.status}.`
  }
  if (params.preventedUnits === 0) {
    return `The ${countLabel(params.batchAtRiskUnits, 'unit')} likely to expire unused in this batch ${chooseForm(params.batchAtRiskUnits, 'is', 'are')} already covered by another proposed transfer.`
  }
  return `Wastage prevented: ${params.preventedUnits} of the ${countLabel(params.batchAtRiskUnits, 'unit')} likely to expire unused in this batch`
}
