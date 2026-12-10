// Id-to-display-name lookups so tables show facility and medicine names instead of raw ids.
import type { Facility, Medicine } from '@/lib/types'

export interface NameLookup {
  facilities: Map<string, string>
  medicines: Map<string, string>
}

export function buildNameLookup(facilities: Facility[], medicines: Medicine[]): NameLookup {
  return {
    facilities: new Map(facilities.map((facility) => [facility.id, facility.name])),
    medicines: new Map(medicines.map((medicine) => [medicine.id, medicine.name])),
  }
}

export function nameOf(names: Map<string, string>, id: string): string {
  return names.get(id) ?? id
}
