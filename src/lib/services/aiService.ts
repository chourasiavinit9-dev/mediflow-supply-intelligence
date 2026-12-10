// Server-only Gemini AI decision explanation service with caching, coalescing, and rule-based fallback.
import 'server-only'
import { randomUUID } from 'node:crypto'
import { GoogleGenAI } from '@google/genai'
import { GEMINI_MODELS, SECURITY_LIMITS } from '../constants'
import { getSupplyStore } from '../data/store'
import { fnv1a32 } from '../engine/hashUtils'
import { notFoundError } from '../errors'
import { logger } from '../logger'
import {
  AiExplanationOutputSchema,
  type AiExplainRequest,
  type AiExplanationOutput,
} from '../schemas'
import { sanitizePromptInput } from '../security/sanitize'
import type { AiExplanationResult, DashboardSnapshot, VerifiedActor } from '../types'
import { getDashboardSnapshot } from './supplyService'

const inflightRequests = new Map<string, Promise<AiExplanationResult>>()

const AI_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    whyShortage: { type: 'string' },
    affectedFacilities: { type: 'array', items: { type: 'string' } },
    recommendedActions: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'whyShortage', 'affectedFacilities', 'recommendedActions'],
} as const

async function coalesceInflight<T>(key: string, work: () => Promise<T>): Promise<T> {
  const existing = inflightRequests.get(key) as Promise<T> | undefined
  if (existing) return existing
  const pending = work().finally(() => inflightRequests.delete(key))
  inflightRequests.set(key, pending as Promise<AiExplanationResult>)
  return pending
}

function describeTargetForecast(snapshot: DashboardSnapshot, input: AiExplainRequest): string {
  const fc = snapshot.forecasts.find(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  const medName =
    snapshot.medicines.find((m) => m.id === input.medicineId)?.name ?? input.medicineId
  const facName =
    snapshot.facilities.find((f) => f.id === input.recipientFacilityId)?.name ??
    input.recipientFacilityId
  const cover = fc?.daysOfCover ?? 'N/A'
  return `${facName} holds ${fc?.currentStock ?? 0} units of ${medName} (${cover} days cover, ${fc?.riskLevel ?? 'LOW'} risk).`
}

function buildRuleBasedFallback(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest
): AiExplanationResult {
  const fc = snapshot.forecasts.find(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  const top = snapshot.proposals.find(
    (p) => p.recipientFacilityId === input.recipientFacilityId && p.medicineId === input.medicineId
  )
  const risk = snapshot.expiryAssessments.find(
    (e) => e.medicineId === input.medicineId && e.atRiskUnits > 0
  )
  const donorLine = top
    ? `Transfer ${top.quantity} units from ${top.donorFacilityId} (${top.transitHours}h, score ${top.score}/100).`
    : 'Trigger supplier procurement reorder immediately.'
  const expLine = risk
    ? `Batch ${risk.lotNumber} at ${risk.facilityId} has ${risk.atRiskUnits} units at expiry risk (${risk.daysToExpiry}d left).`
    : 'No immediate expiry waste detected.'
  return {
    source: 'rule-based',
    model: 'deterministic-fallback',
    cached: false,
    summary: describeTargetForecast(snapshot, input),
    whyShortage: `EWMA demand is ${fc?.effectiveDailyDemand ?? 0} units/day with stockout on ${fc?.predictedStockoutDate ?? 'N/A'}. ${expLine}`,
    affectedFacilities: top
      ? [input.recipientFacilityId, top.donorFacilityId]
      : [input.recipientFacilityId],
    recommendedActions: [
      donorLine,
      'Route proposal to Authorised Approver for sign-off before dispatch.',
    ],
    generatedAt: new Date().toISOString(),
  }
}

function buildGeminiPrompt(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest,
  question: string
): string {
  const fc = snapshot.forecasts.find(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  const med = snapshot.medicines.find((m) => m.id === input.medicineId)
  const props = snapshot.proposals.filter((p) => p.medicineId === input.medicineId).slice(0, 3)
  const exp = snapshot.expiryAssessments.filter(
    (e) => e.medicineId === input.medicineId && e.atRiskUnits > 0
  )
  const transfers = props.map((p) => ({
    id: p.id,
    from: p.donorFacilityId,
    to: p.recipientFacilityId,
    qty: p.quantity,
    score: p.score,
  }))
  const expiryRisks = exp.map((e) => ({
    facility: e.facilityId,
    lot: e.lotNumber,
    atRiskUnits: e.atRiskUnits,
    daysToExpiry: e.daysToExpiry,
  }))
  const ask = question || 'Why is this shortage occurring and what transfer or reorder resolves it?'
  return JSON.stringify({
    instruction: 'Explain computed metrics concisely. Never invent stock numbers.',
    med,
    fc,
    transfers,
    expiryRisks,
    ask,
  })
}

async function callSingleGeminiModel(
  model: string,
  prompt: string
): Promise<AiExplanationOutput | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SECURITY_LIMITS.AI_TIMEOUT_MS)
  try {
    const config = {
      responseMimeType: 'application/json',
      responseJsonSchema: AI_RESPONSE_JSON_SCHEMA,
      abortSignal: controller.signal,
    }
    const response = await new GoogleGenAI({ apiKey }).models.generateContent({
      model,
      contents: prompt,
      config,
    })
    if (!response.text) return null
    const parsed = AiExplanationOutputSchema.safeParse(JSON.parse(response.text))
    return parsed.success ? parsed.data : null
  } catch (error) {
    logger.warn('gemini_model_failed', {
      model,
      name: error instanceof Error ? error.name : 'error',
    })
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function generateWithFallback(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest,
  cacheKey: string
): Promise<AiExplanationResult> {
  const question = input.focusQuestion ? sanitizePromptInput(input.focusQuestion) : ''
  const prompt = buildGeminiPrompt(snapshot, input, question)
  for (const model of GEMINI_MODELS) {
    const output = await callSingleGeminiModel(model, prompt)
    if (output) {
      const result: AiExplanationResult = {
        source: 'gemini',
        model,
        cached: false,
        ...output,
        generatedAt: new Date().toISOString(),
      }
      await getSupplyStore().setCachedAi(cacheKey, result, SECURITY_LIMITS.AI_CACHE_TTL_MS)
      return result
    }
  }
  return buildRuleBasedFallback(snapshot, input)
}

async function logExplainEvent(
  actor: VerifiedActor,
  input: AiExplainRequest,
  result: AiExplanationResult
): Promise<void> {
  await getSupplyStore().appendAuditLog({
    id: `AUD-${randomUUID().slice(0, 8)}`,
    eventType: 'AI_EXPLANATION_GENERATED',
    actorUid: actor.uid,
    actorName: actor.name,
    actorRole: actor.role,
    targetId: `${input.recipientFacilityId}:${input.medicineId}`,
    summary: `Generated ${result.source} explanation (cached=${result.cached})`,
    timestamp: result.generatedAt,
  })
}

export async function generateDecisionExplanation(
  actor: VerifiedActor,
  input: AiExplainRequest
): Promise<AiExplanationResult> {
  const snapshot = await getDashboardSnapshot(actor)
  const ok = snapshot.forecasts.some(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  if (!ok) throw notFoundError('Requested facility and medicine pair is unavailable for your role')
  const cacheKey = fnv1a32(
    JSON.stringify({
      m: input.medicineId,
      f: input.recipientFacilityId,
      q: input.focusQuestion ?? '',
      s: snapshot.stateHash,
    })
  )
  const cached = await getSupplyStore().getCachedAi(cacheKey)
  if (cached) return cached
  const result = await coalesceInflight(cacheKey, () =>
    generateWithFallback(snapshot, input, cacheKey)
  )
  await logExplainEvent(actor, input, result)
  return result
}
