// Pharmacist and manager form for requesting a constraint-checked transfer with live route hints.
'use client'

import { useState } from 'react'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type { ActorRole, BlockedTransfer, Facility, Medicine, TransferProposal } from '@/lib/types'
import { countLabel } from './copy'
import { LabeledSelect, type SelectOption } from './FormFields'

interface TransferRequestFormProps {
  facilities: Facility[]
  medicines: Medicine[]
  proposals?: TransferProposal[]
  blocked?: BlockedTransfer[]
  actorRole?: ActorRole
  actorFacilityId?: string | null
  isMutating: boolean
  isSubmitting?: boolean
  onCreate: (input: ProposalCreateRequest) => void
}

interface RequestFormState {
  donor: string
  recipient: string
  medicine: string
  setDonor: (value: string) => void
  setRecipient: (value: string) => void
  setMedicine: (value: string) => void
  submit: (event: React.FormEvent) => void
}

const REQUEST_SELECT_CLASS =
  'mt-1 min-h-[44px] rounded-full bg-white px-3 text-xs font-bold text-gray-950'

function useRequestForm(onCreate: TransferRequestFormProps['onCreate']): RequestFormState {
  const [donor, setDonor] = useState('FAC-B')
  const [recipient, setRecipient] = useState('FAC-A')
  const [medicine, setMedicine] = useState('MED-X')
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (donor === recipient) return
    onCreate({ donorFacilityId: donor, recipientFacilityId: recipient, medicineId: medicine })
  }
  return { donor, recipient, medicine, setDonor, setRecipient, setMedicine, submit }
}

function buildRequestFields(form: RequestFormState, facilities: Facility[], medicines: Medicine[]) {
  const facilityOptions = facilities.map((f) => ({ value: f.id, label: f.name }))
  const medicineOptions = medicines.map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` }))
  const field = (id: string, label: string, value: string, options: SelectOption[]) => ({
    id,
    label,
    value,
    options,
  })
  return [
    { ...field('req-donor', 'Donor', form.donor, facilityOptions), onChange: form.setDonor },
    {
      ...field('req-recipient', 'Recipient', form.recipient, facilityOptions),
      onChange: form.setRecipient,
    },
    { ...field('req-med', 'Medicine', form.medicine, medicineOptions), onChange: form.setMedicine },
  ]
}

interface RouteRef {
  donorFacilityId: string
  recipientFacilityId: string
  medicineId: string
}

function sameRoute(item: RouteRef, form: RequestFormState): boolean {
  return (
    item.donorFacilityId === form.donor &&
    item.recipientFacilityId === form.recipient &&
    item.medicineId === form.medicine
  )
}

function scopeHintFor(params: TransferRequestFormProps, form: RequestFormState): string | null {
  if (form.donor === form.recipient) return 'Choose two different facilities.'
  const own = params.actorFacilityId
  const external =
    params.actorRole === 'PHARMACIST' && own && form.donor !== own && form.recipient !== own
  return external ? `Hospital Pharmacist requests must involve ${own}.` : null
}

function pairHintFor(params: TransferRequestFormProps, form: RequestFormState): string | null {
  const scopeHint = scopeHintFor(params, form)
  if (scopeHint) return scopeHint
  const blocked = params.blocked?.find((b) => sameRoute(b, form))
  if (blocked) return `Blocked by constraint: ${blocked.blockedReason}`
  const existing = params.proposals?.find((p) => p.status === 'PROPOSED' && sameRoute(p, form))
  return existing
    ? `Active request ${existing.id} (${countLabel(existing.quantity, 'unit')}) is already PROPOSED; submitting adds another request.`
    : null
}

function SubmitButton({ disabled, isSubmitting }: { disabled: boolean; isSubmitting?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="min-h-[44px] rounded-full bg-gray-950 px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isSubmitting ? 'Submitting...' : 'Request Transfer'}
    </button>
  )
}

export function TransferRequestForm(params: TransferRequestFormProps) {
  const form = useRequestForm(params.onCreate)
  const fields = buildRequestFields(form, params.facilities, params.medicines)
  const hint = pairHintFor(params, form)
  return (
    <form
      lang="en"
      onSubmit={form.submit}
      className="mt-4 rounded-3xl bg-[#c8fa1e] p-4 text-gray-950"
    >
      <div className="flex flex-wrap items-end gap-3">
        {fields.map((field) => (
          <LabeledSelect key={field.id} {...field} className={REQUEST_SELECT_CLASS} />
        ))}
        <SubmitButton
          disabled={params.isMutating || form.donor === form.recipient}
          isSubmitting={params.isSubmitting}
        />
      </div>
      {hint ? <p className="mt-2 text-xs font-bold text-gray-900">{hint}</p> : null}
    </form>
  )
}
