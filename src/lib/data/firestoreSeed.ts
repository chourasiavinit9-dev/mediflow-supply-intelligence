// Writes and restores the simulated demo records in Firestore, keyed by a seed version.
import 'server-only'
import type { DocumentReference, Firestore } from 'firebase-admin/firestore'
import type { NetworkDataset } from '../types'

/** Bump when the seeded dataset or the proposals it derives change, so stale demo records are replaced on the next read. */
export const DEMO_SEED_VERSION = 'abc-worked-example-v3'

/** Stock and proposals are restored on reset; the append-only audit log is never deleted. */
const RESTORED_COLLECTIONS = ['batches', 'proposals'] as const
/** Firestore allows 500 writes per batch; stay below it. */
const WRITES_PER_BATCH = 400

interface SeedWrite {
  ref: DocumentReference
  /** Document body to set; a missing body deletes the document. */
  body?: object
}

async function commitInBatches(db: Firestore, writes: SeedWrite[]): Promise<void> {
  for (let start = 0; start < writes.length; start += WRITES_PER_BATCH) {
    const batch = db.batch()
    for (const write of writes.slice(start, start + WRITES_PER_BATCH)) {
      if (write.body) batch.set(write.ref, write.body)
      else batch.delete(write.ref)
    }
    await batch.commit()
  }
}

async function deletesForRestoredCollections(
  db: Firestore,
  base: NetworkDataset
): Promise<SeedWrite[]> {
  const seedIds: Record<(typeof RESTORED_COLLECTIONS)[number], Set<string>> = {
    batches: new Set(base.batches.map((b) => b.id)),
    proposals: new Set(base.proposals.map((p) => p.id)),
  }
  const snapshots = await Promise.all(RESTORED_COLLECTIONS.map((name) => db.collection(name).get()))
  return snapshots.flatMap((snapshot, index) => {
    const name = RESTORED_COLLECTIONS[index]
    if (!name) return []
    const keep = seedIds[name]
    return snapshot.docs.filter((doc) => !keep.has(doc.id)).map((doc) => ({ ref: doc.ref }))
  })
}

function seedWrites(db: Firestore, base: NetworkDataset): SeedWrite[] {
  return [
    ...base.batches.map((item) => ({ ref: db.collection('batches').doc(item.id), body: item })),
    ...base.proposals.map((item) => ({ ref: db.collection('proposals').doc(item.id), body: item })),
    {
      ref: db.collection('meta').doc('seed'),
      body: { version: DEMO_SEED_VERSION, seededAt: new Date().toISOString() },
    },
  ]
}

/** Replaces every stock batch and transfer proposal with the seeded A/B/C records; audit entries are kept. */
export async function restoreSeedRecords(db: Firestore, base: NetworkDataset): Promise<void> {
  const deletes = await deletesForRestoredCollections(db, base)
  const writes = seedWrites(db, base)
  if (deletes.length + writes.length <= WRITES_PER_BATCH) {
    await commitInBatches(db, [...deletes, ...writes])
    return
  }
  await commitInBatches(db, deletes)
  await commitInBatches(db, writes)
}

/** First run: writes the seeded records plus the seeded audit history. */
export async function writeInitialSeed(db: Firestore, base: NetworkDataset): Promise<void> {
  const auditWrites = base.auditLogs.map((log) => ({
    ref: db.collection('audit_logs').doc(log.id),
    body: log,
  }))
  await commitInBatches(db, [...auditWrites, ...seedWrites(db, base)])
}
