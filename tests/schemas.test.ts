import { describe, expect, it } from 'vitest'
import {
  AiExplainRequestSchema,
  AiExplanationOutputSchema,
  DemoSessionRequestSchema,
  FirebaseLoginRequestSchema,
  ProposalCreateRequestSchema,
  ProposalDecisionRequestSchema,
} from '@/lib/schemas'

describe('MediFlow Zod schemas', () => {
  it('accepts valid demo session requests', () => {
    const parsed = DemoSessionRequestSchema.safeParse({ role: 'PHARMACIST', facilityId: 'FAC-A' })
    expect(parsed.success).toBe(true)
  })

  it('rejects unknown role in demo session request', () => {
    const parsed = DemoSessionRequestSchema.safeParse({ role: 'ADMIN' })
    expect(parsed.success).toBe(false)
  })

  it('validates Firebase ID token length bounds', () => {
    expect(FirebaseLoginRequestSchema.safeParse({ idToken: 'short' }).success).toBe(false)
    expect(FirebaseLoginRequestSchema.safeParse({ idToken: 'a'.repeat(30) }).success).toBe(true)
  })

  it('rejects proposal creation when donor equals recipient', () => {
    const parsed = ProposalCreateRequestSchema.safeParse({
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-B',
      medicineId: 'MED-X',
    })
    expect(parsed.success).toBe(false)
  })

  it('accepts valid proposal creation and decision payloads', () => {
    const createOk = ProposalCreateRequestSchema.safeParse({
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
      quantity: 25,
    })
    const decideOk = ProposalDecisionRequestSchema.safeParse({
      decision: 'APPROVED',
      note: 'Verified donor cover remains safe',
    })
    expect(createOk.success).toBe(true)
    expect(decideOk.success).toBe(true)
  })

  it('rejects decision with empty or short note', () => {
    const parsed = ProposalDecisionRequestSchema.safeParse({ decision: 'REJECTED', note: 'no' })
    expect(parsed.success).toBe(false)
  })

  it('validates AI explain request and output schema bounds', () => {
    const reqOk = AiExplainRequestSchema.safeParse({
      medicineId: 'MED-X',
      recipientFacilityId: 'FAC-A',
      focusQuestion: 'Why is Facility A critical?',
    })
    const outOk = AiExplanationOutputSchema.safeParse({
      summary: 'Facility A holds 5 units of Medicine X with ~4 days cover.',
      whyShortage: 'Daily EWMA consumption exceeds current stock while Facility B holds surplus.',
      affectedFacilities: ['FAC-A', 'FAC-B'],
      recommendedActions: ['Approve B to A transfer for 25 units.'],
      expectedEffect: 'Facility A cover rises to about 22 days.',
    })
    const outBad = AiExplanationOutputSchema.safeParse({
      summary: 'short',
      whyShortage: 'bad',
      affectedFacilities: [],
      recommendedActions: [],
    })
    expect(reqOk.success).toBe(true)
    expect(outOk.success).toBe(true)
    expect(outBad.success).toBe(false)
  })

  it('requires an expected effect so every explanation answers the third question', () => {
    const withoutEffect = AiExplanationOutputSchema.safeParse({
      summary: 'Facility A holds 5 units of Medicine X.',
      whyShortage: 'Daily consumption exceeds current stock.',
      affectedFacilities: ['FAC-A'],
      recommendedActions: ['Approve the transfer.'],
    })
    expect(withoutEffect.success).toBe(false)
  })
})
