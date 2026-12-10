// In-memory data store adapter for credential-free local and judge runs.
import 'server-only'
import type {
  AiExplanationResult,
  AuditLogEntry,
  BatchRecord,
  NetworkDataset,
  TransferProposal,
} from '../types'
import { buildSeededDataset } from './seedDataset'
import type { CachedAiRecord, SupplyDataStore } from './storeTypes'

let memoryDataset: NetworkDataset | null = null
const aiCache = new Map<string, CachedAiRecord>()

function ensureDataset(): NetworkDataset {
  if (!memoryDataset) memoryDataset = buildSeededDataset()
  return memoryDataset
}

function cloneDataset(dataset: NetworkDataset): NetworkDataset {
  return {
    facilities: dataset.facilities.map((f) => ({ ...f })),
    medicines: dataset.medicines.map((m) => ({ ...m })),
    batches: dataset.batches.map((b) => ({ ...b })),
    consumptionHistory: dataset.consumptionHistory.map((h) => ({ ...h })),
    routes: dataset.routes.map((r) => ({ ...r })),
    proposals: dataset.proposals.map((p) => ({
      ...p,
      constraints: p.constraints.map((c) => ({ ...c })),
    })),
    auditLogs: dataset.auditLogs.map((a) => ({ ...a })),
  }
}

/** Drops proposals, audit entries, cached AI and edits so the next read rebuilds the seeded dataset. */
export function resetMemoryStore(): void {
  memoryDataset = null
  aiCache.clear()
}

export const memoryDataStore: SupplyDataStore = {
  async resetDemoData(): Promise<boolean> {
    resetMemoryStore()
    return true
  },

  async getDataset(): Promise<NetworkDataset> {
    return cloneDataset(ensureDataset())
  },

  async saveProposal(proposal: TransferProposal): Promise<void> {
    const dataset = ensureDataset()
    dataset.proposals.unshift(proposal)
  },

  async applyProposalDecision(params: {
    proposal: TransferProposal
    newBatch?: BatchRecord
    updatedDonorBatchQty?: number
  }): Promise<void> {
    const dataset = ensureDataset()
    const idx = dataset.proposals.findIndex((p) => p.id === params.proposal.id)
    if (idx >= 0) dataset.proposals[idx] = params.proposal
    if (typeof params.updatedDonorBatchQty === 'number') {
      const donorBatch = dataset.batches.find((b) => b.id === params.proposal.batchId)
      if (donorBatch) donorBatch.quantity = params.updatedDonorBatchQty
    }
    if (params.newBatch) dataset.batches.push(params.newBatch)
  },

  async appendAuditLog(entry: AuditLogEntry): Promise<void> {
    const dataset = ensureDataset()
    dataset.auditLogs.unshift(entry)
  },

  async getCachedAi(key: string): Promise<AiExplanationResult | null> {
    const record = aiCache.get(key)
    if (!record) return null
    if (record.expiresAt < Date.now()) {
      aiCache.delete(key)
      return null
    }
    return { ...record.value, cached: true }
  },

  async setCachedAi(key: string, value: AiExplanationResult, ttlMs: number): Promise<void> {
    if (value.source !== 'gemini') return
    aiCache.set(key, { key, expiresAt: Date.now() + ttlMs, value })
  },
}
