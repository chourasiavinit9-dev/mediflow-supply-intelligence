// Pharmacist form for requesting a transfer between a chosen donor, recipient and medicine.
'use client'

import { useState } from 'react'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type { Facility, Medicine } from '@/lib/types'
import { LabeledSelect, type SelectOption } from './FormFields'

interface TransferRequestFormProps {
  facilities: Facility[]
  medicines: Medicine[]
  isMutating: boolean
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
    onCreate({ donorFacilityId: donor, recipientFacilityId: recipient, medicineId: medicine })
  }
  return { donor, recipient, medicine, setDonor, setRecipient, setMedicine, submit }
}

function buildRequestFields(form: RequestFormState, facilities: Facility[], medicines: Medicine[]) {
  const facilityOptions = facilities.map((f) => ({ value: f.id, label: `${f.code} · ${f.id}` }))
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

export function TransferRequestForm(params: TransferRequestFormProps) {
  const form = useRequestForm(params.onCreate)
  const fields = buildRequestFields(form, params.facilities, params.medicines)
  return (
    <form
      lang="en"
      onSubmit={form.submit}
      className="mt-4 flex flex-wrap items-end gap-3 rounded-3xl bg-[#c8fa1e] p-4 text-gray-950"
    >
      {fields.map((field) => (
        <LabeledSelect key={field.id} {...field} className={REQUEST_SELECT_CLASS} />
      ))}
      <button
        type="submit"
        disabled={params.isMutating}
        className="min-h-[44px] rounded-full bg-gray-950 px-5 py-2 text-xs font-bold text-white"
      >
        Request Transfer
      </button>
    </form>
  )
}
