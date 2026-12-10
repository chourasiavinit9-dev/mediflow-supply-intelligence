// Shared JSON body parsing, Zod validation response, and cookie helper for API routes.
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import type { ZodError } from 'zod'
import { API_ERRORS, SECURITY_LIMITS } from '../constants'

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  try {
    return await req.json()
  } catch {
    return null
  }
}

export function validationErrorResponse(error: ZodError): NextResponse {
  return NextResponse.json(
    {
      error: API_ERRORS.VALIDATION_ERROR,
      message: 'Request validation failed',
      issues: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    },
    { status: 400 }
  )
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  isHttps = false
): NextResponse {
  res.cookies.set(SECURITY_LIMITS.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: SECURITY_LIMITS.SESSION_TTL_SECONDS,
  })
  return res
}
