// Deterministic FNV-1a 32-bit hashing for state change detection and AI explanation caching.
const FNV_OFFSET_BASIS = 0x811c9dc5
const FNV_PRIME = 0x01000193
const HEX_RADIX = 16
const HEX_DIGITS = 8

export function fnv1a32(input: string): string {
  let hash = FNV_OFFSET_BASIS
  for (let index = 0; index < input.length; index++) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, FNV_PRIME)
  }
  return (hash >>> 0).toString(HEX_RADIX).padStart(HEX_DIGITS, '0')
}
