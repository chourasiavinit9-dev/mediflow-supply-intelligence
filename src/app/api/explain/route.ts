// Route handler returning Gemini or rule-based decision explanation over computed engine numbers.
import 'server-only'
import { type NextRequest, NextResponse } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { AiExplainRequestSchema } from '@/lib/schemas'
import { generateDecisionExplanation } from '@/lib/services/aiService'

export const POST = secureRoute(
  async (req: NextRequest, actor) => {
    const payload = await readJsonBody(req)
    const parsed = AiExplainRequestSchema.safeParse(payload)
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const explanation = await generateDecisionExplanation(actor, parsed.data)
    return NextResponse.json({ explanation }, { status: 200 })
  },
  { rateLimitBucket: 'ai' }
)
