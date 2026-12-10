// Lazy-loaded smart redistribution proposals list with constraint checks and approval actions.
'use client'

import { CheckCircle2, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type { ActorRole, Facility, Medicine, TransferProposal } from '@/lib/types'
import { ProposalStatusBadge } from './badges'
import { LabeledSelect, type SelectOption } from './FormFields'

type DecideHandler = (id: string, decision: 'APPROVED' | 'REJECTED', note: string) => void

interface ProposalsPanelProps {
  title: string
  actorRole: ActorRole
  facilities: Facility[]
  medicines: Medicine[]
  proposals: TransferProposal[]
  isMutating: boolean
  onDecide: DecideHandler
  onCreate: (input: ProposalCreateRequest) => void
}

const DEFAULT_APPROVAL_NOTE = 'Verified safety cover and FEFO shelf life'
const REQUEST_SELECT_CLASS =
  'mt-1 min-h-[44px] rounded-full bg-white px-3 text-xs font-bold text-gray-950'
const DECISION_BUTTON_CLASS = 'min-h-[44px] rounded-full px-5 py-2 text-xs font-bold text-white'

function ConstraintList({ proposal }: { proposal: TransferProposal }) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {proposal.constraints.map((check) => (
        <li
          key={check.code}
          className="flex items-start gap-2 rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-900"
        >
          {check.passed ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" aria-hidden="true" />
          )}
          <span>
            <strong>{check.label}:</strong> {check.detail}
          </span>
        </li>
      ))}
    </ul>
  )
}

function DecisionButton(params: {
  label: string
  toneClass: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={params.disabled}
      onClick={params.onClick}
      className={`${DECISION_BUTTON_CLASS} ${params.toneClass}`}
    >
      {params.label}
    </button>
  )
}

function ApprovalNoteInput(params: {
  proposalId: string
  note: string
  onChange: (note: string) => void
}) {
  return (
    <>
      <label htmlFor={`note-${params.proposalId}`} className="sr-only">
        Approval note for {params.proposalId}
      </label>
      <input
        id={`note-${params.proposalId}`}
        type="text"
        value={params.note}
        onChange={(event) => params.onChange(event.target.value)}
        className="min-h-[44px] flex-1 rounded-full border border-gray-300 px-4 text-xs text-gray-950"
      />
    </>
  )
}

interface DecisionBarProps {
  proposalId: string
  isMutating: boolean
  onDecide: DecideHandler
}

function ProposalDecisionBar(params: DecisionBarProps) {
  const [note, setNote] = useState(DEFAULT_APPROVAL_NOTE)
  const decide = (decision: 'APPROVED' | 'REJECTED') => () =>
    params.onDecide(params.proposalId, decision, note)
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <ApprovalNoteInput proposalId={params.proposalId} note={note} onChange={setNote} />
      <DecisionButton
        label="Approve"
        toneClass="bg-emerald-900 hover:bg-emerald-800"
        disabled={params.isMutating}
        onClick={decide('APPROVED')}
      />
      <DecisionButton
        label="Reject"
        toneClass="bg-rose-900 hover:bg-rose-800"
        disabled={params.isMutating}
        onClick={decide('REJECTED')}
      />
    </div>
  )
}

function ProposalHeading(params: { proposal: TransferProposal; route: string; medicine: string }) {
  const { proposal } = params
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-extrabold text-gray-950">
        {params.route} · {proposal.quantity} units {params.medicine}
      </h3>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-[#c8fa1e] px-3 py-1 text-xs font-extrabold text-gray-950">
          Score {proposal.score}/100
        </span>
        <ProposalStatusBadge status={proposal.status} />
      </div>
    </div>
  )
}

interface ProposalCardProps {
  proposal: TransferProposal
  route: string
  medicineName: string
  canApprove: boolean
  isMutating: boolean
  onDecide: DecideHandler
}

function ProposalCard(params: ProposalCardProps) {
  const { proposal } = params
  const summary = `Batch ${proposal.batchId} · Donor after: ${proposal.donorCoverAfterDays}d · Recipient after: ${proposal.recipientCoverAfterDays}d · ${proposal.distanceKm} km (${proposal.transitHours}h)`
  const isDecidable = proposal.status === 'PENDING' && params.canApprove
  return (
    <article className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <ProposalHeading proposal={proposal} route={params.route} medicine={params.medicineName} />
      <p className="mt-1 text-xs font-semibold text-gray-700">{summary}</p>
      <ConstraintList proposal={proposal} />
      {isDecidable ? (
        <ProposalDecisionBar
          proposalId={proposal.id}
          isMutating={params.isMutating}
          onDecide={params.onDecide}
        />
      ) : null}
    </article>
  )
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

function useRequestForm(onCreate: ProposalsPanelProps['onCreate']): RequestFormState {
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

type RequestFormProps = Pick<
  ProposalsPanelProps,
  'facilities' | 'medicines' | 'isMutating' | 'onCreate'
>

function CustomRequestForm(params: RequestFormProps) {
  const form = useRequestForm(params.onCreate)
  const fields = buildRequestFields(form, params.facilities, params.medicines)
  return (
    <form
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

function ProposalList(props: ProposalsPanelProps) {
  const facilityCodes = new Map(props.facilities.map((f) => [f.id, f.code]))
  const medicineNames = new Map(props.medicines.map((m) => [m.id, m.name]))
  const facilityLabel = (id: string) => `Facility ${facilityCodes.get(id) ?? id}`
  return (
    <div className="mt-4 grid gap-4">
      {props.proposals.map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          route={`${facilityLabel(proposal.donorFacilityId)} → ${facilityLabel(proposal.recipientFacilityId)}`}
          medicineName={medicineNames.get(proposal.medicineId) ?? proposal.medicineId}
          canApprove={props.actorRole === 'APPROVER'}
          isMutating={props.isMutating}
          onDecide={props.onDecide}
        />
      ))}
    </div>
  )
}

export default function ProposalsPanel(props: ProposalsPanelProps) {
  const canApprove = props.actorRole === 'APPROVER'
  const roleHint = canApprove
    ? 'Authorised Approver mode active'
    : 'Switch to Authorised Approver to approve or reject'
  return (
    <section id="proposals" aria-label={props.title} className="mb-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-extrabold text-gray-950">{props.title}</h2>
        <span className="rounded-full bg-violet-100 px-3.5 py-1.5 text-xs font-bold text-violet-950">
          {roleHint}
        </span>
      </div>
      {canApprove ? null : <CustomRequestForm {...props} />}
      <ProposalList {...props} />
    </section>
  )
}
