// Shared fixed-precision rounding for cover days, shelf life, and consumption figures.
const TENTHS = 10
const HUNDREDTHS = 100

export function roundToTenth(value: number): number {
  return Math.round(value * TENTHS) / TENTHS
}

export function roundToHundredth(value: number): number {
  return Math.round(value * HUNDREDTHS) / HUNDREDTHS
}
