// Pure prompt and rule-based explanation builders; every number comes from the engine facts.
import type { AiExplainRequest } from '../schemas'
import type { AiExplanationResult, DashboardSnapshot } from '../types'
import { buildExplanationFacts, type ExplanationFacts } from './aiFacts'

const DEFAULT_QUESTION =
  'Why may this shortage occur, who is affected, and which action reduces the risk?'
const NO_FACTS_MESSAGE = 'No computed figures are available for this facility and medicine.'

const OUTPUT_CONTRACT = {
  summary: 'One sentence restating stock and days of cover from facts.',
  whyShortage: 'Why a shortage may occur: cite consumption trend and supplier lead time.',
  affectedFacilities: 'Which facilities are affected, by name, with their role.',
  recommendedActions: 'Which action reduces the risk: a transfer and/or a procurement order.',
  expectedEffect: 'The expected effect of the action, using cover and units from facts.',
} as const

function describeCover(facts: ExplanationFacts): string {
  return facts.daysOfCover === null
    ? 'no recorded consumption'
    : `${facts.daysOfCover} days of cover`
}

function describeWhy(facts: ExplanationFacts): string {
  const trend = `Consumption is ${facts.dailyDemand} units/day and ${facts.demandTrend.toLowerCase()}.`
  if (facts.daysOfCover === null || facts.stockoutDate === null) {
    return `${trend} No stockout is forecast.`
  }
  const lead = facts.supplierLeadTimeDays
  const timing =
    facts.daysOfCover < lead
      ? `stock runs out on ${facts.stockoutDate}, before a supplier order (${lead}-day lead time) could arrive`
      : `stock runs out on ${facts.stockoutDate}; a supplier order takes ${lead} days`
  return `${trend} At that rate ${timing}.`
}

function describeActions(facts: ExplanationFacts): string[] {
  const actions: string[] = []
  const { transfer, procurement } = facts
  if (transfer) {
    actions.push(
      `Request transfer ${transfer.id}: ${transfer.quantity} units from ${transfer.donor}, ${transfer.distanceKm} km and ${transfer.transitHours} h away.`
    )
  }
  if (procurement) {
    const prefix = transfer ? 'If the transfer is declined, order' : 'Order'
    actions.push(`${prefix} ${procurement.orderQuantity} units by ${procurement.orderDate}.`)
  }
  actions.push('An Authorised Approver must sign off before any stock moves.')
  return actions
}

function describeEffect(facts: ExplanationFacts): string {
  const { transfer, procurement } = facts
  if (transfer) {
    return `Cover rises to ${transfer.recipientCoverAfterDays} days, ${transfer.donor} keeps ${transfer.donorCoverAfterDays} days, and ${transfer.rescuedAtRiskUnits} near-expiry units are used.`
  }
  if (procurement) {
    return `A supplier order of ${procurement.orderQuantity} units restores stock above the ${procurement.reorderPointUnits}-unit reorder point.`
  }
  return 'No action is needed now; keep monitoring consumption and expiry.'
}

function describeAffected(facts: ExplanationFacts): string[] {
  const recipient = `${facts.facility} (short, ${facts.riskLevel})`
  return facts.transfer ? [recipient, `${facts.transfer.donor} (donor)`] : [recipient]
}

/** Honest deterministic explanation used whenever Gemini is unavailable; labelled `rule-based`, never cached. */
export function buildRuleBasedFallback(
  snapshot: DashboardSnapshot,
  input: AiExplainRequest
): AiExplanationResult {
  const facts = buildExplanationFacts(snapshot, input)
  return {
    source: 'rule-based',
    model: 'deterministic-fallback',
    cached: false,
    summary: facts
      ? `${facts.facility} holds ${facts.stock} units of ${facts.medicine}: ${describeCover(facts)} (${facts.riskLevel} risk).`
      : NO_FACTS_MESSAGE,
    whyShortage: facts ? describeWhy(facts) : NO_FACTS_MESSAGE,
    affectedFacilities: facts ? describeAffected(facts) : [input.recipientFacilityId],
    recommendedActions: facts ? describeActions(facts) : [NO_FACTS_MESSAGE],
    expectedEffect: facts ? describeEffect(facts) : NO_FACTS_MESSAGE,
    generatedAt: new Date().toISOString(),
  }
}

/** Prompt carries only engine facts plus the sanitised question; Gemini explains, never calculates. */
export function buildGeminiPrompt(facts: ExplanationFacts, question: string): string {
  return JSON.stringify({
    instruction:
      'Answer the three questions in outputContract in plain sentences for a hospital pharmacist, using only numbers that appear in facts. Never invent stock numbers and never repeat field names such as recipientCoverAfterDays.',
    facts,
    outputContract: OUTPUT_CONTRACT,
    ask: question || DEFAULT_QUESTION,
  })
}
