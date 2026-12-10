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

export function filterRejectedWithoutStateChange(
  candidates: CandidateProposal[],
  existingProposals: TransferProposal[],
  batches: BatchRecord[],
  history: DailyConsumption[]
): CandidateProposal[] {
  return candidates.filter((candidate) => {
    const pairHash = computePairStateHash({
      donorFacilityId: candidate.donorFacilityId,
      recipientFacilityId: candidate.recipientFacilityId,
      medicineId: candidate.medicineId,
      batches,
      history,
    })
    const blocked = existingProposals.some(
      (existing) =>
        existing.donorFacilityId === candidate.donorFacilityId &&
        existing.recipientFacilityId === candidate.recipientFacilityId &&
        existing.medicineId === candidate.medicineId &&
        existing.status === 'REJECTED' &&
        existing.stateHash === pairHash
    )
    return !blocked
  })
}

export function isValidProposalTransition(
  currentStatus: ProposalStatus,
  nextStatus: 'APPROVED' | 'REJECTED'
): boolean {
  if (currentStatus !== 'PENDING') return false
  return nextStatus === 'APPROVED' || nextStatus === 'REJECTED'
}
