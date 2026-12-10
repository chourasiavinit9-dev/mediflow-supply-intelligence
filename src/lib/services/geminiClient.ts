// Server-only single-model Gemini call with timeout and Zod validation of the structured output.
import 'server-only'
import { GoogleGenAI } from '@google/genai'
import { SECURITY_LIMITS } from '../constants'
import { logger } from '../logger'
import { AiExplanationOutputSchema, type AiExplanationOutput } from '../schemas'

const AI_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    whyShortage: { type: 'string' },
    affectedFacilities: { type: 'array', items: { type: 'string' } },
    recommendedActions: { type: 'array', items: { type: 'string' } },
    expectedEffect: { type: 'string' },
  },
  required: [
    'summary',
    'whyShortage',
    'affectedFacilities',
    'recommendedActions',
    'expectedEffect',
  ],
} as const

async function requestStructuredExplanation(
  apiKey: string,
  model: string,
  prompt: string,
  signal: AbortSignal
): Promise<AiExplanationOutput | null> {
  const response = await new GoogleGenAI({ apiKey }).models.generateContent({
    model,
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseJsonSchema: AI_RESPONSE_JSON_SCHEMA,
      abortSignal: signal,
    },
  })
  if (!response.text) return null
  const parsed = AiExplanationOutputSchema.safeParse(JSON.parse(response.text))
  return parsed.success ? parsed.data : null
}

/** Returns validated output, or null on missing key, timeout, API error, or schema mismatch. */
export async function callGeminiModel(
  model: string,
  prompt: string
): Promise<AiExplanationOutput | null> {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return null
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), SECURITY_LIMITS.AI_TIMEOUT_MS)
  try {
    return await requestStructuredExplanation(apiKey, model, prompt, controller.signal)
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
