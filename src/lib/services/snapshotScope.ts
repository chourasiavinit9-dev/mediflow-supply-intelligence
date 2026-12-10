// Role-scoped dashboard snapshot projection: each actor sees only facilities they may view.
import 'server-only'
import { SECURITY_LIMITS, SIMULATION_REFERENCE_DATE } from '../constants'
import { canViewFacility } from '../engine/decisionPolicy'
import type { EngineRunResult } from '../engine/networkEngine'
import { buildProcurementPlan } from '../engine/procurementPlanner'
import type {
  DashboardSnapshot,
  NetworkDataset,
  ProcurementPlanItem,
  TransferProposal,
  VerifiedActor,
} from '../types'

function buildVisibleProcurementPlan(
  dataset: NetworkDataset,
  engine: EngineRunResult,
  proposals: TransferProposal[],
  canView: (facilityId: string) => boolean
): ProcurementPlanItem[] {
  return buildProcurementPlan({
    forecasts: engine.forecasts,
    medicines: dataset.medicines,
    proposals,
    referenceDate: SIMULATION_REFERENCE_DATE,
  }).filter((item) => canView(item.facilityId))
}

export function scopeSnapshotForActor(
  actor: VerifiedActor,
  dataset: NetworkDataset,
  engine: EngineRunResult
): DashboardSnapshot {
  const canView = (facilityId: string) => canViewFacility(actor, facilityId)
  const proposals = dataset.proposals.filter(
    (p) => canView(p.recipientFacilityId) || canView(p.donorFacilityId)
  )
  return {
    actor,
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    batches: dataset.batches.filter((b) => canView(b.facilityId)),
    forecasts: engine.forecasts.filter((f) => canView(f.facilityId)),
    expiryAssessments: engine.expiryAssessments.filter((e) => canView(e.facilityId)),
    proposals,
    procurementPlan: buildVisibleProcurementPlan(dataset, engine, proposals, canView),
    blockedTransfers: engine.transfers.blocked.filter(
      (b) => canView(b.recipientFacilityId) || canView(b.donorFacilityId)
    ),
    auditLogs: dataset.auditLogs.slice(0, SECURITY_LIMITS.AUDIT_LOG_SNAPSHOT_LIMIT),
    stateHash: engine.stateHash,
  }
}
