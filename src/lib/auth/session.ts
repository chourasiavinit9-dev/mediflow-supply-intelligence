// Server-only session signing, Firebase ID token verification, and secureRoute wrapper.
import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { type NextRequest, NextResponse } from 'next/server'
import { API_ERRORS, BEARER_PREFIX, DEMO_ACTORS, SECURITY_LIMITS } from '../constants'
import { AppError, payloadTooLargeError, unauthorizedError } from '../errors'
import { getAdminAuth } from '../firebase/admin'
import { logger } from '../logger'
import { ActorRoleSchema, SessionTokenPayloadSchema } from '../schemas'
import { checkRateLimit } from '../security/rateLimit'
import type { ActorRole, VerifiedActor } from '../types'

const SESSION_SECRET_BYTES = 32
const MS_PER_SECOND = 1000
const processSessionSecret = randomBytes(SESSION_SECRET_BYTES).toString('hex')

/** Uses MEDIFLOW_SESSION_SECRET when strong enough, else a random per-process key (never a published constant). */
function getSessionSecret(): string {
  const configured = process.env.MEDIFLOW_SESSION_SECRET
  const isStrong =
    configured !== undefined && configured.length >= SECURITY_LIMITS.SESSION_SECRET_MIN_CHARS
  return isStrong ? configured : processSessionSecret
}

function signPayload(encoded: string): string {
  return createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url')
}

export function createSignedSessionToken(actor: VerifiedActor): string {
  const payload = { actor, exp: Date.now() + SECURITY_LIMITS.SESSION_TTL_SECONDS * MS_PER_SECOND }
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  return `${encoded}.${signPayload(encoded)}`
}

function hasValidSignature(encoded: string, signature: string): boolean {
  const received = Buffer.from(signature, 'utf8')
  const expected = Buffer.from(signPayload(encoded), 'utf8')
  return received.length === expected.length && timingSafeEqual(received, expected)
}

function decodeSessionPayload(encoded: string): VerifiedActor | null {
  try {
    const json: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
    const parsed = SessionTokenPayloadSchema.safeParse(json)
    return parsed.success && parsed.data.exp >= Date.now() ? parsed.data.actor : null
  } catch {
    return null
  }
}

export function verifySignedSessionToken(token: string): VerifiedActor | null {
  const [encoded, signature, ...extra] = token.split('.')
  if (!encoded || !signature || extra.length > 0) return null
  return hasValidSignature(encoded, signature) ? decodeSessionPayload(encoded) : null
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
  if (authHeader?.startsWith(BEARER_PREFIX)) {
    const token = authHeader.slice(BEARER_PREFIX.length).trim()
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
    return mapRouteError(payloadTooLargeError())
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
