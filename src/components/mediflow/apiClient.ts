// Client API request wrapper for MediFlow dashboard mutations and explanations.
'use client'

import { z } from 'zod'
import { AiExplanationResultSchema } from '@/lib/schemas'
import type { AiExplanationResult, DashboardSnapshot } from '@/lib/types'

const ResponseBodySchema = z.object({ message: z.string().optional() }).loose()
const SnapshotEnvelopeSchema = z.object({
  snapshot: z.custom<DashboardSnapshot>(isDashboardSnapshot),
})
const ExplanationEnvelopeSchema = z.object({ explanation: AiExplanationResultSchema })

const SNAPSHOT_LIST_FIELDS = [
  'facilities',
  'medicines',
  'batches',
  'forecasts',
  'expiryAssessments',
  'proposals',
  'procurementPlan',
  'auditLogs',
] as const

/** Structural guard for the dashboard payload: every list present, actor and state hash set. */
function isDashboardSnapshot(value: unknown): value is DashboardSnapshot {
  if (typeof value !== 'object' || value === null) return false
  return (
    typeof Reflect.get(value, 'stateHash') === 'string' &&
    typeof Reflect.get(value, 'actor') === 'object' &&
    SNAPSHOT_LIST_FIELDS.every((field) => Array.isArray(Reflect.get(value, field)))
  )
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null)
}

export async function postJson(url: string, body: unknown, method = 'POST'): Promise<unknown> {
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await readJson(response)
  if (!response.ok) {
    const parsed = ResponseBodySchema.safeParse(payload)
    throw new Error((parsed.success && parsed.data.message) || 'Request failed')
  }
  return payload
}

export function extractSnapshot(payload: unknown): DashboardSnapshot | null {
  const parsed = SnapshotEnvelopeSchema.safeParse(payload)
  return parsed.success ? parsed.data.snapshot : null
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot | null> {
  const response = await fetch('/api/dashboard', { cache: 'no-store' })
  if (!response.ok) return null
  return extractSnapshot(await readJson(response))
}

export async function fetchAiExplanation(params: {
  medicineId: string
  recipientFacilityId: string
  focusQuestion?: string
}): Promise<AiExplanationResult> {
  const parsed = ExplanationEnvelopeSchema.parse(await postJson('/api/explain', params))
  return parsed.explanation
}
