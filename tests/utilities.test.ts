import { describe, expect, it } from 'vitest'
import { addDaysIso, diffDaysIso, getUtcWeekday } from '@/lib/engine/dateUtils'
import { fnv1a32 } from '@/lib/engine/hashUtils'
import { roundToHundredth, roundToTenth } from '@/lib/engine/rounding'
import { API_ERRORS } from '@/lib/constants'
import { conflictError, forbiddenError, notFoundError, unauthorizedError } from '@/lib/errors'

describe('date helpers', () => {
  it('adds days across month, year, and leap-day boundaries', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDaysIso('2026-12-10', -10)).toBe('2026-11-30')
  })

  it('returns signed whole-day differences and the UTC weekday', () => {
    expect(diffDaysIso('2026-12-20', '2026-12-10')).toBe(10)
    expect(diffDaysIso('2026-12-01', '2026-12-10')).toBe(-9)
    expect(getUtcWeekday('2026-12-10')).toBe(4)
  })
})

describe('hash and rounding helpers', () => {
  it('matches published FNV-1a 32-bit vectors', () => {
    expect(fnv1a32('')).toBe('811c9dc5')
    expect(fnv1a32('a')).toBe('e40c292c')
  })

  it('rounds to one and two decimals', () => {
    expect(roundToTenth(1.26)).toBe(1.3)
    expect(roundToHundredth(1.2349)).toBe(1.23)
  })
})

describe('typed domain errors', () => {
  it('map to stable status codes and public messages', () => {
    expect(unauthorizedError()).toMatchObject({ status: 401, code: API_ERRORS.UNAUTHORIZED })
    expect(forbiddenError()).toMatchObject({ status: 403, code: API_ERRORS.FORBIDDEN })
    expect(notFoundError()).toMatchObject({ status: 404, code: API_ERRORS.NOT_FOUND })
    expect(conflictError('custom')).toMatchObject({ status: 409, publicMessage: 'custom' })
  })
})
