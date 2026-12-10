// Server-only AI decision explanation orchestration: cache, in-flight coalescing, model fallback, audit.
import 'server-only'
import { createHash } from 'node:crypto'
import { GEMINI_MODELS, SECURITY_LIMITS } from '../constants'
import { getSupplyStore } from '../data/store'
import { logger } from '../logger'
import { notFoundError } from '../errors'
import type { AiExplainRequest, AiExplanationOutput } from '../schemas'
import { sanitizePromptInput } from '../security/sanitize'
import type { AiExplanationResult, DashboardSnapshot, VerifiedActor } from '../types'
import { buildExplanationFacts } from './aiFacts'
import { findUngroundedNumbers } from './aiGrounding'
import { buildGeminiPrompt, buildRuleBasedFallback } from './aiPrompts'
import { buildAuditEntry } from './auditEntry'
import { callGeminiModel } from './geminiClient'
import { getDashboardSnapshot } from './supplyService'

const inflightRequests = new Map<string, Promise<AiExplanationResult>>()

function coalesceInflight(
  key: string,
  work: () => Promise<AiExplanationResult>
): Promise<AiExplanationResult> {
  const existing = inflightRequests.get(key)
  if (existing) return existing
  const pending = work().finally(() => inflightRequests.delete(key))
  inflightRequests.set(key, pending)
  return pending
}

/** SHA-256 over the request and the engine state hash, so any inventory change invalidates the entry. */
function buildExplainCacheKey(input: AiExplainRequest, stateHash: string): string {
  const content = JSON.stringify([
    input.medicineId,
    input.recipientFacilityId,
    input.focusQuestion ?? '',
    stateHash,
  ])
  return createHash('sha256').update(content).digest('hex')
}

async function cacheGeminiResult(
  cacheKey: string,
  model: string,
  output: AiExplanationOutput
): Promise<AiExplanationResult> {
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

async function generateWithFallback(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest,
  cacheKey: string
): Promise<AiExplanationResult> {
  const facts = buildExplanationFacts(snapshot, input)
  if (!facts) return buildRuleBasedFallback(snapshot, input)
  const question = input.focusQuestion ? sanitizePromptInput(input.focusQuestion) : ''
  const prompt = buildGeminiPrompt(facts, question)
  for (const model of GEMINI_MODELS) {
    const output = await callGeminiModel(model, prompt)
    if (!output) continue
    const invented = findUngroundedNumbers(output, facts)
    if (invented.length === 0) return cacheGeminiResult(cacheKey, model, output)
    logger.warn('gemini_output_ungrounded', { model, count: invented.length })
  }
  return buildRuleBasedFallback(snapshot, input)
}

function assertTargetVisible(snapshot: DashboardSnapshot, input: AiExplainRequest): void {
  const isVisible = snapshot.forecasts.some(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
  if (!isVisible)
    throw notFoundError('Requested facility and medicine pair is unavailable for your role')
}

export async function generateDecisionExplanation(
  actor: VerifiedActor,
  input: AiExplainRequest
): Promise<AiExplanationResult> {
  const snapshot = await getDashboardSnapshot(actor)
  assertTargetVisible(snapshot, input)
  const store = getSupplyStore()
  const cacheKey = buildExplainCacheKey(input, snapshot.stateHash)
  const cached = await store.getCachedAi(cacheKey)
  const result =
    cached ??
    (await coalesceInflight(cacheKey, () => generateWithFallback(snapshot, input, cacheKey)))
  await store.appendAuditLog(
    buildAuditEntry({
      actor,
      eventType: 'AI_EXPLANATION_GENERATED',
      targetId: `${input.recipientFacilityId}:${input.medicineId}`,
      summary: `Generated ${result.source} explanation (cached=${result.cached})`,
    })
  )
  return result
}
