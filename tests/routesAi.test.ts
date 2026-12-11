// Explain route: honest rule-based fallback and Gemini model failover with hash-keyed caching.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as postExplain } from '@/app/api/explain/route'
import { resetMemoryStore } from '@/lib/data/memoryStore'
import { resetRateLimitsForTest } from '@/lib/security/rateLimit'
import { makeRequest } from './routeHelpers'

const generateContentMock = vi.fn()

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = {
      generateContent: generateContentMock,
    }
  },
}))

vi.mock('@/lib/firebase/admin', () => ({
  getAdminAuth: async () => null,
  getAdminFirestore: async () => null,
  isFirebaseAdminConfigured: () => false,
}))

describe('Explain route rule-based fallback and Gemini failover', () => {
  beforeEach(() => {
    resetMemoryStore()
    resetRateLimitsForTest()
    generateContentMock.mockReset()
    delete process.env.GEMINI_API_KEY
  })

  it('returns honest rule-based fallback when Gemini key is absent or models fail', async () => {
    const res = await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A' },
      })
    )
    const data = (await res.json()) as { explanation: { source: string; summary: string } }
    expect(res.status).toBe(200)
    expect(data.explanation.source).toBe('rule-based')
    expect(data.explanation.summary).toContain('Facility A')
  })

  it('falls back across Gemini models on 503 and caches valid Gemini responses by hash', async () => {
    process.env.GEMINI_API_KEY = 'test-only-placeholder-key-not-real'
    generateContentMock
      .mockRejectedValueOnce(new Error('503 Service Unavailable'))
      .mockResolvedValueOnce({
        text: JSON.stringify({
          summary: 'Facility A holds 5 units of Medicine X with ~4 days cover.',
          whyShortage: 'Daily EWMA demand is 1.2 units/day while Facility B has near-expiry stock.',
          affectedFacilities: ['FAC-A', 'FAC-B'],
          recommendedActions: ['Approve B -> A transfer from LOT-BX1 before expiry.'],
          expectedEffect: 'Cover at Facility A rises to 22.5 days after the transfer.',
        }),
      })

    const first = await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A' },
      })
    )
    const firstJson = (await first.json()) as {
      explanation: { source: string; model: string; cached: boolean }
    }
    expect(first.status).toBe(200)
    expect(firstJson.explanation.source).toBe('gemini')
    expect(firstJson.explanation.model).toBe('gemini-3.5-flash')
    expect(firstJson.explanation.cached).toBe(false)
    expect(generateContentMock).toHaveBeenCalledTimes(2)

    const second = await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A' },
      })
    )
    const secondJson = (await second.json()) as { explanation: { cached: boolean } }
    expect(second.status).toBe(200)
    expect(secondJson.explanation.cached).toBe(true)
    expect(generateContentMock).toHaveBeenCalledTimes(2)
  })

  it('skips models that return 404 until their missing-model TTL expires', async () => {
    process.env.GEMINI_API_KEY = 'test-only-placeholder-key-not-real'
    const valid = {
      text: JSON.stringify({
        summary: 'Facility A holds 5 units of Medicine X with ~4 days cover.',
        whyShortage: 'Daily EWMA demand is 1.2 units/day while Facility B has near-expiry stock.',
        affectedFacilities: ['FAC-A', 'FAC-B'],
        recommendedActions: ['Approve B -> A transfer from LOT-BX1 before expiry.'],
        expectedEffect: 'Cover at Facility A rises to 22.5 days after the transfer.',
      }),
    }
    const notFoundError = Object.assign(new Error('Model not found'), { status: 404 })
    generateContentMock
      .mockRejectedValueOnce(notFoundError)
      .mockResolvedValueOnce(valid)
      .mockResolvedValueOnce(valid)

    await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A', focusQuestion: 'Check 1' },
      })
    )
    await postExplain(
      makeRequest({
        url: 'http://localhost/api/explain',
        method: 'POST',
        role: 'SUPPLY_MANAGER',
        body: { medicineId: 'MED-X', recipientFacilityId: 'FAC-A', focusQuestion: 'Check 2' },
      })
    )
    expect(generateContentMock).toHaveBeenCalledTimes(3)
  })
})
