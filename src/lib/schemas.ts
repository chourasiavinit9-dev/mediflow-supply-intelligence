// Single source of truth for all MediFlow Zod request and AI output schemas.
import { z } from 'zod'
import { SECURITY_LIMITS } from './constants'

export const ActorRoleSchema = z.enum(['PHARMACIST', 'SUPPLY_MANAGER', 'APPROVER'])

const FacilityIdSchema = z
  .string()
  .trim()
  .regex(/^FAC-[A-Z]$/)
const MedicineIdSchema = z
  .string()
  .trim()
  .regex(/^MED-[A-Z]$/)

export const ProposalIdSchema = z
  .string()
  .trim()
  .regex(/^PRP-[A-Z0-9]{3,8}$/)

const VerifiedActorSchema = z.object({
  uid: z.string().min(1).max(128),
  email: z.string().min(3).max(254),
  name: z.string().min(1).max(200),
  role: ActorRoleSchema,
  facilityId: FacilityIdSchema.nullable(),
  authSource: z.enum(['firebase', 'demo']),
})

export const SessionTokenPayloadSchema = z.object({
  actor: VerifiedActorSchema,
  exp: z.number().int().positive(),
})

export const DemoSessionRequestSchema = z.object({
  role: ActorRoleSchema,
  facilityId: FacilityIdSchema.optional(),
})

export const FirebaseLoginRequestSchema = z.object({
  idToken: z.string().trim().min(20).max(4096),
})

export const LogoutRequestSchema = z.object({}).nullable().optional()

export const ProposalCreateRequestSchema = z
  .object({
    donorFacilityId: FacilityIdSchema,
    recipientFacilityId: FacilityIdSchema,
    medicineId: MedicineIdSchema,
    quantity: z.number().int().positive().max(500).optional(),
    note: z.string().trim().max(SECURITY_LIMITS.MAX_NOTES_CHARS).optional(),
  })
  .refine((val) => val.donorFacilityId !== val.recipientFacilityId, {
    message: 'Donor and recipient facilities must be different',
  })

export const ProposalDecisionRequestSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().min(3).max(SECURITY_LIMITS.MAX_NOTES_CHARS),
})

export const AiExplainRequestSchema = z.object({
  medicineId: MedicineIdSchema,
  recipientFacilityId: FacilityIdSchema,
  focusQuestion: z.string().trim().max(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS).optional(),
})

export const AiExplanationOutputSchema = z.object({
  summary: z.string().trim().min(10).max(500),
  whyShortage: z.string().trim().min(10).max(600),
  affectedFacilities: z.array(z.string().trim().min(2).max(160)).min(1).max(8),
  recommendedActions: z.array(z.string().trim().min(5).max(260)).min(1).max(6),
})

export type ProposalCreateRequest = z.infer<typeof ProposalCreateRequestSchema>
export type ProposalDecisionRequest = z.infer<typeof ProposalDecisionRequestSchema>
export type AiExplainRequest = z.infer<typeof AiExplainRequestSchema>
export type AiExplanationOutput = z.infer<typeof AiExplanationOutputSchema>
