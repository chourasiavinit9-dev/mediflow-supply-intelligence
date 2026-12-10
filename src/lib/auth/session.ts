// Server-only session signing, Firebase ID token verification, and secureRoute wrapper.
import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { type NextRequest, NextResponse } from 'next/server'
import { API_ERRORS, DEMO_ACTORS, SECURITY_LIMITS } from '../constants'
import { AppError, unauthorizedError } from '../errors'
import { getAdminAuth } from '../firebase/admin'
import { logger } from '../logger'
import { ActorRoleSchema } from '../schemas'
import { checkRateLimit } from '../security/rateLimit'
import type { ActorRole, VerifiedActor } from '../types'

interface SessionTokenPayload {
  actor: VerifiedActor
  exp: number
}

function getSessionSecret(): string {
  const configured = process.env.MEDIFLOW_SESSION_SECRET
  if (configured && configured.length >= 16) return configured
  return SECURITY_LIMITS.DEV_FALLBACK_SECRET
}

function signPayload(encoded: string): string {
  return createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url')
}

export function createSignedSessionToken(actor: VerifiedActor): string {
  const payload: SessionTokenPayload = {
    actor,
    exp: Date.now() + SECURITY_LIMITS.SESSION_TTL_SECONDS * 1000,
  }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${encoded}.${signPayload(encoded)}`
}

export function verifySignedSessionToken(token: string): VerifiedActor | null {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [encoded, sig] = parts
  if (!encoded || !sig) return null
  const expected = signPayload(encoded)
  const sigBuf = Buffer.from(sig, 'utf8')
  const expBuf = Buffer.from(expected, 'utf8')
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload
    if (!parsed.actor || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null
    return parsed.actor
  } catch {
    return null
  }
}

export function buildDemoActor(role: ActorRole, facilityId?: string): VerifiedActor {
  const preset = DEMO_ACTORS[role]
  return {
    uid: preset.uid,
    email: preset.email,
    name: preset.name,
    role,
    facilityId: role === 'PHARMACIST' ? (facilityId ?? preset.facilityId) : null,
    authSource: 'demo',
  }
}

export async function verifyFirebaseBearerToken(idToken: string): Promise<VerifiedActor | null> {
  const adminAuth = await getAdminAuth()
  if (!adminAuth) return null
  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true)
    if (!decoded.email_verified || !decoded.email) return null
    const claimRole = ActorRoleSchema.safeParse(decoded.role)
    const role: ActorRole = claimRole.success ? claimRole.data : 'PHARMACIST'
    const facilityClaim = typeof decoded.facilityId === 'string' ? decoded.facilityId : null
    return {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : decoded.email,
      role,
      facilityId: role === 'PHARMACIST' ? (facilityClaim ?? 'FAC-A') : null,
      authSource: 'firebase',
    }
  } catch {
    return null
  }
}

async function readCookieFallback(): Promise<string | undefined> {
  try {
    const cookieStore = await cookies()
    return cookieStore.get(SECURITY_LIMITS.SESSION_COOKIE_NAME)?.value
  } catch {
    return undefined
  }
}

async function resolveActorFromRequest(req: NextRequest): Promise<VerifiedActor | null> {
  const authHeader = req.headers.get('authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim()
    if (token) return verifyFirebaseBearerToken(token)
  }
  const cookieVal =
    req.cookies.get(SECURITY_LIMITS.SESSION_COOKIE_NAME)?.value ?? (await readCookieFallback())
  return cookieVal ? verifySignedSessionToken(cookieVal) : null
}

function getClientIp(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1'
}

export interface RouteOptions {
  allowAnonymous?: boolean
  rateLimitBucket?: 'auth' | 'ai'
}

function mapRouteError(error: unknown): NextResponse {
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.code, message: error.publicMessage },
      { status: error.status }
    )
  }
  logger.error('unhandled_api_error', { name: error instanceof Error ? error.name : 'unknown' })
  return NextResponse.json(
    { error: API_ERRORS.INTERNAL_ERROR, message: 'Internal service error' },
    { status: 500 }
  )
}

function checkPreconditions(req: NextRequest, options: RouteOptions): NextResponse | null {
  const contentLength = Number(req.headers.get('content-length') ?? '0')
  if (contentLength > SECURITY_LIMITS.MAX_REQUEST_BODY_BYTES) {
    return NextResponse.json(
      { error: API_ERRORS.PAYLOAD_TOO_LARGE, message: 'Request payload too large' },
      { status: 413 }
    )
  }
  if (options.rateLimitBucket && !checkRateLimit(options.rateLimitBucket, getClientIp(req))) {
    return NextResponse.json(
      { error: API_ERRORS.RATE_LIMITED, message: 'Too many requests; retry shortly' },
      { status: 429 }
    )
  }
  return null
}

export function secureRoute(
  handler: (req: NextRequest, actor: VerifiedActor) => Promise<NextResponse>,
  options: RouteOptions = {}
): (req: NextRequest) => Promise<NextResponse> {
  return async (req: NextRequest): Promise<NextResponse> => {
    const precheck = checkPreconditions(req, options)
    if (precheck) return precheck
    try {
      const actor = await resolveActorFromRequest(req)
      if (!actor && !options.allowAnonymous) throw unauthorizedError()
      return await handler(req, actor ?? buildDemoActor('SUPPLY_MANAGER'))
    } catch (error) {
      return mapRouteError(error)
    }
  }
}
