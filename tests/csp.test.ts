import { describe, expect, it } from 'vitest'
import { buildContentSecurityPolicy } from '@/lib/security/csp'

function directive(policy: string, name: string): string {
  return policy.split('; ').find((part) => part.startsWith(`${name} `)) ?? ''
}

describe('buildContentSecurityPolicy', () => {
  const policy = buildContentSecurityPolicy('abc123nonce', false)

  it('binds scripts to the per-request nonce and never allows inline scripts', () => {
    const scriptSrc = directive(policy, 'script-src')
    expect(scriptSrc).toContain("'nonce-abc123nonce'")
    expect(scriptSrc).toContain("'strict-dynamic'")
    expect(scriptSrc).not.toContain("'unsafe-inline'")
    expect(scriptSrc).not.toContain("'unsafe-eval'")
  })

  it('blocks framing, plugins, and base-tag injection', () => {
    expect(policy).toContain("frame-ancestors 'none'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).toContain("base-uri 'self'")
    expect(policy).toContain("form-action 'self'")
  })

  it('permits eval only in development builds', () => {
    expect(directive(buildContentSecurityPolicy('n', true), 'script-src')).toContain(
      "'unsafe-eval'"
    )
  })

  it('limits network connections to self and the Firebase auth endpoints', () => {
    const connectSrc = directive(policy, 'connect-src')
    expect(connectSrc).toContain('https://identitytoolkit.googleapis.com')
    expect(connectSrc).not.toContain('*')
  })
})
