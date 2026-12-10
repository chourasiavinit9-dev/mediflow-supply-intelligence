// Reusable accessible labelled select field.
'use client'

export interface SelectOption {
  value: string
  label: string
}

const DEFAULT_SELECT_CLASS =
  'mt-1 min-h-[44px] w-full rounded-2xl bg-white px-3 text-sm font-semibold text-gray-950'

function SelectOptions({ options }: { options: SelectOption[] }) {
  return options.map((option) => (
    <option key={option.value} value={option.value}>
      {option.label}
    </option>
  ))
}

export function LabeledSelect(params: {
  id: string
  label: string
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  className?: string
}) {
  return (
    <div>
      <label htmlFor={params.id} className="block text-xs font-bold">
        {params.label}
      </label>
      <select
        id={params.id}
        value={params.value}
        onChange={(event) => params.onChange(event.target.value)}
        className={params.className ?? DEFAULT_SELECT_CLASS}
      >
        <SelectOptions options={params.options} />
      </select>
    </div>
  )
}
