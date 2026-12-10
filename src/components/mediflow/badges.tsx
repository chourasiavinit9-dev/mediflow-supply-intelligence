// Accessible dual-cue status badges (icon + text) for risk, expiry, and proposal states.
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, XCircle } from 'lucide-react'
import type { ExpiryAction, ProposalStatus, RiskLevel } from '@/lib/types'

const RISK_STYLE: Record<RiskLevel, { cls: string; label: string }> = {
  CRITICAL: { cls: 'bg-rose-900 text-white', label: 'CRITICAL' },
  HIGH: { cls: 'bg-amber-900 text-white', label: 'HIGH' },
  MEDIUM: { cls: 'bg-violet-800 text-white', label: 'MEDIUM' },
  LOW: { cls: 'bg-emerald-900 text-white', label: 'LOW' },
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  const style = RISK_STYLE[level]
  const Icon = level === 'CRITICAL' ? ShieldAlert : level === 'LOW' ? CheckCircle2 : AlertTriangle
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${style.cls}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  )
}

const EXPIRY_STYLE: Record<ExpiryAction, string> = {
  EXPIRED_DISPOSE: 'bg-rose-900 text-white',
  TRANSFER_OUT: 'bg-violet-800 text-white',
  DISCOUNT_OR_RETURN: 'bg-amber-900 text-white',
  USE_FIRST: 'bg-gray-900 text-lime-300',
  MONITOR: 'bg-emerald-900 text-white',
}

export function ExpiryActionBadge({ action }: { action: ExpiryAction }) {
  const Icon = action === 'MONITOR' ? CheckCircle2 : action === 'EXPIRED_DISPOSE' ? XCircle : Clock
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${EXPIRY_STYLE[action]}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{action.replaceAll('_', ' ')}</span>
    </span>
  )
}

const PROP_STYLE: Record<ProposalStatus, string> = {
  PENDING: 'bg-amber-900 text-white',
  APPROVED: 'bg-emerald-900 text-white',
  REJECTED: 'bg-rose-900 text-white',
}

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  const Icon = status === 'APPROVED' ? CheckCircle2 : status === 'REJECTED' ? XCircle : Clock
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${PROP_STYLE[status]}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{status}</span>
    </span>
  )
}
