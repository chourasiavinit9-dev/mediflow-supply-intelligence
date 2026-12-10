import { createHmac } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildDemoActor,
  createSignedSessionToken,
  verifySignedSessionToken,
} from '@/lib/auth/session'
import { SECURITY_LIMITS } from '@/lib/constants'

const STRONG_SECRET = 'unit-test-secret-with-at-least-32-characters'
const MS_PER_SECOND = 1000

function signWith(secret: string, payload: unknown): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const signature = createHmac('sha256', secret).update(encoded).digest('base64url')
  return `${encoded}.${signature}`
}

describe('signed session tokens', () => {
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.MEDIFLOW_SESSION_SECRET
  })

  it('round-trips the verified actor including role and facility', () => {
    const actor = buildDemoActor('PHARMACIST', 'FAC-C')
    expect(verifySignedSessionToken(createSignedSessionToken(actor))).toEqual(actor)
  })

  it('rejects a payload edited to escalate the role while keeping the old signature', () => {
    const token = createSignedSessionToken(buildDemoActor('PHARMACIST'))
    const [encoded, signature] = token.split('.')
    const payload = JSON.parse(Buffer.from(encoded ?? '', 'base64url').toString('utf8'))
    payload.actor.role = 'APPROVER'
    const forgedBody = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
    expect(verifySignedSessionToken(`${forgedBody}.${signature}`)).toBeNull()
  })

  it('rejects a correctly signed payload whose actor shape is invalid', () => {
    process.env.MEDIFLOW_SESSION_SECRET = STRONG_SECRET
    const badActor = { uid: 'u', email: 'a@b.c', name: 'X', role: 'ROOT', facilityId: null }
    const token = signWith(STRONG_SECRET, { actor: badActor, exp: Date.now() + MS_PER_SECOND })
    expect(verifySignedSessionToken(token)).toBeNull()
  })

  it('rejects tokens after the session TTL elapses', () => {
    vi.useFakeTimers()
    const token = createSignedSessionToken(buildDemoActor('APPROVER'))
    vi.advanceTimersByTime((SECURITY_LIMITS.SESSION_TTL_SECONDS + 1) * MS_PER_SECOND)
    expect(verifySignedSessionToken(token)).toBeNull()
  })

  it.each(['', 'no-dot', 'a.b.c', '.signature', 'payload.'])(
    'rejects malformed token %j',
    (token) => {
      expect(verifySignedSessionToken(token)).toBeNull()
    }
  )

  it('does not accept tokens signed with a published or guessable constant secret', () => {
    const actor = buildDemoActor('APPROVER')
    const forged = signWith('mediflow-local-demo-hmac-key-2026', {
      actor,
      exp: Date.now() + MS_PER_SECOND * 60,
    })
    expect(verifySignedSessionToken(forged)).toBeNull()
  })

  it('verifies with the configured secret and fails once the secret changes', () => {
    process.env.MEDIFLOW_SESSION_SECRET = STRONG_SECRET
    const token = createSignedSessionToken(buildDemoActor('SUPPLY_MANAGER'))
    expect(verifySignedSessionToken(token)).not.toBeNull()
    process.env.MEDIFLOW_SESSION_SECRET = `${STRONG_SECRET}-rotated`
    expect(verifySignedSessionToken(token)).toBeNull()
  })

  it('ignores a configured secret that is shorter than the minimum length', () => {
    process.env.MEDIFLOW_SESSION_SECRET = 'too-short'
    const forged = signWith('too-short', {
      actor: buildDemoActor('APPROVER'),
      exp: Date.now() + 5000,
    })
    expect(verifySignedSessionToken(forged)).toBeNull()
  })
})

describe('demo actor construction', () => {
  it('scopes only pharmacists to a facility and defaults to Facility A', () => {
    expect(buildDemoActor('PHARMACIST').facilityId).toBe('FAC-A')
    expect(buildDemoActor('PHARMACIST', 'FAC-D').facilityId).toBe('FAC-D')
    expect(buildDemoActor('SUPPLY_MANAGER', 'FAC-D').facilityId).toBeNull()
    expect(buildDemoActor('APPROVER').authSource).toBe('demo')
  })
})
