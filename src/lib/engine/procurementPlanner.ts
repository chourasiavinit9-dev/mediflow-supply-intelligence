// Pure procurement planner: reorder quantity and date, trend, cost, and transfer-first preference.
import { HOURS_PER_DAY, PROCUREMENT_CONFIG } from '../constants'
import type { Medicine, ProcurementPlanItem, StockForecast, TransferProposal } from '../types'
import { addDaysIso } from './dateUtils'
import { classifyDemandTrend } from './demandTrend'
import { computeReorderNumbers, type ReorderNumbers } from './reorderPoint'
import { roundToHundredth } from './rounding'

interface PlanInput {
  forecast: StockForecast
  medicine: Medicine
  proposals: TransferProposal[]
  referenceDate: string
}

function findFasterTransfer(input: PlanInput): TransferProposal | undefined {
  const { forecast, medicine, proposals } = input
  return proposals.find(
    (p) =>
      p.recipientFacilityId === forecast.facilityId &&
      p.medicineId === medicine.id &&
      p.status !== 'REJECTED' &&
      p.transitHours / HOURS_PER_DAY < medicine.supplierLeadTimeDays
  )
}

function estimateTransferCostUsd(transfer: TransferProposal | undefined): number | null {
  if (!transfer) return null
  const travel = transfer.distanceKm * PROCUREMENT_CONFIG.TRANSFER_COST_PER_KM_USD
  return roundToHundredth(PROCUREMENT_CONFIG.TRANSFER_FIXED_COST_USD + travel)
}

function estimatePurchaseCostUsd(medicine: Medicine, orderQty: number): number {
  return roundToHundredth(
    PROCUREMENT_CONFIG.PURCHASE_ORDER_FEE_USD + orderQty * medicine.unitCostUsd
  )
}

function buildPlanReason(input: PlanInput, numbers: ReorderNumbers, transfer?: TransferProposal) {
  const { forecast, medicine } = input
  if (transfer) {
    return `Transfer ${transfer.id} arrives in ${transfer.transitHours}h versus a ${medicine.supplierLeadTimeDays}d supplier lead time, so request it first.`
  }
  return `Stock (${forecast.currentStock}) is below the reorder point (${numbers.reorderPointUnits}); place a supplier order.`
}

function daysUntilReorder(forecast: StockForecast, numbers: ReorderNumbers): number {
  const spare = forecast.currentStock - numbers.reorderPointUnits
  return Math.max(0, Math.floor(spare / forecast.effectiveDailyDemand))
}

function toPlanItem(input: PlanInput, numbers: ReorderNumbers): ProcurementPlanItem {
  const { forecast, medicine } = input
  const transfer = findFasterTransfer(input)
  const orderQty = Math.max(1, numbers.targetStockUnits - forecast.currentStock)
  return {
    facilityId: forecast.facilityId,
    medicineId: medicine.id,
    currentStock: forecast.currentStock,
    effectiveDailyDemand: forecast.effectiveDailyDemand,
    demandTrend: classifyDemandTrend(forecast),
    safetyStockUnits: numbers.safetyStockUnits,
    supplierLeadTimeDays: medicine.supplierLeadTimeDays,
    expectedDemandDuringLeadUnits: numbers.expectedDemandDuringLeadUnits,
    reorderPointUnits: numbers.reorderPointUnits,
    purchaseCostUsd: estimatePurchaseCostUsd(medicine, orderQty),
    transferCostUsd: estimateTransferCostUsd(transfer),
    transferTransitHours: transfer?.transitHours ?? null,
    recommendedOrderQty: orderQty,
    recommendedOrderDate: addDaysIso(input.referenceDate, daysUntilReorder(forecast, numbers)),
    preferTransferFirst: Boolean(transfer),
    transferAlternativeId: transfer?.id ?? null,
    reason: buildPlanReason(input, numbers, transfer),
  }
}

function planForecast(input: PlanInput): ProcurementPlanItem[] {
  if (input.forecast.effectiveDailyDemand <= 0) return []
  const numbers = computeReorderNumbers(input.forecast, input.medicine)
  if (input.forecast.currentStock > numbers.reorderPointUnits) return []
  return [toPlanItem(input, numbers)]
}

export function buildProcurementPlan(params: {
  forecasts: StockForecast[]
  medicines: Medicine[]
  proposals: TransferProposal[]
  referenceDate: string
}): ProcurementPlanItem[] {
  const medicineById = new Map(params.medicines.map((medicine) => [medicine.id, medicine]))
  const items = params.forecasts.flatMap((forecast) => {
    const medicine = medicineById.get(forecast.medicineId)
    if (!medicine) return []
    return planForecast({
      forecast,
      medicine,
      proposals: params.proposals,
      referenceDate: params.referenceDate,
    })
  })
  return items.sort((a, b) => Number(b.preferTransferFirst) - Number(a.preferTransferFirst))
}
