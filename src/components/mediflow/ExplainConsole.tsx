// Interactive Gemini Why-panel, one-click scenario presets, and live ARIA explanation output.
'use client'

import type { ReactNode } from 'react'
import type { AiExplanationResult, Facility, Medicine } from '@/lib/types'
import { SCENARIO_PRESETS, type UiCopy } from './copy'
import { ExplanationOutput } from './ExplanationOutput'
import { LabeledSelect } from './FormFields'

interface ExplainConsoleProps {
  copy: UiCopy
  intro?: ReactNode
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

type ExplainFieldProps = Pick<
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

const MAX_QUESTION_CHARS = 400
const CARD_CLASS = 'rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5'

function QuestionInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor="focus-question" className="block text-xs font-bold text-violet-100">
        Optional question (sanitized, max {MAX_QUESTION_CHARS} chars)
      </label>
      <input
        id="focus-question"
        type="text"
        maxLength={MAX_QUESTION_CHARS}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Why is this facility at shortage risk?"
        className="mt-1 min-h-[44px] w-full rounded-2xl bg-white px-3.5 text-sm text-gray-950 placeholder:text-gray-500"
      />
    </div>
  )
}

function ExplainFormFields(props: ExplainFieldProps) {
  const facilityOptions = props.facilities.map((f) => ({ value: f.id, label: f.name }))
  const medicineOptions = props.medicines.map((m) => ({ value: m.id, label: m.name }))
  return (
    <div className="mt-4 space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSelect
          id="explain-facility"
          label="Target Facility"
          value={props.selectedFacility}
          options={facilityOptions}
          onChange={props.onSelectFacility}
        />
        <LabeledSelect
          id="explain-medicine"
          label="Medicine"
          value={props.selectedMedicine}
          options={medicineOptions}
          onChange={props.onSelectMedicine}
        />
      </div>
      <QuestionInput value={props.focusQuestion} onChange={props.onChangeQuestion} />
    </div>
  )
}

function ScenarioPresetsCard(params: {
  copy: UiCopy
  onPick: (medicineId: string, facilityId: string, question: string) => void
}) {
  return (
    <div className={CARD_CLASS}>
      <h2 className="text-xl font-extrabold text-gray-950">{params.copy.scenariosTitle}</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {SCENARIO_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => params.onPick(preset.medicineId, preset.facilityId, preset.question)}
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
    <div className={CARD_CLASS}>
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

function ExplainActionCard(props: ExplainConsoleProps) {
  const explain = () =>
    props.onExplain(props.selectedMedicine, props.selectedFacility, props.focusQuestion)
  return (
    <div className="rounded-3xl bg-[#6d28d9] p-6 text-white shadow-sm lg:col-span-7">
      <h2 className="text-2xl font-extrabold">{props.copy.explainTitle}</h2>
      <div className="mt-3 rounded-2xl bg-white p-4 text-gray-950">{props.intro}</div>
      <p className="mt-1 text-sm text-violet-100">{props.copy.explainSubtitle}</p>
      <ExplainFormFields {...props} />
      <button
        type="button"
        disabled={props.isLoadingAi}
        onClick={explain}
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
  )
}

export function ExplainConsole(props: ExplainConsoleProps) {
  const pickPreset = (medicineId: string, facilityId: string, question: string) => {
    props.onSelectMedicine(medicineId)
    props.onSelectFacility(facilityId)
    props.onChangeQuestion(question)
    props.onExplain(medicineId, facilityId, question)
  }
  return (
    <section
      id="ai"
      aria-label="AI Decision Intelligence"
      className="mb-6 grid gap-5 lg:grid-cols-12"
    >
      <ExplainActionCard {...props} />
      <div className="flex flex-col gap-5 lg:col-span-5">
        <ScenarioPresetsCard copy={props.copy} onPick={pickPreset} />
        <HowItWorksCard copy={props.copy} />
      </div>
    </section>
  )
}
