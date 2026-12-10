// Deterministic initial dataset: the simulated network plus the engine's first transfer proposals.
import { SIMULATION_REFERENCE_DATE } from '../constants'
import { computePairStateHash } from '../engine/decisionPolicy'
import { runDeterministicEngine } from '../engine/networkEngine'
import { createSimulatedNetworkSeed, type SimulatedNetworkSeed } from '../engine/simulatedData'
import { matchTransfers, type CandidateProposal } from '../engine/transferMatcher'
import type { AuditLogEntry, NetworkDataset, TransferProposal } from '../types'

const PROPOSAL_NUMBER_DIGITS = 3
const SEED_AUDIT_ENTRIES = 3
const SEED_ACTOR_NAME = 'MediFlow Deterministic Engine'

function buildSeedProposals(
  seed: SimulatedNetworkSeed,
  candidates: CandidateProposal[]
): TransferProposal[] {
  const createdAt = `${SIMULATION_REFERENCE_DATE}T08:00:00.000Z`
  return candidates.map((candidate, index) => ({
    id: `PRP-${String(index + 1).padStart(PROPOSAL_NUMBER_DIGITS, '0')}`,
    ...candidate,
    status: 'PENDING',
    stateHash: computePairStateHash({
      ...candidate,
      batches: seed.batches,
      history: seed.consumptionHistory,
    }),
    createdBy: 'system-engine',
    createdAt,
    decidedBy: null,
    decidedAt: null,
    decisionNote: null,
  }))
}

function buildSeedAuditLogs(proposals: TransferProposal[]): AuditLogEntry[] {
  return proposals.slice(0, SEED_AUDIT_ENTRIES).map((proposal, index) => ({
    id: `AUD-INIT-${index + 1}`,
    eventType: 'PROPOSAL_CREATED',
    actorUid: 'system-engine',
    actorName: SEED_ACTOR_NAME,
    actorRole: 'SUPPLY_MANAGER',
    targetId: proposal.id,
    summary: `Initial proposal ${proposal.donorFacilityId} -> ${proposal.recipientFacilityId} (${proposal.quantity} units ${proposal.medicineId})`,
    timestamp: proposal.createdAt,
  }))
}

export function buildSeededDataset(): NetworkDataset {
  const seed = createSimulatedNetworkSeed()
  const engine = runDeterministicEngine({ ...seed, proposals: [], auditLogs: [] })
  const candidates = matchTransfers({
    medicines: seed.medicines,
    forecasts: engine.forecasts,
    surpluses: engine.surpluses,
    batches: seed.batches,
    expiryAssessments: engine.expiryAssessments,
    routes: seed.routes,
    referenceDate: SIMULATION_REFERENCE_DATE,
  })
  const proposals = buildSeedProposals(seed, candidates)
  return { ...seed, proposals, auditLogs: buildSeedAuditLogs(proposals) }
}
