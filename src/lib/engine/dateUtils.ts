// Deterministic UTC date helpers anchored on ISO YYYY-MM-DD strings.
const MS_PER_DAY = 86_400_000
const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length

function parseIsoDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00.000Z`)
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH)
}

export function addDaysIso(isoDate: string, days: number): string {
  const utcMs = parseIsoDate(isoDate).getTime() + days * MS_PER_DAY
  return formatIsoDate(new Date(utcMs))
}

export function diffDaysIso(targetIso: string, baseIso: string): number {
  const diffMs = parseIsoDate(targetIso).getTime() - parseIsoDate(baseIso).getTime()
  return Math.round(diffMs / MS_PER_DAY)
}

export function getUtcWeekday(isoDate: string): number {
  return parseIsoDate(isoDate).getUTCDay()
}
