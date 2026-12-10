// Pure procurement planner calculating reorder quantities, dates, and transfer-first preference.
import { PROCUREMENT_CONFIG } from '../constants'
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
      p.transitHours / 24 < medicine.supplierLeadTimeDays
  )
}

function buildPlanReason(
  stock: number,
  reorderPoint: number,
  leadDays: number,
  transfer?: TransferProposal
): string {
  if (transfer)
    return `Transfer delivers in ${transfer.transitHours}h vs ${leadDays}d supplier lead time.`
  return `Stock (${stock}) below reorder point (${reorderPoint}); place supplier order.`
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

function evaluateSingleProcurement(params: {
  forecast: StockForecast
  medicine: Medicine
  proposals: TransferProposal[]
  referenceDate: string
}): ProcurementPlanItem | null {
  const { forecast: fc, medicine, proposals, referenceDate } = params
  if (fc.effectiveDailyDemand <= 0) return null
  const m = computeOrderNumbers(fc, medicine)
  if (fc.currentStock > m.reorderPointUnits) return null
  const transfer = findFasterTransfer(proposals, fc.facilityId, medicine)
  const reason = buildPlanReason(
    fc.currentStock,
    m.reorderPointUnits,
    medicine.supplierLeadTimeDays,
    transfer
  )
  return {
    facilityId: fc.facilityId,
    medicineId: medicine.id,
    currentStock: fc.currentStock,
    effectiveDailyDemand: fc.effectiveDailyDemand,
    safetyStockUnits: m.safetyStockUnits,
    supplierLeadTimeDays: medicine.supplierLeadTimeDays,
    reorderPointUnits: m.reorderPointUnits,
    recommendedOrderQty: m.recommendedOrderQty,
    recommendedOrderDate: addDaysIso(referenceDate, m.daysUntil),
    preferTransferFirst: Boolean(transfer),
    transferAlternativeId: transfer?.id ?? null,
    reason,
  }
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
