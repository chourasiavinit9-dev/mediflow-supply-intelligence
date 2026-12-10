// Firestore store adapter: first seed, seed-version upgrade, demo reset after decisions, and the AI cache.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { firestoreDataStore } from '@/lib/data/firestoreStore'
import { DEMO_SEED_VERSION } from '@/lib/data/firestoreSeed'
import { buildSeededDataset } from '@/lib/data/seedDataset'
import type { AiExplanationResult, AuditLogEntry } from '@/lib/types'
import { FakeFirestore } from './mocks/fakeFirestore'

let fakeDb: FakeFirestore | null = null

vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: async () => fakeDb,
  getAdminAuth: async () => null,
  isFirebaseAdminConfigured: () => true,
}))

const seed = buildSeededDataset()
const seedBatchIds = seed.batches.map((batch) => batch.id).sort()
const seedProposalIds = seed.proposals.map((proposal) => proposal.id).sort()

function geminiAnswer(): AiExplanationResult {
  return {
    source: 'gemini',
    model: 'gemini-3.5-flash-lite',
    cached: false,
    generatedAt: '2026-12-10T09:00:00.000Z',
    summary: 'Facility A runs out of Medicine X in about 4 days.',
    whyShortage: 'Demand outpaces the 5 units on hand at Facility A.',
    affectedFacilities: ['Facility A', 'Facility B'],
    recommendedActions: ['Approve the B to A transfer of 22 units.'],
    expectedEffect: 'Cover at Facility A rises after the transfer.',
  }
}

const laterAuditEntry: AuditLogEntry = {
  id: 'AUD-LATER',
  eventType: 'DEMO_SCENARIO_LOADED',
  actorUid: 'demo-manager',
  actorName: 'Demo manager',
  actorRole: 'SUPPLY_MANAGER',
  targetId: 'seed-dataset',
  summary: 'Demo scenario reloaded from the seeded dataset',
  timestamp: '2026-12-11T00:00:00.000Z',
}

describe('Firestore store adapter', () => {
  beforeEach(() => {
    fakeDb = new FakeFirestore()
  })

  it('seeds an empty database with stock, proposals, audit history and the seed version', async () => {
    const dataset = await firestoreDataStore.getDataset()
    expect(dataset.proposals.map((proposal) => proposal.id).sort()).toEqual(seedProposalIds)
    expect(fakeDb?.ids('batches')).toEqual(seedBatchIds)
    expect(fakeDb?.ids('audit_logs')).toEqual(seed.auditLogs.map((log) => log.id).sort())
    expect(fakeDb?.collections.get('meta')?.get('seed')?.version).toBe(DEMO_SEED_VERSION)
  })

  it('replaces records left by an older seed version but keeps the audit log', async () => {
    const db = new FakeFirestore()
    db.collection('meta').doc('seed').set({ seededAt: '2026-12-09T00:00:00.000Z' })
    db.collection('proposals')
      .doc('PROP-STALE')
      .set({ ...seed.proposals[0], id: 'PROP-STALE' })
    db.collection('batches')
      .doc('LOT-STALE')
      .set({ ...seed.batches[0], id: 'LOT-STALE' })
    db.collection('audit_logs').doc(laterAuditEntry.id).set(laterAuditEntry)
    fakeDb = db

    const dataset = await firestoreDataStore.getDataset()

    expect(dataset.proposals.map((proposal) => proposal.id).sort()).toEqual(seedProposalIds)
    expect(db.ids('batches')).toEqual(seedBatchIds)
    expect(dataset.auditLogs.map((log) => log.id)).toContain(laterAuditEntry.id)
  })

  it('includes the Medicine Z transfer from Facility C to Facility A after an upgrade', async () => {
    const dataset = await firestoreDataStore.getDataset()
    const routes = dataset.proposals.map(
      (proposal) =>
        `${proposal.medicineId} ${proposal.donorFacilityId}->${proposal.recipientFacilityId}`
    )
    expect(routes).toContain('MED-Z FAC-C->FAC-A')
  })

  it('does not rewrite anything when the stored seed version is current', async () => {
    await firestoreDataStore.getDataset()
    const commitsAfterSeed = fakeDb?.commits
    await firestoreDataStore.getDataset()
    expect(fakeDb?.commits).toBe(commitsAfterSeed)
  })

  it('restores stock and proposals after an approval, keeping every audit entry', async () => {
    await firestoreDataStore.getDataset()
    const proposal = seed.proposals[0]
    const newBatch = {
      ...seed.batches[0],
      id: 'LOT-RECEIVED',
      facilityId: proposal.recipientFacilityId,
    }
    await firestoreDataStore.applyProposalDecision({
      proposal: { ...proposal, status: 'APPROVED' },
      newBatch,
      updatedDonorBatchQty: 0,
    })
    await firestoreDataStore.appendAuditLog(laterAuditEntry)

    await firestoreDataStore.resetDemoData()
    const dataset = await firestoreDataStore.getDataset()

    expect(fakeDb?.ids('batches')).toEqual(seedBatchIds)
    expect(dataset.proposals.find((item) => item.id === proposal.id)?.status).toBe(proposal.status)
    expect(dataset.batches.find((item) => item.id === proposal.batchId)?.quantity).toBe(
      seed.batches.find((item) => item.id === proposal.batchId)?.quantity
    )
    expect(dataset.auditLogs.map((log) => log.id)).toContain(laterAuditEntry.id)
  })

  it('commits more than 400 deletions in several batches', async () => {
    await firestoreDataStore.getDataset()
    for (let index = 0; index < 450; index += 1) {
      fakeDb?.collection('batches').doc(`LOT-EXTRA-${index}`).set(seed.batches[0])
    }
    const commitsBefore = fakeDb?.commits ?? 0
    await firestoreDataStore.resetDemoData()
    expect((fakeDb?.commits ?? 0) - commitsBefore).toBeGreaterThanOrEqual(3)
    expect(fakeDb?.ids('batches')).toEqual(seedBatchIds)
  })

  it('caches only Gemini answers and ignores expired entries', async () => {
    await firestoreDataStore.setCachedAi(
      'rule-key',
      { ...geminiAnswer(), source: 'rule-based', model: 'deterministic-fallback' },
      60_000
    )
    expect(await firestoreDataStore.getCachedAi('rule-key')).toBeNull()

    await firestoreDataStore.setCachedAi('gemini-key', geminiAnswer(), 60_000)
    expect((await firestoreDataStore.getCachedAi('gemini-key'))?.cached).toBe(true)

    await firestoreDataStore.setCachedAi('old-key', geminiAnswer(), -1)
    expect(await firestoreDataStore.getCachedAi('old-key')).toBeNull()
  })

  it('fails reads without Firestore and treats the AI cache as empty', async () => {
    fakeDb = null
    await expect(firestoreDataStore.getDataset()).rejects.toThrow('Firestore Admin unavailable')
    expect(await firestoreDataStore.getCachedAi('any-key')).toBeNull()
    await expect(
      firestoreDataStore.setCachedAi('any-key', geminiAnswer(), 60_000)
    ).resolves.toBeUndefined()
  })
})
