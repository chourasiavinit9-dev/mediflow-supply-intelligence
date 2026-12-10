// Route handler verifying Firebase ID tokens server-side and issuing a signed session cookie.
import 'server-only'
import { type NextRequest, NextResponse } from 'next/server'
import {
  createSignedSessionToken,
  secureRoute,
  verifyFirebaseBearerToken,
} from '@/lib/auth/session'
import { attachSessionCookie, readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { API_ERRORS } from '@/lib/constants'
import { FirebaseLoginRequestSchema } from '@/lib/schemas'

export const POST = secureRoute(
  async (req: NextRequest) => {
    const payload = await readJsonBody(req)
    const parsed = FirebaseLoginRequestSchema.safeParse(payload)
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const verifiedActor = await verifyFirebaseBearerToken(parsed.data.idToken)
    if (!verifiedActor) {
      return NextResponse.json(
        { error: API_ERRORS.UNAUTHORIZED, message: 'Firebase token verification failed' },
        { status: 401 }
      )
    }
    const isHttps =
      req.nextUrl.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https'
    return attachSessionCookie(
      NextResponse.json({ actor: verifiedActor }, { status: 200 }),
      createSignedSessionToken(verifiedActor),
      isHttps
    )
  },
  { allowAnonymous: true, rateLimitBucket: 'auth' }
)
