// Pure procurement planner calculating reorder quantities, dates, and transfer-first preference.
import { HOURS_PER_DAY, PROCUREMENT_CONFIG } from '../constants'
import type { Medicine, ProcurementPlanItem, StockForecast, TransferProposal } from '../types'
import { addDaysIso } from './dateUtils'
import { getSafetyThresholdDays } from './surplus'

function findFasterTransfer(
  proposals: TransferProposal[],
  facilityId: string,
  medicine: Medicine
): TransferProposal | undefined {
  return proposals.find(
    (p) =>
      p.recipientFacilityId === facilityId &&
      p.medicineId === medicine.id &&
      p.status !== 'REJECTED' &&
      p.transitHours / HOURS_PER_DAY < medicine.supplierLeadTimeDays
  )
}

function buildPlanReason(
  forecast: StockForecast,
  numbers: { reorderPointUnits: number },
  medicine: Medicine,
  transfer?: TransferProposal
): string {
  if (transfer) {
    return `Transfer delivers in ${transfer.transitHours}h vs ${medicine.supplierLeadTimeDays}d supplier lead time.`
  }
  return `Stock (${forecast.currentStock}) below reorder point (${numbers.reorderPointUnits}); place supplier order.`
}

function computeOrderNumbers(fc: StockForecast, medicine: Medicine) {
  const safetyDays = getSafetyThresholdDays(medicine.isEssential)
  const safetyStockUnits = Math.ceil(safetyDays * fc.effectiveDailyDemand)
  const reorderPointUnits = Math.ceil(
    fc.effectiveDailyDemand * (medicine.supplierLeadTimeDays + safetyDays)
  )
  const target =
    Math.ceil(fc.effectiveDailyDemand * PROCUREMENT_CONFIG.ORDER_CYCLE_DAYS) + safetyStockUnits
  const daysUntil = Math.max(
    0,
    Math.floor((fc.currentStock - reorderPointUnits) / fc.effectiveDailyDemand)
  )
  return {
    safetyStockUnits,
    reorderPointUnits,
    recommendedOrderQty: Math.max(1, target - fc.currentStock),
    daysUntil,
  }
}

function toPlanItem(params: {
  forecast: StockForecast
  medicine: Medicine
  numbers: ReturnType<typeof computeOrderNumbers>
  transfer: TransferProposal | undefined
  referenceDate: string
}): ProcurementPlanItem {
  const { forecast, medicine, numbers, transfer } = params
  return {
    facilityId: forecast.facilityId,
    medicineId: medicine.id,
    currentStock: forecast.currentStock,
    effectiveDailyDemand: forecast.effectiveDailyDemand,
    safetyStockUnits: numbers.safetyStockUnits,
    supplierLeadTimeDays: medicine.supplierLeadTimeDays,
    reorderPointUnits: numbers.reorderPointUnits,
    recommendedOrderQty: numbers.recommendedOrderQty,
    recommendedOrderDate: addDaysIso(params.referenceDate, numbers.daysUntil),
    preferTransferFirst: Boolean(transfer),
    transferAlternativeId: transfer?.id ?? null,
    reason: buildPlanReason(forecast, numbers, medicine, transfer),
  }
}

function evaluateSingleProcurement(params: {
  forecast: StockForecast
  medicine: Medicine
  proposals: TransferProposal[]
  referenceDate: string
}): ProcurementPlanItem | null {
  const { forecast, medicine, proposals, referenceDate } = params
  if (forecast.effectiveDailyDemand <= 0) return null
  const numbers = computeOrderNumbers(forecast, medicine)
  if (forecast.currentStock > numbers.reorderPointUnits) return null
  const transfer = findFasterTransfer(proposals, forecast.facilityId, medicine)
  return toPlanItem({ forecast, medicine, numbers, transfer, referenceDate })
}

export function buildProcurementPlan(params: {
  forecasts: StockForecast[]
  medicines: Medicine[]
  proposals: TransferProposal[]
  referenceDate: string
}): ProcurementPlanItem[] {
  const medMap = new Map(params.medicines.map((m) => [m.id, m]))
  const items = params.forecasts.flatMap((forecast) => {
    const medicine = medMap.get(forecast.medicineId)
    if (!medicine) return []
    const item = evaluateSingleProcurement({
      forecast,
      medicine,
      proposals: params.proposals,
      referenceDate: params.referenceDate,
    })
    return item ? [item] : []
  })
  return items.sort((a, b) => Number(b.preferTransferFirst) - Number(a.preferTransferFirst))
}
