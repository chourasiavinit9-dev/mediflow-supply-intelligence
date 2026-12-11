// Pure builder of the A/B/C worked example (stock matrix and plain-language findings) from the live snapshot.
import type { DashboardSnapshot, Facility, Medicine, TransferProposal } from '@/lib/types'
import { countLabel } from './copy'

export interface ScenarioMatrix {
  facilities: Facility[]
  medicines: Medicine[]
  stockAt: (facilityId: string, medicineId: string) => number | null
}

export interface ScenarioFindings {
  stockout: string | null
  expiry: string | null
  transfer: string | null
  medicineLines: string[]
}

const CORE_MEDICINE_COUNT = 3

function scenarioFacilities(snapshot: DashboardSnapshot): Facility[] {
  return snapshot.facilities.filter((facility) => facility.isDemoScenario)
}

function inScenario(proposal: TransferProposal, facilityIds: Set<string>): boolean {
  return facilityIds.has(proposal.donorFacilityId) && facilityIds.has(proposal.recipientFacilityId)
}

export function buildScenarioMatrix(snapshot: DashboardSnapshot): ScenarioMatrix {
  const stock = new Map(
    snapshot.forecasts.map((f) => [`${f.facilityId}:${f.medicineId}`, f.currentStock])
  )
  return {
    facilities: scenarioFacilities(snapshot),
    medicines: snapshot.medicines.slice(0, CORE_MEDICINE_COUNT),
    stockAt: (facilityId, medicineId) => stock.get(`${facilityId}:${medicineId}`) ?? null,
  }
}

function facilityLabel(snapshot: DashboardSnapshot, facilityId: string): string {
  const code = snapshot.facilities.find((facility) => facility.id === facilityId)?.code
  return code ? `Facility ${code}` : facilityId
}

function medicineLabel(snapshot: DashboardSnapshot, medicineId: string): string {
  const name = snapshot.medicines.find((medicine) => medicine.id === medicineId)?.name
  return name ?? medicineId
}

function describeStockout(snapshot: DashboardSnapshot, ids: Set<string>): string | null {
  const first = snapshot.forecasts
    .filter(
      (f) => ids.has(f.facilityId) && f.daysOfCover !== null && f.predictedStockoutDate !== null
    )
    .sort((a, b) => (a.daysOfCover ?? 0) - (b.daysOfCover ?? 0))[0]
  if (!first || first.daysOfCover === null) return null
  const days = Math.round(first.daysOfCover)
  return `${facilityLabel(snapshot, first.facilityId)} runs out of ${medicineLabel(snapshot, first.medicineId)} in about ${countLabel(days, 'day')} (predicted ${first.predictedStockoutDate}).`
}

function leadProposal(snapshot: DashboardSnapshot, ids: Set<string>): TransferProposal | undefined {
  return snapshot.proposals.find((p) => inScenario(p, ids) && p.status === 'PROPOSED')
}

/** Expiry risk of the batch the lead transfer draws from, else the largest at-risk batch in the scenario. */
function describeExpiry(snapshot: DashboardSnapshot, ids: Set<string>): string | null {
  const donorBatchId = leadProposal(snapshot, ids)?.batchId
  const atRisk = snapshot.expiryAssessments
    .filter((e) => ids.has(e.facilityId) && e.atRiskUnits > 0)
    .sort((a, b) => b.atRiskUnits - a.atRiskUnits)
  const chosen = atRisk.find((e) => e.batchId === donorBatchId) ?? atRisk[0]
  if (!chosen) return null
  return `${facilityLabel(snapshot, chosen.facilityId)} has ${countLabel(chosen.atRiskUnits, 'unit')} of ${medicineLabel(snapshot, chosen.medicineId)} at risk of expiring (lot ${chosen.lotNumber}, ${countLabel(chosen.daysToExpiry, 'day')} left).`
}

function describeTransfer(snapshot: DashboardSnapshot, ids: Set<string>): string | null {
  const top = leadProposal(snapshot, ids)
  if (!top) return null
  const donor = facilityLabel(snapshot, top.donorFacilityId)
  const recipient = facilityLabel(snapshot, top.recipientFacilityId)
  return `Proposal: move ${countLabel(top.quantity, 'unit')} of ${medicineLabel(snapshot, top.medicineId)} from ${donor} to ${recipient}; ${countLabel(top.expiryAfterArrivalDays, 'day')} of shelf life remain on arrival, ${donor} keeps ${countLabel(top.donorCoverAfterDays, 'day')} of cover, ${top.transitHours} h transit. Pending an authorised approver; never executed automatically.`
}

function describeMedicine(
  snapshot: DashboardSnapshot,
  medicine: Medicine,
  ids: Set<string>
): string {
  const related = snapshot.proposals.filter(
    (p) => p.medicineId === medicine.id && inScenario(p, ids)
  )
  const label = (facilityIds: string[]) =>
    [...new Set(facilityIds)].map((id) => facilityLabel(snapshot, id)).join(' and ')
  if (related.length === 0) return `${medicine.name}: no transfer needed.`
  return `${medicine.name}: short at ${label(related.map((p) => p.recipientFacilityId))}; donor ${label(related.map((p) => p.donorFacilityId))}.`
}

export function buildScenarioFindings(snapshot: DashboardSnapshot): ScenarioFindings {
  const ids = new Set(scenarioFacilities(snapshot).map((facility) => facility.id))
  return {
    stockout: describeStockout(snapshot, ids),
    expiry: describeExpiry(snapshot, ids),
    transfer: describeTransfer(snapshot, ids),
    medicineLines: snapshot.medicines
      .slice(0, CORE_MEDICINE_COUNT)
      .map((medicine) => describeMedicine(snapshot, medicine, ids)),
  }
}
