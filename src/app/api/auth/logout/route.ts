// Route handler clearing the MediFlow session cookie after optional body validation.
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { SECURITY_LIMITS } from '@/lib/constants'
import { LogoutRequestSchema } from '@/lib/schemas'

export const POST = secureRoute(
  async (req: NextRequest) => {
    const parsed = LogoutRequestSchema.safeParse(await readJsonBody(req))
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const response = NextResponse.json({ ok: true }, { status: 200 })
    response.cookies.delete(SECURITY_LIMITS.SESSION_COOKIE_NAME)
    return response
  },
  { allowAnonymous: true }
)
