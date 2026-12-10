// Live ARIA explanation output: source badge plus the three labelled answers and the expected effect.
import { CheckCircle2, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AiExplanationResult } from '@/lib/types'

function ExplanationBadges({ explanation }: { explanation: AiExplanationResult }) {
  const label =
    explanation.source === 'gemini' ? `AI · Gemini (${explanation.model})` : 'Rule-based fallback'
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1 rounded-full bg-gray-950 px-3 py-1 text-xs font-bold text-lime-300">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </span>
      {explanation.cached ? (
        <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-bold text-violet-900">
          Cache hit
        </span>
      ) : null}
    </div>
  )
}

function ActionList({ actions }: { actions: string[] }) {
  return (
    <ul className="space-y-1 text-xs font-semibold text-gray-900">
      {actions.map((action) => (
        <li key={action} className="flex items-start gap-1.5">
          <CheckCircle2
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-800"
            aria-hidden="true"
          />
          <span>{action}</span>
        </li>
      ))}
    </ul>
  )
}

function LabeledAnswer({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="rounded-2xl bg-gray-50 p-3">
      <h3 className="text-xs font-extrabold uppercase text-violet-900">{label}</h3>
      <div className="mt-1 text-sm text-gray-900">{children}</div>
    </section>
  )
}

function ExplanationBody({ explanation }: { explanation: AiExplanationResult }) {
  return (
    <div className="space-y-2">
      <ExplanationBadges explanation={explanation} />
      <p className="text-sm font-bold text-gray-950">{explanation.summary}</p>
      <LabeledAnswer label="Why a shortage may occur">{explanation.whyShortage}</LabeledAnswer>
      <LabeledAnswer label="Which facilities are affected">
        {explanation.affectedFacilities.join('; ')}
      </LabeledAnswer>
      <LabeledAnswer label="Which action reduces the risk">
        <ActionList actions={explanation.recommendedActions} />
        <p className="mt-2 font-semibold">Expected effect: {explanation.expectedEffect}</p>
      </LabeledAnswer>
    </div>
  )
}

function ExplanationContent(params: {
  explanation: AiExplanationResult | null
  isLoading: boolean
  loadingText: string
}) {
  if (params.isLoading) {
    return <p className="text-sm font-bold text-violet-900">{params.loadingText}</p>
  }
  if (!params.explanation) {
    return (
      <p className="text-sm text-gray-700">
        Run an explanation or pick a scenario preset to inspect why a shortage occurred.
      </p>
    )
  }
  return <ExplanationBody explanation={params.explanation} />
}

export function ExplanationOutput(params: {
  explanation: AiExplanationResult | null
  isLoading: boolean
  loadingText: string
}) {
  return (
    <div
      lang="en"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="mt-4 rounded-2xl bg-white p-4 text-gray-950"
    >
      <ExplanationContent {...params} />
    </div>
  )
}
