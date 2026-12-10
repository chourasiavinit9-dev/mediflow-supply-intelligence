// Domain entities, discriminated unions, and engine output interfaces for MediFlow.
export type ActorRole = 'PHARMACIST' | 'SUPPLY_MANAGER' | 'APPROVER'

export interface VerifiedActor {
  uid: string
  email: string
  name: string
  role: ActorRole
  facilityId: string | null
  authSource: 'firebase' | 'demo'
}

export type RiskLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

export type ExpiryAction =
  'EXPIRED_DISPOSE' | 'TRANSFER_OUT' | 'USE_FIRST' | 'DISCOUNT_OR_RETURN' | 'MONITOR'

export type ProposalStatus = 'PROPOSED' | 'APPROVED' | 'REJECTED'

type AuditEventType =
  | 'PROPOSAL_CREATED'
  | 'PROPOSAL_APPROVED'
  | 'PROPOSAL_REJECTED'
  | 'AI_EXPLANATION_GENERATED'
  | 'DEMO_SESSION_ISSUED'
  | 'DEMO_SCENARIO_LOADED'

export interface Facility {
  id: string
  code: string
  name: string
  region: string
  supportsColdChain: boolean
  isDemoScenario: boolean
}

export interface Medicine {
  id: string
  code: string
  name: string
  unit: string
  isEssential: boolean
  requiresColdChain: boolean
  supplierLeadTimeDays: number
  unitCostUsd: number
}

export interface BatchRecord {
  id: string
  facilityId: string
  medicineId: string
  quantity: number
  expiryDate: string
  lotNumber: string
}

export interface DailyConsumption {
  facilityId: string
  medicineId: string
  date: string
  units: number
  weekday: number
}

export interface TransportRoute {
  fromFacilityId: string
  toFacilityId: string
  distanceKm: number
  transitHours: number
  maxBatchUnits: number
  supportsColdChain: boolean
  isAvailable: boolean
}

export interface StockForecast {
  facilityId: string
  medicineId: string
  currentStock: number
  averageDailyDemand: number
  ewmaDailyDemand: number
  effectiveDailyDemand: number
  weekdayFactor: number
  daysOfCover: number | null
  predictedStockoutDate: string | null
  riskLevel: RiskLevel
  /** Units consumed on each of the last 30 recorded days, oldest first: the evidence behind the forecast. */
  recentDailyUnits: number[]
}

export interface BatchExpiryAssessment {
  batchId: string
  lotNumber: string
  facilityId: string
  medicineId: string
  quantity: number
  expiryDate: string
  daysToExpiry: number
  projectedConsumedBeforeExpiry: number
  atRiskUnits: number
  action: ExpiryAction
}

export interface SurplusAssessment {
  facilityId: string
  medicineId: string
  currentStock: number
  safetyStockUnits: number
  transferableUnits: number
  nearExpiryTransferUnits: number
}

export type ConstraintCode =
  | 'STOCK_AVAILABLE'
  | 'EXPIRY_AFTER_ARRIVAL'
  | 'DONOR_SAFETY_COVER'
  | 'ROUTE_AVAILABLE'
  | 'TRANSIT_WINDOW'
  | 'TRANSPORT_CAPACITY'

export interface ConstraintCheck {
  code: ConstraintCode
  label: string
  passed: boolean
  detail: string
}

export interface TransferProposal {
  id: string
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
  batchId: string
  quantity: number
  score: number
  status: ProposalStatus
  stateHash: string
  constraints: ConstraintCheck[]
  donorCoverAfterDays: number
  recipientCoverAfterDays: number
  expiryAfterArrivalDays: number
  transitHours: number
  distanceKm: number
  createdBy: string
  createdAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
}

export type DemandTrend = 'RISING' | 'STABLE' | 'FALLING'

/** A transfer candidate that failed at least one constraint, kept so the UI can show why. */
export interface BlockedTransfer {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
  quantity: number
  constraints: ConstraintCheck[]
  blockedReason: string
}

export interface ProcurementPlanItem {
  facilityId: string
  medicineId: string
  currentStock: number
  effectiveDailyDemand: number
  demandTrend: DemandTrend
  safetyStockUnits: number
  supplierLeadTimeDays: number
  expectedDemandDuringLeadUnits: number
  reorderPointUnits: number
  purchaseCostUsd: number
  transferCostUsd: number | null
  transferTransitHours: number | null
  recommendedOrderQty: number
  recommendedOrderDate: string
  preferTransferFirst: boolean
  transferAlternativeId: string | null
  reason: string
}

export type AiExplanationResult =
  | {
      source: 'gemini'
      model: string
      cached: boolean
      summary: string
      whyShortage: string
      affectedFacilities: string[]
      recommendedActions: string[]
      expectedEffect: string
      generatedAt: string
    }
  | {
      source: 'rule-based'
      model: 'deterministic-fallback'
      cached: boolean
      summary: string
      whyShortage: string
      affectedFacilities: string[]
      recommendedActions: string[]
      expectedEffect: string
      generatedAt: string
    }

export interface AuditLogEntry {
  id: string
  eventType: AuditEventType
  actorUid: string
  actorName: string
  actorRole: ActorRole
  targetId: string
  summary: string
  timestamp: string
}

export interface DashboardSnapshot {
  actor: VerifiedActor
  facilities: Facility[]
  medicines: Medicine[]
  batches: BatchRecord[]
  forecasts: StockForecast[]
  expiryAssessments: BatchExpiryAssessment[]
  proposals: TransferProposal[]
  procurementPlan: ProcurementPlanItem[]
  blockedTransfers: BlockedTransfer[]
  auditLogs: AuditLogEntry[]
  stateHash: string
}

export interface NetworkDataset {
  facilities: Facility[]
  medicines: Medicine[]
  batches: BatchRecord[]
  consumptionHistory: DailyConsumption[]
  routes: TransportRoute[]
  proposals: TransferProposal[]
  auditLogs: AuditLogEntry[]
}
