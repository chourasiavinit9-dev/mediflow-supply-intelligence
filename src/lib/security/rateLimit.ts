// In-memory sliding-window rate limiter for auth and AI endpoints.
import 'server-only'
import { SECURITY_LIMITS } from '../constants'

const bucketHits = new Map<string, number[]>()

export function checkRateLimit(bucket: 'auth' | 'ai', clientKey: string): boolean {
  const now = Date.now()
  const cutoff = now - SECURITY_LIMITS.RATE_LIMIT_WINDOW_MS
  const limit =
    bucket === 'ai' ? SECURITY_LIMITS.RATE_LIMIT_AI_MAX : SECURITY_LIMITS.RATE_LIMIT_AUTH_MAX
  const compositeKey = `${bucket}:${clientKey}`
  const active = (bucketHits.get(compositeKey) ?? []).filter((ts) => ts > cutoff)
  if (active.length >= limit) {
    bucketHits.set(compositeKey, active)
    return false
  }
  active.push(now)
  bucketHits.set(compositeKey, active)
  return true
}

export function resetRateLimitsForTest(): void {
  bucketHits.clear()
}
