// Pure builder of the medicine x facility inventory grid: units, cover, risk and soonest-expiring batch per cell.
import type {
  BatchExpiryAssessment,
  DashboardSnapshot,
  Facility,
  Medicine,
  RiskLevel,
} from '@/lib/types'

export interface SoonestBatch {
  lotNumber: string
  expiryDate: string
  daysToExpiry: number
}

export interface NetworkCell {
  facilityId: string
  units: number
  daysOfCover: number | null
  riskLevel: RiskLevel
  soonestBatch: SoonestBatch | null
}

export interface NetworkRow {
  medicine: Medicine
  cells: NetworkCell[]
}

export interface NetworkGrid {
  facilities: Facility[]
  rows: NetworkRow[]
}

function pairKey(facilityId: string, medicineId: string): string {
  return `${facilityId}:${medicineId}`
}

/** Earliest unexpired batch that still holds stock, per facility and medicine. */
function soonestBatches(assessments: BatchExpiryAssessment[]): Map<string, SoonestBatch> {
  const soonest = new Map<string, SoonestBatch>()
  for (const batch of assessments) {
    if (batch.quantity <= 0 || batch.daysToExpiry <= 0) continue
    const key = pairKey(batch.facilityId, batch.medicineId)
    const current = soonest.get(key)
    if (!current || batch.daysToExpiry < current.daysToExpiry) {
      soonest.set(key, {
        lotNumber: batch.lotNumber,
        expiryDate: batch.expiryDate,
        daysToExpiry: batch.daysToExpiry,
      })
    }
  }
  return soonest
}

export function buildNetworkGrid(snapshot: DashboardSnapshot): NetworkGrid {
  const forecasts = new Map(snapshot.forecasts.map((f) => [pairKey(f.facilityId, f.medicineId), f]))
  const batches = soonestBatches(snapshot.expiryAssessments)
  const facilities = snapshot.facilities.filter((facility) =>
    snapshot.forecasts.some((forecast) => forecast.facilityId === facility.id)
  )
  const rows = snapshot.medicines.map((medicine) => ({
    medicine,
    cells: facilities.map((facility) => {
      const key = pairKey(facility.id, medicine.id)
      const forecast = forecasts.get(key)
      return {
        facilityId: facility.id,
        units: forecast?.currentStock ?? 0,
        daysOfCover: forecast?.daysOfCover ?? null,
        riskLevel: forecast?.riskLevel ?? 'LOW',
        soonestBatch: batches.get(key) ?? null,
      }
    }),
  }))
  return { facilities, rows }
}
