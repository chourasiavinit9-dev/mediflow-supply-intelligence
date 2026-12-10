// Client API request wrapper for MediFlow dashboard mutations and explanations.
'use client'

import type { AiExplanationResult, DashboardSnapshot } from '@/lib/types'

export async function postJson<T>(url: string, body: unknown, method = 'POST'): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = (await res.json().catch(() => ({}))) as T & { message?: string }
  if (!res.ok) throw new Error(data.message ?? 'Request failed')
  return data
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot | null> {
  const res = await fetch('/api/dashboard', { cache: 'no-store' })
  if (!res.ok) return null
  const data = (await res.json().catch(() => null)) as { snapshot?: DashboardSnapshot } | null
  return data?.snapshot ?? null
}

export async function fetchAiExplanation(params: {
  medicineId: string
  recipientFacilityId: string
  focusQuestion?: string
}): Promise<AiExplanationResult> {
  const data = await postJson<{ explanation: AiExplanationResult }>('/api/explain', params)
  return data.explanation
}
