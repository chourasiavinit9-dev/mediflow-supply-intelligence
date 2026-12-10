// Single source of truth for all MediFlow Zod request and AI output schemas.
import { z } from 'zod'
import { INPUT_LIMITS, SECURITY_LIMITS } from './constants'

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
  .regex(
    new RegExp(
      `^PRP-[A-Z0-9]{${INPUT_LIMITS.PROPOSAL_ID_SUFFIX_MIN},${INPUT_LIMITS.PROPOSAL_ID_SUFFIX_MAX}}$`
    )
  )

const VerifiedActorSchema = z.object({
  uid: z.string().min(1).max(INPUT_LIMITS.ACTOR_UID_MAX),
  email: z.string().min(INPUT_LIMITS.ACTOR_EMAIL_MIN).max(INPUT_LIMITS.ACTOR_EMAIL_MAX),
  name: z.string().min(1).max(INPUT_LIMITS.ACTOR_NAME_MAX),
  role: ActorRoleSchema,
  facilityId: FacilityIdSchema.nullable(),
  authSource: z.enum(['firebase', 'demo']),
})

export const SessionTokenPayloadSchema = z.object({
  actor: VerifiedActorSchema,
  exp: z.number().int().positive(),
})

/** The demo reset takes no parameters; an empty strict object rejects unexpected input. */
export const DemoResetRequestSchema = z.object({}).strict()

export const DemoSessionRequestSchema = z.object({
  role: ActorRoleSchema,
  facilityId: FacilityIdSchema.optional(),
})

export const FirebaseLoginRequestSchema = z.object({
  idToken: z.string().trim().min(INPUT_LIMITS.ID_TOKEN_MIN).max(INPUT_LIMITS.ID_TOKEN_MAX),
})

export const LogoutRequestSchema = z.object({}).nullable().optional()

export const ProposalCreateRequestSchema = z
  .object({
    donorFacilityId: FacilityIdSchema,
    recipientFacilityId: FacilityIdSchema,
    medicineId: MedicineIdSchema,
    quantity: z.number().int().positive().max(INPUT_LIMITS.PROPOSAL_QUANTITY_MAX).optional(),
    note: z.string().trim().max(SECURITY_LIMITS.MAX_NOTES_CHARS).optional(),
  })
  .refine((val) => val.donorFacilityId !== val.recipientFacilityId, {
    message: 'Donor and recipient facilities must be different',
  })

/** Approval notes are optional; a rejection must carry a reason of at least a few characters. */
export const ProposalDecisionRequestSchema = z.discriminatedUnion('decision', [
  z.object({
    decision: z.literal('APPROVED'),
    note: z.string().trim().max(SECURITY_LIMITS.MAX_NOTES_CHARS).default(''),
  }),
  z.object({
    decision: z.literal('REJECTED'),
    note: z
      .string()
      .trim()
      .min(INPUT_LIMITS.REJECTION_REASON_MIN, 'A rejection needs a reason')
      .max(SECURITY_LIMITS.MAX_NOTES_CHARS),
  }),
])

export const AiExplainRequestSchema = z.object({
  medicineId: MedicineIdSchema,
  recipientFacilityId: FacilityIdSchema,
  focusQuestion: z.string().trim().max(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS).optional(),
})

export const AiExplanationOutputSchema = z.object({
  summary: z.string().trim().min(INPUT_LIMITS.AI_SUMMARY_MIN).max(INPUT_LIMITS.AI_SUMMARY_MAX),
  whyShortage: z.string().trim().min(INPUT_LIMITS.AI_SUMMARY_MIN).max(INPUT_LIMITS.AI_WHY_MAX),
  affectedFacilities: z
    .array(
      z
        .string()
        .trim()
        .min(INPUT_LIMITS.AI_FACILITY_NAME_MIN)
        .max(INPUT_LIMITS.AI_FACILITY_NAME_MAX)
    )
    .min(1)
    .max(INPUT_LIMITS.AI_FACILITY_LIST_MAX),
  expectedEffect: z.string().trim().min(INPUT_LIMITS.AI_EFFECT_MIN).max(INPUT_LIMITS.AI_EFFECT_MAX),
  recommendedActions: z
    .array(z.string().trim().min(INPUT_LIMITS.AI_ACTION_MIN).max(INPUT_LIMITS.AI_ACTION_MAX))
    .min(1)
    .max(INPUT_LIMITS.AI_ACTION_LIST_MAX),
})

const AiExplanationBodySchema = AiExplanationOutputSchema.extend({
  model: z.string(),
  cached: z.boolean(),
  generatedAt: z.string(),
})

/** Full explanation as returned by /api/explain, tagged by its honest source label. */
export const AiExplanationResultSchema = z.discriminatedUnion('source', [
  AiExplanationBodySchema.extend({ source: z.literal('gemini') }),
  AiExplanationBodySchema.extend({
    source: z.literal('rule-based'),
    model: z.literal('deterministic-fallback'),
  }),
])

export type ProposalCreateRequest = z.infer<typeof ProposalCreateRequestSchema>
export type ProposalDecisionRequest = z.infer<typeof ProposalDecisionRequestSchema>
export type AiExplainRequest = z.infer<typeof AiExplainRequestSchema>
export type AiExplanationOutput = z.infer<typeof AiExplanationOutputSchema>
