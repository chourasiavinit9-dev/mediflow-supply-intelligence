// Zod schemas that validate records read back from Firestore instead of trusting a type cast.
import { z } from 'zod'
import type { AuditLogEntry, BatchRecord, ConstraintCheck, TransferProposal } from '../types'
import { ActorRoleSchema, AiExplanationResultSchema } from '../schemas'

const ConstraintCheckSchema: z.ZodType<ConstraintCheck> = z.object({
  code: z.enum([
    'STOCK_AVAILABLE',
    'EXPIRY_AFTER_ARRIVAL',
    'DONOR_SAFETY_COVER',
    'TRANSPORT_CAPACITY',
  ]),
  label: z.string(),
  passed: z.boolean(),
  detail: z.string(),
})

export const StoredBatchSchema: z.ZodType<BatchRecord> = z.object({
  id: z.string(),
  facilityId: z.string(),
  medicineId: z.string(),
  quantity: z.number(),
  expiryDate: z.string(),
  lotNumber: z.string(),
})

export const StoredProposalSchema: z.ZodType<TransferProposal> = z.object({
  id: z.string(),
  donorFacilityId: z.string(),
  recipientFacilityId: z.string(),
  medicineId: z.string(),
  batchId: z.string(),
  quantity: z.number(),
  score: z.number(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  stateHash: z.string(),
  constraints: z.array(ConstraintCheckSchema),
  donorCoverAfterDays: z.number(),
  recipientCoverAfterDays: z.number(),
  expiryAfterArrivalDays: z.number(),
  transitHours: z.number(),
  distanceKm: z.number(),
  createdBy: z.string(),
  createdAt: z.string(),
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  decisionNote: z.string().nullable(),
})

export const StoredAuditLogSchema: z.ZodType<AuditLogEntry> = z.object({
  id: z.string(),
  eventType: z.enum([
    'PROPOSAL_CREATED',
    'PROPOSAL_APPROVED',
    'PROPOSAL_REJECTED',
    'AI_EXPLANATION_GENERATED',
    'DEMO_SESSION_ISSUED',
    'DEMO_SCENARIO_LOADED',
  ]),
  actorUid: z.string(),
  actorName: z.string(),
  actorRole: ActorRoleSchema,
  targetId: z.string(),
  summary: z.string(),
  timestamp: z.string(),
})

export const StoredAiCacheSchema = z.object({
  expiresAt: z.number(),
  value: AiExplanationResultSchema,
})
