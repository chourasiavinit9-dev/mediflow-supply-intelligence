// Pass/fail checklist of the six transfer constraints (stock, expiry, donor cover, route, transit, capacity).
import { CheckCircle2, XCircle } from 'lucide-react'
import type { ConstraintCheck } from '@/lib/types'

function CheckIcon({ passed }: { passed: boolean }) {
  const Icon = passed ? CheckCircle2 : XCircle
  const tone = passed ? 'text-emerald-800' : 'text-rose-800'
  return <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />
}

function ConstraintItem({ check }: { check: ConstraintCheck }) {
  return (
    <li className="flex items-start gap-2 rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-900">
      <CheckIcon passed={check.passed} />
      <span>
        <strong>
          {check.passed ? 'PASS' : 'FAIL'} · {check.label}:
        </strong>{' '}
        {check.detail}
      </span>
    </li>
  )
}

export function ConstraintChecklist(params: { checks: ConstraintCheck[]; label: string }) {
  return (
    <ul lang="en" aria-label={params.label} className="mt-3 grid gap-2 sm:grid-cols-2">
      {params.checks.map((check) => (
        <ConstraintItem key={check.code} check={check} />
      ))}
    </ul>
  )
}
