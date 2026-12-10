// Route handler issuing a signed HttpOnly demo session cookie for judge evaluation.
import 'server-only'
import { randomUUID } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { buildDemoActor, createSignedSessionToken, secureRoute } from '@/lib/auth/session'
import { attachSessionCookie, readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { getSupplyStore } from '@/lib/data/store'
import { DemoSessionRequestSchema } from '@/lib/schemas'

export const POST = secureRoute(
  async (req: NextRequest) => {
    const parsed = DemoSessionRequestSchema.safeParse(await readJsonBody(req))
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const demoActor = buildDemoActor(parsed.data.role, parsed.data.facilityId)
    await getSupplyStore().appendAuditLog({
      id: `AUD-${randomUUID().slice(0, 8)}`,
      eventType: 'DEMO_SESSION_ISSUED',
      actorUid: demoActor.uid,
      actorName: demoActor.name,
      actorRole: demoActor.role,
      targetId: demoActor.uid,
      summary: `Demo session switched to ${demoActor.role}`,
      timestamp: new Date().toISOString(),
    })
    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
    return attachSessionCookie(
      NextResponse.json({ actor: demoActor }, { status: 200 }),
      createSignedSessionToken(demoActor),
      isHttps
    )
  },
  { allowAnonymous: true, rateLimitBucket: 'auth' }
)
