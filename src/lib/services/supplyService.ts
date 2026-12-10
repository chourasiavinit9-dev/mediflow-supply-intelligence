// Server-only supply intelligence orchestrator uniting RBAC, proposal lifecycle, and audit logs.
import 'server-only'
import { randomUUID } from 'node:crypto'
import { SIMULATION_REFERENCE_DATE } from '../constants'
import { getSupplyStore } from '../data/store'
import type { NetworkDataset } from '../data/storeTypes'
import {
  canDecideProposal,
  canRequestTransfer,
  computePairStateHash,
  isValidProposalTransition,
} from '../engine/decisionPolicy'
import { matchTransfers, type CandidateProposal } from '../engine/transferMatcher'
import { conflictError, forbiddenError, notFoundError } from '../errors'
import type { ProposalCreateRequest, ProposalDecisionRequest } from '../schemas'
import { sanitizeNoteInput } from '../security/sanitize'
import type {
  AuditLogEntry,
  BatchRecord,
  DashboardSnapshot,
  TransferProposal,
  VerifiedActor,
} from '../types'
import { runDeterministicEngine, scopeSnapshotForActor, type EngineRunResult } from './engineRunner'

export async function getDashboardSnapshot(actor: VerifiedActor): Promise<DashboardSnapshot> {
  const dataset = await getSupplyStore().getDataset()
  return scopeSnapshotForActor(actor, dataset, runDeterministicEngine(dataset))
}

function buildAuditEntry(params: {
  actor: VerifiedActor
  eventType: AuditLogEntry['eventType']
  targetId: string
  summary: string
}): AuditLogEntry {
  return {
    id: `AUD-${randomUUID().slice(0, 8)}`,
    eventType: params.eventType,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    targetId: params.targetId,
    summary: params.summary,
    timestamp: new Date().toISOString(),
  }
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
    id: `PRP-${randomUUID().slice(0, 6).toUpperCase()}`,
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

export async function createTransferProposal(
  actor: VerifiedActor,
  input: ProposalCreateRequest
): Promise<TransferProposal> {
  assertRequestAuthorized(actor, input)
  const store = getSupplyStore()
  const dataset = await store.getDataset()
  const candidate = findMatchingCandidate(dataset, runDeterministicEngine(dataset), input)
  const pairHash = computePairStateHash({
    donorFacilityId: input.donorFacilityId,
    recipientFacilityId: input.recipientFacilityId,
    medicineId: input.medicineId,
    batches: dataset.batches,
    history: dataset.consumptionHistory,
  })
  const blocked = dataset.proposals.some(
    (p) =>
      p.donorFacilityId === input.donorFacilityId &&
      p.recipientFacilityId === input.recipientFacilityId &&
      p.medicineId === input.medicineId &&
      p.status === 'REJECTED' &&
      p.stateHash === pairHash
  )
  if (blocked) {
    throw conflictError('Rejected proposal cannot be re-proposed without an inventory state change')
  }
  const proposal = buildNewProposal(actor, candidate, pairHash, input)
  await store.saveProposal(proposal)
  await store.appendAuditLog(
    buildAuditEntry({
      actor,
      eventType: 'PROPOSAL_CREATED',
      targetId: proposal.id,
      summary: `${proposal.donorFacilityId} -> ${proposal.recipientFacilityId} (${proposal.quantity} units ${proposal.medicineId})`,
    })
  )
  return proposal
}

function prepareDecisionPayload(
  actor: VerifiedActor,
  existing: TransferProposal,
  donorBatch: BatchRecord | undefined,
  input: ProposalDecisionRequest
) {
  if (input.decision === 'APPROVED' && (!donorBatch || donorBatch.quantity < existing.quantity)) {
    throw conflictError('Donor batch no longer holds sufficient stock')
  }
  const updated: TransferProposal = {
    ...existing,
    status: input.decision,
    decidedBy: actor.name,
    decidedAt: new Date().toISOString(),
    decisionNote: sanitizeNoteInput(input.note),
  }
  const isApproved = input.decision === 'APPROVED' && donorBatch
  const newBatch: BatchRecord | undefined = isApproved
    ? {
        id: `BAT-TRF-${existing.id}`,
        facilityId: existing.recipientFacilityId,
        medicineId: existing.medicineId,
        quantity: existing.quantity,
        expiryDate: donorBatch.expiryDate,
        lotNumber: `${donorBatch.lotNumber}-TRF`,
      }
    : undefined
  return {
    updated,
    newBatch,
    updatedDonorBatchQty: isApproved ? donorBatch.quantity - existing.quantity : undefined,
  }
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
  const existing = dataset.proposals.find((p) => p.id === proposalId)
  if (!existing) throw notFoundError('Transfer proposal not found')
  if (!isValidProposalTransition(existing.status, input.decision)) {
    throw conflictError('Proposal has already been decided')
  }
  const payload = prepareDecisionPayload(
    actor,
    existing,
    dataset.batches.find((b) => b.id === existing.batchId),
    input
  )
  await store.applyProposalDecision({ proposal: payload.updated, ...payload })
  await store.appendAuditLog(
    buildAuditEntry({
      actor,
      eventType: input.decision === 'APPROVED' ? 'PROPOSAL_APPROVED' : 'PROPOSAL_REJECTED',
      targetId: payload.updated.id,
      summary: `${input.decision}: ${payload.updated.donorFacilityId} -> ${payload.updated.recipientFacilityId} (${payload.updated.quantity} units)`,
    })
  )
  return payload.updated
}
