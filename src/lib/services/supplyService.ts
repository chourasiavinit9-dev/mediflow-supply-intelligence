// Server-only supply intelligence orchestrator uniting RBAC, proposal lifecycle, and audit logs.
import 'server-only'
import { randomUUID } from 'node:crypto'
import { INPUT_LIMITS } from '../constants'
import { getSupplyStore } from '../data/store'
import {
  canDecideProposal,
  canRequestTransfer,
  computePairStateHash,
  hasRejectedRepeat,
  isDecidableProposal,
} from '../engine/decisionPolicy'
import { runDeterministicEngine, type EngineRunResult } from '../engine/networkEngine'
import type { CandidateProposal } from '../engine/transferPair'
import { conflictError, forbiddenError, notFoundError } from '../errors'
import type { ProposalCreateRequest, ProposalDecisionRequest } from '../schemas'
import { sanitizeNoteInput } from '../security/sanitize'
import type {
  AuditLogEntry,
  BatchRecord,
  DashboardSnapshot,
  NetworkDataset,
  TransferProposal,
  VerifiedActor,
} from '../types'
import { buildAuditEntry } from './auditEntry'
import { scopeSnapshotForActor } from './snapshotScope'

function snapshotForDataset(actor: VerifiedActor, dataset: NetworkDataset): DashboardSnapshot {
  return scopeSnapshotForActor(actor, dataset, runDeterministicEngine(dataset))
}

function withPrependedAudit(dataset: NetworkDataset, entry: AuditLogEntry): NetworkDataset {
  if (dataset.auditLogs[0]?.id === entry.id) return dataset
  return { ...dataset, auditLogs: [entry, ...dataset.auditLogs] }
}

export async function getDashboardSnapshot(actor: VerifiedActor): Promise<DashboardSnapshot> {
  return snapshotForDataset(actor, await getSupplyStore().getDataset())
}

export async function getDemoSwitchSnapshot(
  actor: VerifiedActor,
  auditEntry: AuditLogEntry
): Promise<DashboardSnapshot> {
  const store = getSupplyStore()
  const [, dataset] = await Promise.all([store.appendAuditLog(auditEntry), store.getDataset()])
  return snapshotForDataset(actor, withPrependedAudit(dataset, auditEntry))
}

interface PairRef {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
}

function samePair(item: PairRef, input: ProposalCreateRequest): boolean {
  return (
    item.donorFacilityId === input.donorFacilityId &&
    item.recipientFacilityId === input.recipientFacilityId &&
    item.medicineId === input.medicineId
  )
}

function conflictReasonFor(engine: EngineRunResult, input: ProposalCreateRequest): string {
  const blocked = engine.transfers.blocked.find((item) => samePair(item, input))
  if (blocked) return `Transfer blocked: ${blocked.blockedReason}`
  const target = engine.forecasts.find(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  if (target && target.riskLevel !== 'CRITICAL' && target.riskLevel !== 'HIGH') {
    return `${input.recipientFacilityId} is at ${target.riskLevel} risk (only CRITICAL or HIGH shortages qualify)`
  }
  const donor = engine.surpluses.find(
    (s) => s.facilityId === input.donorFacilityId && s.medicineId === input.medicineId
  )
  if (donor && donor.transferableUnits <= 0) {
    return `${input.donorFacilityId} holds no transferable surplus above its ${donor.safetyStockUnits}-unit safety reserve`
  }
  return 'No constraint-valid surplus or transport route supports this transfer'
}

function findMatchingCandidate(
  engine: EngineRunResult,
  input: ProposalCreateRequest
): CandidateProposal {
  const candidate = engine.transfers.proposals.find((item) => samePair(item, input))
  if (!candidate) throw conflictError(conflictReasonFor(engine, input))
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
    status: 'PROPOSED',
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
    summary: `PROPOSED: ${proposal.donorFacilityId} -> ${proposal.recipientFacilityId} (${proposal.quantity} units ${proposal.medicineId})`,
  })
}

function buildCreateDataset(
  dataset: NetworkDataset,
  proposal: TransferProposal,
  auditEntry: AuditLogEntry
): NetworkDataset {
  return {
    ...dataset,
    proposals: [proposal, ...dataset.proposals],
    auditLogs: [auditEntry, ...dataset.auditLogs],
  }
}

export async function createTransferProposal(
  actor: VerifiedActor,
  input: ProposalCreateRequest
): Promise<{ proposal: TransferProposal; snapshot: DashboardSnapshot }> {
  assertRequestAuthorized(actor, input)
  const store = getSupplyStore()
  const dataset = await store.getDataset()
  const candidate = findMatchingCandidate(runDeterministicEngine(dataset), input)
  const pairHash = computePairStateHash({
    ...input,
    batches: dataset.batches,
    history: dataset.consumptionHistory,
  })
  if (hasRejectedRepeat(dataset.proposals, input, pairHash)) {
    throw conflictError('Rejected proposal cannot be re-proposed without an inventory state change')
  }
  const proposal = buildNewProposal(actor, candidate, pairHash, input)
  const auditEntry = buildProposalCreatedAudit(actor, proposal)
  await Promise.all([store.saveProposal(proposal), store.appendAuditLog(auditEntry)])
  const nextDataset = buildCreateDataset(dataset, proposal, auditEntry)
  return { proposal, snapshot: snapshotForDataset(actor, nextDataset) }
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
    decisionNote: input.note ? sanitizeNoteInput(input.note) : null,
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

function decisionAuditSummary(existing: TransferProposal, updated: TransferProposal): string {
  const route = `${existing.donorFacilityId} -> ${existing.recipientFacilityId} (${existing.quantity} units)`
  const reason = updated.decisionNote ? ` Reason: ${updated.decisionNote}` : ''
  return `${updated.status}: ${route}.${reason}`
}

function applyDecisionToBatches(
  batches: BatchRecord[],
  updated: TransferProposal,
  payload: DecisionPayload
): BatchRecord[] {
  const remainingQty = payload.updatedDonorBatchQty
  const adjusted =
    typeof remainingQty === 'number'
      ? batches.map((b) => (b.id === updated.batchId ? { ...b, quantity: remainingQty } : b))
      : batches
  return payload.newBatch ? [...adjusted, payload.newBatch] : adjusted
}

function buildDecisionAudit(
  actor: VerifiedActor,
  existing: TransferProposal,
  updated: TransferProposal
): AuditLogEntry {
  return buildAuditEntry({
    actor,
    eventType: updated.status === 'APPROVED' ? 'PROPOSAL_APPROVED' : 'PROPOSAL_REJECTED',
    targetId: updated.id,
    summary: decisionAuditSummary(existing, updated),
  })
}

function buildDecisionDataset(
  dataset: NetworkDataset,
  payload: DecisionPayload,
  auditEntry: AuditLogEntry
): NetworkDataset {
  return {
    ...dataset,
    batches: applyDecisionToBatches(dataset.batches, payload.updated, payload),
    proposals: dataset.proposals.map((p) => (p.id === payload.updated.id ? payload.updated : p)),
    auditLogs: [auditEntry, ...dataset.auditLogs],
  }
}

export async function decideTransferProposal(
  actor: VerifiedActor,
  proposalId: string,
  input: ProposalDecisionRequest
): Promise<{ proposal: TransferProposal; snapshot: DashboardSnapshot }> {
  if (!canDecideProposal(actor)) {
    throw forbiddenError('Only an Authorised Approver can approve or reject proposals')
  }
  const store = getSupplyStore()
  const dataset = await store.getDataset()
  const existing = findDecidableProposal(dataset.proposals, proposalId)
  const donorBatch = dataset.batches.find((b) => b.id === existing.batchId)
  const payload = prepareDecisionPayload(actor, existing, donorBatch, input)
  const auditEntry = buildDecisionAudit(actor, existing, payload.updated)
  await Promise.all([
    store.applyProposalDecision({ proposal: payload.updated, ...payload }),
    store.appendAuditLog(auditEntry),
  ])
  const nextDataset = buildDecisionDataset(dataset, payload, auditEntry)
  return { proposal: payload.updated, snapshot: snapshotForDataset(actor, nextDataset) }
}
