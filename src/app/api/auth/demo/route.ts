// Route handler issuing a signed HttpOnly demo session cookie for judge evaluation.
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { buildDemoActor, createSignedSessionToken, secureRoute } from '@/lib/auth/session'
import { attachSessionCookie, readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { DemoSessionRequestSchema } from '@/lib/schemas'
import { buildAuditEntry } from '@/lib/services/auditEntry'
import { getDemoSwitchSnapshot } from '@/lib/services/supplyService'

export const POST = secureRoute(
  async (req: NextRequest) => {
    const parsed = DemoSessionRequestSchema.safeParse(await readJsonBody(req))
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const demoActor = buildDemoActor(parsed.data.role, parsed.data.facilityId)
    const entry = buildAuditEntry({
      actor: demoActor,
      eventType: 'DEMO_SESSION_ISSUED',
      targetId: demoActor.uid,
      summary: `Demo session switched to ${demoActor.role}`,
    })
    const snapshot = await getDemoSwitchSnapshot(demoActor, entry)
    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
    return attachSessionCookie(
      NextResponse.json({ actor: demoActor, snapshot }, { status: 200 }),
      createSignedSessionToken(demoActor),
      isHttps
    )
  },
  { allowAnonymous: true, rateLimitBucket: 'auth' }
)
