// Firestore Admin SDK store adapter used when Firebase Admin credentials are configured.
import 'server-only'
import type { Firestore } from 'firebase-admin/firestore'
import { getAdminFirestore } from '../firebase/admin'
import type {
  AiExplanationResult,
  AuditLogEntry,
  BatchRecord,
  NetworkDataset,
  TransferProposal,
} from '../types'
import { DEMO_SEED_VERSION, restoreSeedRecords, writeInitialSeed } from './firestoreSeed'
import { buildSeededDataset } from './seedDataset'
import type { SupplyDataStore } from './storeTypes'
import {
  StoredAiCacheSchema,
  StoredAuditLogSchema,
  StoredBatchSchema,
  StoredProposalSchema,
} from './storedRecordSchemas'

/** Newest audit entries returned with the dashboard. */
const AUDIT_LOG_READ_LIMIT = 100

async function requireFirestore(): Promise<Firestore> {
  const db = await getAdminFirestore()
  if (!db) throw new Error('Firestore Admin unavailable')
  return db
}

function sortProposals(items: TransferProposal[]): TransferProposal[] {
  return [...items].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)
  )
}

/** Seeds an empty database, replaces records left by an older seed version, then reads the live records. */
async function ensureSeededFirestore(): Promise<NetworkDataset> {
  const db = await requireFirestore()
  const metaSnap = await db.collection('meta').doc('seed').get()
  const base = buildSeededDataset()
  if (!metaSnap.exists) {
    await writeInitialSeed(db, base)
    return base
  }
  if (metaSnap.data()?.version !== DEMO_SEED_VERSION) await restoreSeedRecords(db, base)
  const [batchesSnap, proposalsSnap, logsSnap] = await Promise.all([
    db.collection('batches').get(),
    db.collection('proposals').get(),
    db.collection('audit_logs').orderBy('timestamp', 'desc').limit(AUDIT_LOG_READ_LIMIT).get(),
  ])
  return {
    ...base,
    batches: batchesSnap.docs.map((doc) => StoredBatchSchema.parse(doc.data())),
    proposals: sortProposals(
      proposalsSnap.docs.map((doc) => StoredProposalSchema.parse(doc.data()))
    ),
    auditLogs: logsSnap.docs.map((doc) => StoredAuditLogSchema.parse(doc.data())),
  }
}

export const firestoreDataStore: SupplyDataStore = {
  /** Restores the simulated stock and proposals; the audit log keeps every earlier entry. */
  async resetDemoData(): Promise<void> {
    await restoreSeedRecords(await requireFirestore(), buildSeededDataset())
  },

  async getDataset(): Promise<NetworkDataset> {
    return ensureSeededFirestore()
  },

  async saveProposal(proposal: TransferProposal): Promise<void> {
    const db = await requireFirestore()
    await db.collection('proposals').doc(proposal.id).set(proposal)
  },

  async applyProposalDecision(params: {
    proposal: TransferProposal
    newBatch?: BatchRecord
    updatedDonorBatchQty?: number
  }): Promise<void> {
    const db = await requireFirestore()
    await db.runTransaction(async (tx) => {
      tx.set(db.collection('proposals').doc(params.proposal.id), params.proposal)
      if (typeof params.updatedDonorBatchQty === 'number') {
        tx.update(db.collection('batches').doc(params.proposal.batchId), {
          quantity: params.updatedDonorBatchQty,
        })
      }
      if (params.newBatch) tx.set(db.collection('batches').doc(params.newBatch.id), params.newBatch)
    })
  },

  async appendAuditLog(entry: AuditLogEntry): Promise<void> {
    const db = await requireFirestore()
    await db.collection('audit_logs').doc(entry.id).set(entry)
  },

  async getCachedAi(key: string): Promise<AiExplanationResult | null> {
    const db = await getAdminFirestore()
    if (!db) return null
    const snap = await db.collection('ai_cache').doc(key).get()
    if (!snap.exists) return null
    const record = StoredAiCacheSchema.safeParse(snap.data())
    if (!record.success || record.data.expiresAt < Date.now()) return null
    return { ...record.data.value, cached: true }
  },

  async setCachedAi(key: string, value: AiExplanationResult, ttlMs: number): Promise<void> {
    const db = await getAdminFirestore()
    if (!db || value.source !== 'gemini') return
    await db
      .collection('ai_cache')
      .doc(key)
      .set({ key, expiresAt: Date.now() + ttlMs, value })
  },
}
