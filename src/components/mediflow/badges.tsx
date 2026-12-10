// Accessible dual-cue status badges (icon + text) for risk, expiry, and proposal states.
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import type { ExpiryAction, ProposalStatus, RiskLevel } from '@/lib/types'

const BADGE_BASE = 'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold'

const RISK_STYLE: Record<RiskLevel, { cls: string; Icon: LucideIcon }> = {
  CRITICAL: { cls: 'bg-rose-900 text-white', Icon: ShieldAlert },
  HIGH: { cls: 'bg-amber-900 text-white', Icon: AlertTriangle },
  MEDIUM: { cls: 'bg-violet-800 text-white', Icon: AlertTriangle },
  LOW: { cls: 'bg-emerald-900 text-white', Icon: CheckCircle2 },
}

const EXPIRY_STYLE: Record<ExpiryAction, { cls: string; Icon: LucideIcon }> = {
  EXPIRED_DISPOSE: { cls: 'bg-rose-900 text-white', Icon: XCircle },
  TRANSFER_OUT: { cls: 'bg-violet-800 text-white', Icon: Clock },
  DISCOUNT_OR_RETURN: { cls: 'bg-amber-900 text-white', Icon: Clock },
  USE_FIRST: { cls: 'bg-gray-900 text-lime-300', Icon: Clock },
  MONITOR: { cls: 'bg-emerald-900 text-white', Icon: CheckCircle2 },
}

const PROPOSAL_STYLE: Record<ProposalStatus, { cls: string; Icon: LucideIcon }> = {
  PROPOSED: { cls: 'bg-amber-900 text-white', Icon: Clock },
  APPROVED: { cls: 'bg-emerald-900 text-white', Icon: CheckCircle2 },
  REJECTED: { cls: 'bg-rose-900 text-white', Icon: XCircle },
}

function StatusBadge(params: { cls: string; Icon: LucideIcon; text: string }) {
  return (
    <span lang="en" className={`${BADGE_BASE} ${params.cls}`}>
      <params.Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{params.text}</span>
    </span>
  )
}

export function RiskBadge({ level }: { level: RiskLevel }) {
  return <StatusBadge {...RISK_STYLE[level]} text={level} />
}

const EXPIRY_LABEL: Record<ExpiryAction, string> = {
  EXPIRED_DISPOSE: 'Expired: dispose',
  TRANSFER_OUT: 'Transfer out',
  DISCOUNT_OR_RETURN: 'Return or discount',
  USE_FIRST: 'Use first (FEFO)',
  MONITOR: 'Monitor',
}

export function ExpiryActionBadge({ action }: { action: ExpiryAction }) {
  return <StatusBadge {...EXPIRY_STYLE[action]} text={EXPIRY_LABEL[action]} />
}

export function ProposalStatusBadge({ status }: { status: ProposalStatus }) {
  return <StatusBadge {...PROPOSAL_STYLE[status]} text={status} />
}
