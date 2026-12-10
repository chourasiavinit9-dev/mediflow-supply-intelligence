// Interactive Gemini Why-panel, one-click scenario presets, and live ARIA explanation output.
'use client'

import { CheckCircle2, Sparkles } from 'lucide-react'
import type { AiExplanationResult, Facility, Medicine } from '@/lib/types'
import { SCENARIO_PRESETS, type UiCopy } from './copy'
import { LabeledSelect } from './FormFields'

interface ExplainConsoleProps {
  copy: UiCopy
  facilities: Facility[]
  medicines: Medicine[]
  selectedFacility: string
  selectedMedicine: string
  focusQuestion: string
  isLoadingAi: boolean
  explanation: AiExplanationResult | null
  onSelectFacility: (id: string) => void
  onSelectMedicine: (id: string) => void
  onChangeQuestion: (value: string) => void
  onExplain: (medicineId: string, facilityId: string, question?: string) => void
}

function ExplanationBody({ explanation }: { explanation: AiExplanationResult }) {
  const label =
    explanation.source === 'gemini' ? `Gemini (${explanation.model})` : 'Rule-based fallback'
  return (
    <div className="space-y-2">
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
      <p className="text-sm font-bold text-gray-950">{explanation.summary}</p>
      <p className="text-sm text-gray-800">{explanation.whyShortage}</p>
      <ul className="space-y-1 text-xs font-semibold text-gray-900">
        {explanation.recommendedActions.map((act) => (
          <li key={act} className="flex items-start gap-1.5">
            <CheckCircle2
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-800"
              aria-hidden="true"
            />
            <span>{act}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ExplanationOutput({
  explanation,
  isLoading,
  loadingText,
}: {
  explanation: AiExplanationResult | null
  isLoading: boolean
  loadingText: string
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="mt-4 rounded-2xl bg-white p-4 text-gray-950"
    >
      {isLoading ? <p className="text-sm font-bold text-violet-900">{loadingText}</p> : null}
      {!isLoading && !explanation ? (
        <p className="text-sm text-gray-700">
          Run an explanation or pick a scenario preset to inspect why a shortage occurred.
        </p>
      ) : null}
      {!isLoading && explanation ? <ExplanationBody explanation={explanation} /> : null}
    </div>
  )
}

function QuestionInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="focus-question" className="block text-xs font-bold text-violet-100">
        Optional question (sanitized, max 400 chars)
      </label>
      <input
        id="focus-question"
        type="text"
        maxLength={400}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Why is this facility at shortage risk?"
        className="mt-1 min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-sm text-gray-950 placeholder:text-gray-500"
      />
    </div>
  )
}

function ExplainFormFields(
  props: Pick<
    ExplainConsoleProps,
    | 'facilities'
    | 'medicines'
    | 'selectedFacility'
    | 'selectedMedicine'
    | 'focusQuestion'
    | 'onSelectFacility'
    | 'onSelectMedicine'
    | 'onChangeQuestion'
  >
) {
  const facOptions = props.facilities.map((f) => ({ value: f.id, label: f.name }))
  const medOptions = props.medicines.map((m) => ({ value: m.id, label: m.name }))
  return (
    <div className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSelect
          id="explain-facility"
          label="Target Facility"
          value={props.selectedFacility}
          options={facOptions}
          onChange={props.onSelectFacility}
        />
        <LabeledSelect
          id="explain-medicine"
          label="Medicine"
          value={props.selectedMedicine}
          options={medOptions}
          onChange={props.onSelectMedicine}
        />
      </div>
      <QuestionInput value={props.focusQuestion} onChange={props.onChangeQuestion} />
    </div>
  )
}

function ScenarioPresetsCard({
  copy,
  onPick,
}: {
  copy: UiCopy
  onPick: (m: string, f: string, q: string) => void
}) {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
      <h2 className="text-xl font-extrabold text-gray-950">{copy.scenariosTitle}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {SCENARIO_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => onPick(preset.medicineId, preset.facilityId, preset.question)}
            className="min-h-[44px] rounded-full bg-[#c8fa1e] px-4 py-2 text-xs font-bold text-gray-950 hover:bg-lime-400"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function HowItWorksCard({ copy }: { copy: UiCopy }) {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5">
      <h2 className="text-xl font-extrabold text-gray-950">{copy.howItWorksTitle}</h2>
      <ol className="mt-3 space-y-2.5">
        {copy.howSteps.map((step, index) => (
          <li key={step} className="flex items-start gap-3 text-sm text-gray-800">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#6d28d9] text-xs font-bold text-white">
              {index + 1}
            </span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function ExplainConsole(props: ExplainConsoleProps) {
  const triggerExplain = () =>
    props.onExplain(props.selectedMedicine, props.selectedFacility, props.focusQuestion)
  const pickPreset = (m: string, f: string, q: string) => {
    props.onSelectMedicine(m)
    props.onSelectFacility(f)
    props.onChangeQuestion(q)
    props.onExplain(m, f, q)
  }
  return (
    <section aria-label="AI Decision Intelligence" className="mb-6 grid gap-5 lg:grid-cols-12">
      <div className="rounded-3xl bg-[#6d28d9] p-6 text-white shadow-sm lg:col-span-7">
        <h2 className="text-2xl font-extrabold">{props.copy.explainTitle}</h2>
        <p className="mt-1 text-sm text-violet-100">{props.copy.explainSubtitle}</p>
        <ExplainFormFields {...props} />
        <button
          type="button"
          disabled={props.isLoadingAi}
          onClick={triggerExplain}
          className="mt-4 min-h-[44px] rounded-full bg-[#c8fa1e] px-6 py-2.5 text-sm font-extrabold text-gray-950 hover:bg-lime-300"
        >
          {props.isLoadingAi ? props.copy.explaining : props.copy.explainButton}
        </button>
        <ExplanationOutput
          explanation={props.explanation}
          isLoading={props.isLoadingAi}
          loadingText={props.copy.explaining}
        />
      </div>
      <div className="flex flex-col gap-5 lg:col-span-5">
        <ScenarioPresetsCard copy={props.copy} onPick={pickPreset} />
        <HowItWorksCard copy={props.copy} />
      </div>
    </section>
  )
}
