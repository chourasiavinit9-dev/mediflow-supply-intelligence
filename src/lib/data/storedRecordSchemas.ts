// Zod schemas that validate records read back from Firestore instead of trusting a type cast.
import { z } from 'zod'
import type {
  AuditLogEntry,
  BatchRecord,
  ConstraintCheck,
  ConstraintCode,
  ProposalStatus,
  TransferProposal,
} from '../types'
import { ActorRoleSchema, AiExplanationResultSchema } from '../schemas'

/** Every union member must appear here, so adding a code to the type without the schema fails to compile. */
const CONSTRAINT_CODES: { [Code in ConstraintCode]: Code } = {
  STOCK_AVAILABLE: 'STOCK_AVAILABLE',
  EXPIRY_AFTER_ARRIVAL: 'EXPIRY_AFTER_ARRIVAL',
  DONOR_SAFETY_COVER: 'DONOR_SAFETY_COVER',
  ROUTE_AVAILABLE: 'ROUTE_AVAILABLE',
  TRANSIT_WINDOW: 'TRANSIT_WINDOW',
  TRANSPORT_CAPACITY: 'TRANSPORT_CAPACITY',
}

const PROPOSAL_STATUSES: { [Status in ProposalStatus]: Status } = {
  PROPOSED: 'PROPOSED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
}

const AUDIT_EVENT_TYPES: { [Event in AuditLogEntry['eventType']]: Event } = {
  PROPOSAL_CREATED: 'PROPOSAL_CREATED',
  PROPOSAL_APPROVED: 'PROPOSAL_APPROVED',
  PROPOSAL_REJECTED: 'PROPOSAL_REJECTED',
  AI_EXPLANATION_GENERATED: 'AI_EXPLANATION_GENERATED',
  DEMO_SESSION_ISSUED: 'DEMO_SESSION_ISSUED',
  DEMO_SCENARIO_LOADED: 'DEMO_SCENARIO_LOADED',
}

const ConstraintCheckSchema: z.ZodType<ConstraintCheck> = z.object({
  code: z.enum(CONSTRAINT_CODES),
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
  status: z.enum(PROPOSAL_STATUSES),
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
  eventType: z.enum(AUDIT_EVENT_TYPES),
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
