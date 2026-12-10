// Persistence contract implemented by the in-memory and Firestore stores.
import type {
  AiExplanationResult,
  AuditLogEntry,
  BatchRecord,
  NetworkDataset,
  TransferProposal,
} from '../types'

export interface CachedAiRecord {
  key: string
  expiresAt: number
  value: AiExplanationResult
}

export interface SupplyDataStore {
  /** Restores the seeded A/B/C stock and proposals; audit entries are never deleted. */
  resetDemoData(): Promise<void>
  getDataset(): Promise<NetworkDataset>
  saveProposal(proposal: TransferProposal): Promise<void>
  applyProposalDecision(params: {
    proposal: TransferProposal
    newBatch?: BatchRecord
    updatedDonorBatchQty?: number
  }): Promise<void>
  appendAuditLog(entry: AuditLogEntry): Promise<void>
  getCachedAi(key: string): Promise<AiExplanationResult | null>
  setCachedAi(key: string, value: AiExplanationResult, ttlMs: number): Promise<void>
}
