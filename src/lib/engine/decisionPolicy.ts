// Context-to-decision RBAC policy and rejection state-change guards.
import type {
  BatchRecord,
  DailyConsumption,
  ProposalStatus,
  TransferProposal,
  VerifiedActor,
} from '../types'
import { fnv1a32 } from './hashUtils'
import type { CandidateProposal } from './transferMatcher'

export function canViewFacility(actor: VerifiedActor, facilityId: string): boolean {
  if (actor.role === 'SUPPLY_MANAGER' || actor.role === 'APPROVER') return true
  return actor.facilityId === facilityId
}

export function canRequestTransfer(actor: VerifiedActor): boolean {
  return actor.role === 'PHARMACIST' || actor.role === 'SUPPLY_MANAGER'
}

export function canDecideProposal(actor: VerifiedActor): boolean {
  return actor.role === 'APPROVER'
}

export function computePairStateHash(params: {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
  batches: BatchRecord[]
  history: DailyConsumption[]
}): string {
  const relevantBatches = params.batches
    .filter(
      (b) =>
        b.medicineId === params.medicineId &&
        (b.facilityId === params.donorFacilityId || b.facilityId === params.recipientFacilityId)
    )
    .map((b) => `${b.id}:${b.quantity}:${b.expiryDate}`)
    .sort()
  const recentHistoryCount = params.history.filter(
    (h) =>
      h.medicineId === params.medicineId &&
      (h.facilityId === params.donorFacilityId || h.facilityId === params.recipientFacilityId)
  ).length
  return fnv1a32(`${relevantBatches.join('|')}#${recentHistoryCount}`)
}

interface ProposalPair {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
}

/** True when this exact pair was already rejected under the same inventory/consumption state. */
export function hasRejectedRepeat(
  existingProposals: TransferProposal[],
  pair: ProposalPair,
  pairHash: string
): boolean {
  return existingProposals.some(
    (existing) =>
      existing.donorFacilityId === pair.donorFacilityId &&
      existing.recipientFacilityId === pair.recipientFacilityId &&
      existing.medicineId === pair.medicineId &&
      existing.status === 'REJECTED' &&
      existing.stateHash === pairHash
  )
}

export function filterRejectedWithoutStateChange(
  candidates: CandidateProposal[],
  existingProposals: TransferProposal[],
  batches: BatchRecord[],
  history: DailyConsumption[]
): CandidateProposal[] {
  return candidates.filter((candidate) => {
    const pairHash = computePairStateHash({ ...candidate, batches, history })
    return !hasRejectedRepeat(existingProposals, candidate, pairHash)
  })
}

export function isDecidableProposal(currentStatus: ProposalStatus): boolean {
  return currentStatus === 'PENDING'
}
