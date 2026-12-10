import { describe, expect, it, vi } from 'vitest'
import { SECURITY_LIMITS } from '@/lib/constants'
import { checkRateLimit, resetRateLimitsForTest } from '@/lib/security/rateLimit'
import { sanitizeNoteInput, sanitizePromptInput } from '@/lib/security/sanitize'

describe('prompt and note sanitising', () => {
  it('removes script blocks, javascript: URLs, and inline event handlers', () => {
    const cleaned = sanitizePromptInput('<script>alert(1)</script>hello javascript:run() onclick=x')
    expect(cleaned).not.toMatch(/script|javascript:|onclick=/i)
    expect(cleaned).toContain('hello')
  })

  it('neutralises template and markup characters that could steer a prompt', () => {
    expect(sanitizePromptInput('use `tool` {{system}} <b>now</b>')).not.toMatch(/[`{}<>]/)
  })

  it('collapses control characters and whitespace', () => {
    expect(sanitizePromptInput('a\u0000\u0007b\n\n\t c')).toBe('a b c')
  })

  it('caps prompt input and notes at their documented limits', () => {
    const long = 'x'.repeat(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS * 2)
    expect(sanitizePromptInput(long)).toHaveLength(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS)
    expect(sanitizeNoteInput(long)).toHaveLength(SECURITY_LIMITS.MAX_NOTES_CHARS)
  })
})

describe('sliding-window rate limiter', () => {
  it('blocks after the per-bucket limit and isolates clients and buckets', () => {
    resetRateLimitsForTest()
    for (let hit = 0; hit < SECURITY_LIMITS.RATE_LIMIT_AI_MAX; hit++) {
      expect(checkRateLimit('ai', '10.0.0.1')).toBe(true)
    }
    expect(checkRateLimit('ai', '10.0.0.1')).toBe(false)
    expect(checkRateLimit('ai', '10.0.0.2')).toBe(true)
    expect(checkRateLimit('auth', '10.0.0.1')).toBe(true)
  })

  it('admits requests again once the window has passed', () => {
    resetRateLimitsForTest()
    vi.useFakeTimers()
    for (let hit = 0; hit < SECURITY_LIMITS.RATE_LIMIT_AUTH_MAX; hit++) checkRateLimit('auth', 'ip')
    expect(checkRateLimit('auth', 'ip')).toBe(false)
    vi.advanceTimersByTime(SECURITY_LIMITS.RATE_LIMIT_WINDOW_MS + 1)
    expect(checkRateLimit('auth', 'ip')).toBe(true)
    vi.useRealTimers()
  })
})
