// Shared JSON body parsing, Zod validation response, and cookie helper for API routes.
import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import type { ZodError } from 'zod'
import { API_ERRORS, SECURITY_LIMITS } from '../constants'
import { payloadTooLargeError } from '../errors'

/** Reads the body as a stream and aborts once it exceeds the cap, so a missing or false Content-Length cannot bypass it. */
async function readCappedBody(req: NextRequest): Promise<string> {
  const reader = req.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let received = 0
  for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
    received += chunk.value.byteLength
    if (received > SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES) {
      await reader.cancel()
      throw payloadTooLargeError()
    }
    chunks.push(chunk.value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function readJsonBody(req: NextRequest): Promise<unknown> {
  const text = await readCappedBody(req)
  try {
    return JSON.parse(text)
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
