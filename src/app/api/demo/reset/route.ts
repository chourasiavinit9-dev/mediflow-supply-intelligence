// Route handler that reloads the seeded demo scenario for demo sessions; memory store only.
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { DemoResetRequestSchema } from '@/lib/schemas'
import { loadDemoScenario } from '@/lib/services/demoService'

export const POST = secureRoute(
  async (req: NextRequest, actor) => {
    const parsed = DemoResetRequestSchema.safeParse(await readJsonBody(req))
    if (!parsed.success) return validationErrorResponse(parsed.error)
    return NextResponse.json(await loadDemoScenario(actor))
  },
  { rateLimitBucket: 'auth' }
)
