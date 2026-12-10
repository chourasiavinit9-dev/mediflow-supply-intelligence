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
import { buildSeededDataset } from './seedDataset'
import type { SupplyDataStore } from './storeTypes'
import {
  StoredAiCacheSchema,
  StoredAuditLogSchema,
  StoredBatchSchema,
  StoredProposalSchema,
} from './storedRecordSchemas'

async function writeSeedBatch(db: Firestore, base: NetworkDataset): Promise<void> {
  const batch = db.batch()
  for (const item of base.batches) batch.set(db.collection('batches').doc(item.id), item)
  for (const prop of base.proposals) batch.set(db.collection('proposals').doc(prop.id), prop)
  for (const log of base.auditLogs) batch.set(db.collection('audit_logs').doc(log.id), log)
  batch.set(db.collection('meta').doc('seed'), { seededAt: new Date().toISOString() })
  await batch.commit()
}

function sortProposals(items: TransferProposal[]): TransferProposal[] {
  return [...items].sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)
  )
}

async function ensureSeededFirestore(): Promise<NetworkDataset> {
  const db = await getAdminFirestore()
  if (!db) throw new Error('Firestore Admin unavailable')
  const metaSnap = await db.collection('meta').doc('seed').get()
  const base = buildSeededDataset()
  if (!metaSnap.exists) {
    await writeSeedBatch(db, base)
    return base
  }
  const [batchesSnap, proposalsSnap, logsSnap] = await Promise.all([
    db.collection('batches').get(),
    db.collection('proposals').get(),
    db.collection('audit_logs').orderBy('timestamp', 'desc').limit(100).get(),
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
  /** Persistent data is never wiped by a demo button. */
  async resetDemoData(): Promise<boolean> {
    return false
  },

  async getDataset(): Promise<NetworkDataset> {
    return ensureSeededFirestore()
  },

  async saveProposal(proposal: TransferProposal): Promise<void> {
    const db = await getAdminFirestore()
    if (!db) throw new Error('Firestore Admin unavailable')
    await db.collection('proposals').doc(proposal.id).set(proposal)
  },

  async applyProposalDecision(params: {
    proposal: TransferProposal
    newBatch?: BatchRecord
    updatedDonorBatchQty?: number
  }): Promise<void> {
    const db = await getAdminFirestore()
    if (!db) throw new Error('Firestore Admin unavailable')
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
    const db = await getAdminFirestore()
    if (!db) throw new Error('Firestore Admin unavailable')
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
