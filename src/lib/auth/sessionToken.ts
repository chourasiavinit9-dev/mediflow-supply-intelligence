// Signs and verifies the HttpOnly session cookie payload with an HMAC; never trusts unsigned input.
import 'server-only'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { SECURITY_LIMITS } from '../constants'
import { SessionTokenPayloadSchema } from '../schemas'
import type { VerifiedActor } from '../types'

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
