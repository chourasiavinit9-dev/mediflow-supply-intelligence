// Pure transfer constraint checks: stock, expiry after arrival, donor safety cover, and transport.
import { EXPIRY_THRESHOLDS, PROPOSAL_SCORING, TRANSPORT_LIMITS } from '../constants'
import type { ConstraintCheck, TransportRoute } from '../types'

export interface TransferCheckInput {
  quantity: number
  batchQuantity: number
  shelfDaysAfterArrival: number
  donorCoverAfterDays: number
  safetyDays: number
  requiresColdChain: boolean
  route: TransportRoute | undefined
}

const NO_ROUTE_DETAIL = 'No transport route between these facilities'

function checkStock(input: TransferCheckInput): ConstraintCheck {
  return {
    code: 'STOCK_AVAILABLE',
    label: 'Donor batch stock',
    passed: input.quantity > 0 && input.batchQuantity >= input.quantity,
    detail: `${input.quantity} of ${input.batchQuantity} batch units requested`,
  }
}

function checkExpiry(input: TransferCheckInput): ConstraintCheck {
  const minimum = EXPIRY_THRESHOLDS.MIN_POST_ARRIVAL_SHELF_LIFE_DAYS
  return {
    code: 'EXPIRY_AFTER_ARRIVAL',
    label: 'Shelf life after arrival',
    passed: input.shelfDaysAfterArrival >= minimum,
    detail: `${input.shelfDaysAfterArrival.toFixed(1)}d left on arrival (min ${minimum}d)`,
  }
}

function checkDonorCover(input: TransferCheckInput): ConstraintCheck {
  return {
    code: 'DONOR_SAFETY_COVER',
    label: 'Donor keeps safety stock',
    passed: input.donorCoverAfterDays >= input.safetyDays,
    detail: `${input.donorCoverAfterDays.toFixed(1)}d cover after transfer (min ${input.safetyDays}d)`,
  }
}

function checkRoute(input: TransferCheckInput): ConstraintCheck {
  const { route, requiresColdChain } = input
  const coldChainOk = !requiresColdChain || route?.supportsColdChain === true
  const detail = route
    ? `${route.isAvailable ? 'Route open' : 'Route closed'}${requiresColdChain ? `, cold chain ${coldChainOk ? 'supported' : 'missing'}` : ''}`
    : NO_ROUTE_DETAIL
  return {
    code: 'ROUTE_AVAILABLE',
    label: 'Route and cold chain',
    passed: Boolean(route?.isAvailable) && coldChainOk,
    detail,
  }
}

function checkTransitWindow(input: TransferCheckInput): ConstraintCheck {
  const { route } = input
  const withinLimits =
    route !== undefined &&
    route.distanceKm <= PROPOSAL_SCORING.MAX_DISTANCE_KM &&
    route.transitHours <= TRANSPORT_LIMITS.MAX_TRANSIT_HOURS
  return {
    code: 'TRANSIT_WINDOW',
    label: 'Distance and transit time',
    passed: withinLimits,
    detail: route
      ? `${route.distanceKm} km (max ${PROPOSAL_SCORING.MAX_DISTANCE_KM}), ${route.transitHours} h (max ${TRANSPORT_LIMITS.MAX_TRANSIT_HOURS})`
      : NO_ROUTE_DETAIL,
  }
}

function checkCapacity(input: TransferCheckInput): ConstraintCheck {
  const { route, quantity } = input
  return {
    code: 'TRANSPORT_CAPACITY',
    label: 'Shipment capacity',
    passed: route !== undefined && quantity <= route.maxBatchUnits,
    detail: route ? `${quantity} units vs ${route.maxBatchUnits} unit capacity` : NO_ROUTE_DETAIL,
  }
}

/** Every constraint the problem statement names, always evaluated so failures stay visible. */
export function buildTransferChecks(input: TransferCheckInput): ConstraintCheck[] {
  return [
    checkStock(input),
    checkExpiry(input),
    checkDonorCover(input),
    checkRoute(input),
    checkTransitWindow(input),
    checkCapacity(input),
  ]
}

export function describeFirstFailure(checks: ConstraintCheck[]): string {
  const failed = checks.find((check) => !check.passed)
  return failed ? `${failed.label}: ${failed.detail}` : 'All checks passed'
}
