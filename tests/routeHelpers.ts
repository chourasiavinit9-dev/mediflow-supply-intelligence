// Builds NextRequest objects with an optional signed demo-session cookie for route tests.
import { NextRequest } from 'next/server'
import { buildDemoActor, createSignedSessionToken } from '@/lib/auth/session'
import { SECURITY_LIMITS } from '@/lib/constants'
import type { ActorRole } from '@/lib/types'

export function makeRequest(params: {
  url: string
  method?: string
  body?: unknown
  role?: ActorRole
  facilityId?: string
}): NextRequest {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (params.role) {
    const token = createSignedSessionToken(buildDemoActor(params.role, params.facilityId))
    headers.set('cookie', `${SECURITY_LIMITS.SESSION_COOKIE_NAME}=${token}`)
  }
  return new NextRequest(params.url, {
    method: params.method ?? 'GET',
    headers,
    body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
  })
}
