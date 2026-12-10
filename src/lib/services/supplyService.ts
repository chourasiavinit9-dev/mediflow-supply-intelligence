// Server-only supply intelligence orchestrator uniting RBAC, proposal lifecycle, and audit logs.
import 'server-only'
import { randomUUID } from 'node:crypto'
import { INPUT_LIMITS, SIMULATION_REFERENCE_DATE } from '../constants'
import { getSupplyStore } from '../data/store'
import {
  canDecideProposal,
  canRequestTransfer,
  computePairStateHash,
  hasRejectedRepeat,
  isDecidableProposal,
} from '../engine/decisionPolicy'
import { runDeterministicEngine, type EngineRunResult } from '../engine/networkEngine'
import { matchTransfers, type CandidateProposal } from '../engine/transferMatcher'
import { conflictError, forbiddenError, notFoundError } from '../errors'
import type { ProposalCreateRequest, ProposalDecisionRequest } from '../schemas'
import { sanitizeNoteInput } from '../security/sanitize'
import type {
  BatchRecord,
  DashboardSnapshot,
  NetworkDataset,
  TransferProposal,
  VerifiedActor,
} from '../types'
import { buildAuditEntry } from './auditEntry'
import { scopeSnapshotForActor } from './snapshotScope'

export async function getDashboardSnapshot(actor: VerifiedActor): Promise<DashboardSnapshot> {
  const dataset = await getSupplyStore().getDataset()
  return scopeSnapshotForActor(actor, dataset, runDeterministicEngine(dataset))
}

function findMatchingCandidate(
  dataset: NetworkDataset,
  engine: EngineRunResult,
  input: ProposalCreateRequest
): CandidateProposal {
  const candidate = matchTransfers({
    medicines: dataset.medicines,
    forecasts: engine.forecasts,
    surpluses: engine.surpluses,
    batches: dataset.batches,
    expiryAssessments: engine.expiryAssessments,
    routes: dataset.routes,
    referenceDate: SIMULATION_REFERENCE_DATE,
  }).find(
    (c) =>
      c.donorFacilityId === input.donorFacilityId &&
      c.recipientFacilityId === input.recipientFacilityId &&
      c.medicineId === input.medicineId
  )
  if (!candidate) {
    throw conflictError('No constraint-valid surplus or transport route supports this transfer')
  }
  return candidate
}

function assertRequestAuthorized(actor: VerifiedActor, input: ProposalCreateRequest): void {
  if (!canRequestTransfer(actor)) throw forbiddenError('Approvers cannot submit transfer requests')
  const involvesOwn =
    actor.facilityId === input.recipientFacilityId || actor.facilityId === input.donorFacilityId
  if (actor.role === 'PHARMACIST' && !involvesOwn) {
    throw forbiddenError('Pharmacists may only request transfers involving their assigned facility')
  }
}

function buildNewProposal(
  actor: VerifiedActor,
  candidate: CandidateProposal,
  pairHash: string,
  input: ProposalCreateRequest
): TransferProposal {
  return {
    id: `PRP-${randomUUID().slice(0, INPUT_LIMITS.PROPOSAL_ID_SUFFIX_LENGTH).toUpperCase()}`,
    ...candidate,
    quantity: input.quantity ? Math.min(input.quantity, candidate.quantity) : candidate.quantity,
    status: 'PENDING',
    stateHash: pairHash,
    createdBy: actor.name,
    createdAt: new Date().toISOString(),
    decidedBy: null,
    decidedAt: null,
    decisionNote: input.note ? sanitizeNoteInput(input.note) : null,
  }
}

function buildProposalCreatedAudit(actor: VerifiedActor, proposal: TransferProposal) {
  return buildAuditEntry({
    actor,
    eventType: 'PROPOSAL_CREATED',
    targetId: proposal.id,
    summary: `${proposal.donorFacilityId} -> ${proposal.recipientFacilityId} (${proposal.quantity} units ${proposal.medicineId})`,
  })
}

export async function createTransferProposal(
  actor: VerifiedActor,
  input: ProposalCreateRequest
): Promise<TransferProposal> {
  assertRequestAuthorized(actor, input)
  const store = getSupplyStore()
  const dataset = await store.getDataset()
  const candidate = findMatchingCandidate(dataset, runDeterministicEngine(dataset), input)
  const pairHash = computePairStateHash({
    ...input,
    batches: dataset.batches,
    history: dataset.consumptionHistory,
  })
  if (hasRejectedRepeat(dataset.proposals, input, pairHash)) {
    throw conflictError('Rejected proposal cannot be re-proposed without an inventory state change')
  }
  const proposal = buildNewProposal(actor, candidate, pairHash, input)
  await store.saveProposal(proposal)
  await store.appendAuditLog(buildProposalCreatedAudit(actor, proposal))
  return proposal
}

interface DecisionPayload {
  updated: TransferProposal
  newBatch?: BatchRecord
  updatedDonorBatchQty?: number
}

function buildTransferredBatch(existing: TransferProposal, donorBatch: BatchRecord): BatchRecord {
  return {
    id: `BAT-TRF-${existing.id}`,
    facilityId: existing.recipientFacilityId,
    medicineId: existing.medicineId,
    quantity: existing.quantity,
    expiryDate: donorBatch.expiryDate,
    lotNumber: `${donorBatch.lotNumber}-TRF`,
  }
}

function prepareDecisionPayload(
  actor: VerifiedActor,
  existing: TransferProposal,
  donorBatch: BatchRecord | undefined,
  input: ProposalDecisionRequest
): DecisionPayload {
  const isApproval = input.decision === 'APPROVED'
  if (isApproval && (!donorBatch || donorBatch.quantity < existing.quantity)) {
    throw conflictError('Donor batch no longer holds sufficient stock')
  }
  const updated: TransferProposal = {
    ...existing,
    status: input.decision,
    decidedBy: actor.name,
    decidedAt: new Date().toISOString(),
    decisionNote: sanitizeNoteInput(input.note),
  }
  if (!isApproval || !donorBatch) return { updated }
  return {
    updated,
    newBatch: buildTransferredBatch(existing, donorBatch),
    updatedDonorBatchQty: donorBatch.quantity - existing.quantity,
  }
}

function findDecidableProposal(
  proposals: TransferProposal[],
  proposalId: string
): TransferProposal {
  const existing = proposals.find((p) => p.id === proposalId)
  if (!existing) throw notFoundError('Transfer proposal not found')
  if (!isDecidableProposal(existing.status)) {
    throw conflictError('Proposal has already been decided')
  }
  return existing
}

export async function decideTransferProposal(
  actor: VerifiedActor,
  proposalId: string,
  input: ProposalDecisionRequest
): Promise<TransferProposal> {
  if (!canDecideProposal(actor)) {
    throw forbiddenError('Only an Authorised Approver can approve or reject proposals')
  }
  const store = getSupplyStore()
  const dataset = await store.getDataset()
  const existing = findDecidableProposal(dataset.proposals, proposalId)
  const donorBatch = dataset.batches.find((b) => b.id === existing.batchId)
  const payload = prepareDecisionPayload(actor, existing, donorBatch, input)
  await store.applyProposalDecision({ proposal: payload.updated, ...payload })
  await store.appendAuditLog(
    buildAuditEntry({
      actor,
      eventType: input.decision === 'APPROVED' ? 'PROPOSAL_APPROVED' : 'PROPOSAL_REJECTED',
      targetId: payload.updated.id,
      summary: `${input.decision}: ${existing.donorFacilityId} -> ${existing.recipientFacilityId} (${existing.quantity} units)`,
    })
  )
  return payload.updated
}
