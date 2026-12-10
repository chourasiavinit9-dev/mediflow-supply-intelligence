// Pure prompt payload and rule-based explanation builders over already-computed engine numbers.
import type { AiExplainRequest } from '../schemas'
import type { AiExplanationResult, DashboardSnapshot, TransferProposal } from '../types'

const MAX_PROMPT_TRANSFERS = 3
const DEFAULT_QUESTION = 'Why is this shortage occurring and what transfer or reorder resolves it?'

function findTargetForecast(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return snapshot.forecasts.find(
    (f) => f.facilityId === input.recipientFacilityId && f.medicineId === input.medicineId
  )
}

function findAtRiskBatches(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return snapshot.expiryAssessments.filter(
    (e) => e.medicineId === input.medicineId && e.atRiskUnits > 0
  )
}

function describeTargetForecast(snapshot: DashboardSnapshot, input: AiExplainRequest): string {
  const forecast = findTargetForecast(snapshot, input)
  const medicine = snapshot.medicines.find((m) => m.id === input.medicineId)
  const facility = snapshot.facilities.find((f) => f.id === input.recipientFacilityId)
  const cover = forecast?.daysOfCover ?? 'N/A'
  const risk = forecast?.riskLevel ?? 'LOW'
  const name = `${facility?.name ?? input.recipientFacilityId}`
  return `${name} holds ${forecast?.currentStock ?? 0} units of ${medicine?.name ?? input.medicineId} (${cover} days cover, ${risk} risk).`
}

function describeDonorAction(top: TransferProposal | undefined): string {
  if (!top) return 'Trigger supplier procurement reorder immediately.'
  return `Transfer ${top.quantity} units from ${top.donorFacilityId} (${top.transitHours}h, score ${top.score}/100).`
}

function describeExpiryRisk(snapshot: DashboardSnapshot, input: AiExplainRequest): string {
  const risk = findAtRiskBatches(snapshot, input)[0]
  if (!risk) return 'No immediate expiry waste detected.'
  return `Batch ${risk.lotNumber} at ${risk.facilityId} has ${risk.atRiskUnits} units at expiry risk (${risk.daysToExpiry}d left).`
}

/** Honest deterministic explanation used whenever Gemini is unavailable; labelled `rule-based`, never cached. */
export function buildRuleBasedFallback(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest
): AiExplanationResult {
  const forecast = findTargetForecast(snapshot, input)
  const top = snapshot.proposals.find(
    (p) => p.recipientFacilityId === input.recipientFacilityId && p.medicineId === input.medicineId
  )
  const affected = top
    ? [input.recipientFacilityId, top.donorFacilityId]
    : [input.recipientFacilityId]
  return {
    source: 'rule-based',
    model: 'deterministic-fallback',
    cached: false,
    summary: describeTargetForecast(snapshot, input),
    whyShortage: `EWMA demand is ${forecast?.effectiveDailyDemand ?? 0} units/day with stockout on ${forecast?.predictedStockoutDate ?? 'N/A'}. ${describeExpiryRisk(snapshot, input)}`,
    affectedFacilities: affected,
    recommendedActions: [
      describeDonorAction(top),
      'Route proposal to Authorised Approver for sign-off before dispatch.',
    ],
    generatedAt: new Date().toISOString(),
  }
}

function summarizeTransfers(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return snapshot.proposals
    .filter((p) => p.medicineId === input.medicineId)
    .slice(0, MAX_PROMPT_TRANSFERS)
    .map((p) => ({
      id: p.id,
      from: p.donorFacilityId,
      to: p.recipientFacilityId,
      qty: p.quantity,
      score: p.score,
    }))
}

function summarizeExpiryRisks(snapshot: DashboardSnapshot, input: AiExplainRequest) {
  return findAtRiskBatches(snapshot, input).map((e) => ({
    facility: e.facilityId,
    lot: e.lotNumber,
    atRiskUnits: e.atRiskUnits,
    daysToExpiry: e.daysToExpiry,
  }))
}

/** Prompt carries only engine-computed figures plus the sanitised question; Gemini explains, never calculates. */
export function buildGeminiPrompt(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest,
  question: string
): string {
  return JSON.stringify({
    instruction: 'Explain computed metrics concisely. Never invent stock numbers.',
    med: snapshot.medicines.find((m) => m.id === input.medicineId),
    fc: findTargetForecast(snapshot, input),
    transfers: summarizeTransfers(snapshot, input),
    expiryRisks: summarizeExpiryRisks(snapshot, input),
    ask: question || DEFAULT_QUESTION,
  })
}
