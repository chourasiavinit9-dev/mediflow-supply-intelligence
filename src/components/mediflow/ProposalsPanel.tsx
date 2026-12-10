// Lazy-loaded smart redistribution proposals list with constraint checks and approval actions.
'use client'

import { CheckCircle2, XCircle } from 'lucide-react'
import { useState } from 'react'
import type { ActorRole, Facility, Medicine, TransferProposal } from '@/lib/types'
import { ProposalStatusBadge } from './badges'
import { LabeledSelect } from './FormFields'

interface ProposalsPanelProps {
  title: string
  actorRole: ActorRole
  facilities: Facility[]
  medicines: Medicine[]
  proposals: TransferProposal[]
  isMutating: boolean
  onDecide: (id: string, decision: 'APPROVED' | 'REJECTED', note: string) => void
  onCreate: (input: {
    donorFacilityId: string
    recipientFacilityId: string
    medicineId: string
    quantity?: number
    note?: string
  }) => void
}

function ConstraintList({ proposal }: { proposal: TransferProposal }) {
  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {proposal.constraints.map((chk) => (
        <li
          key={chk.code}
          className="flex items-start gap-2 rounded-2xl bg-gray-50 px-3 py-2 text-xs text-gray-900"
        >
          {chk.passed ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-800" aria-hidden="true" />
          ) : (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-800" aria-hidden="true" />
          )}
          <span>
            <strong>{chk.label}:</strong> {chk.detail}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ProposalDecisionBar(params: {
  proposalId: string
  isMutating: boolean
  onDecide: ProposalsPanelProps['onDecide']
}) {
  const [note, setNote] = useState('Verified safety cover and FEFO shelf life')
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <label htmlFor={`note-${params.proposalId}`} className="sr-only">
        Approval note for {params.proposalId}
      </label>
      <input
        id={`note-${params.proposalId}`}
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-[44px] flex-1 rounded-full border border-gray-300 px-4 text-xs text-gray-950"
      />
      <button
        type="button"
        disabled={params.isMutating}
        onClick={() => params.onDecide(params.proposalId, 'APPROVED', note)}
        className="min-h-[44px] rounded-full bg-emerald-900 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800"
      >
        Approve
      </button>
      <button
        type="button"
        disabled={params.isMutating}
        onClick={() => params.onDecide(params.proposalId, 'REJECTED', note)}
        className="min-h-[44px] rounded-full bg-rose-900 px-5 py-2 text-xs font-bold text-white hover:bg-rose-800"
      >
        Reject
      </button>
    </div>
  )
}

function ProposalCard(params: {
  proposal: TransferProposal
  donorName: string
  recipientName: string
  medicineName: string
  canApprove: boolean
  isMutating: boolean
  onDecide: ProposalsPanelProps['onDecide']
}) {
  const { proposal } = params
  const summary = `Batch ${proposal.batchId} · Donor after: ${proposal.donorCoverAfterDays}d · Recipient after: ${proposal.recipientCoverAfterDays}d · ${proposal.distanceKm} km (${proposal.transitHours}h)`
  return (
    <article className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-extrabold text-gray-950">
          {params.donorName} → {params.recipientName} · {proposal.quantity} units{' '}
          {params.medicineName}
        </h3>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#c8fa1e] px-3 py-1 text-xs font-extrabold text-gray-950">
            Score {proposal.score}/100
          </span>
          <ProposalStatusBadge status={proposal.status} />
        </div>
      </div>
      <p className="mt-1 text-xs font-semibold text-gray-700">{summary}</p>
      <ConstraintList proposal={proposal} />
      {proposal.status === 'PENDING' && params.canApprove ? (
        <ProposalDecisionBar
          proposalId={proposal.id}
          isMutating={params.isMutating}
          onDecide={params.onDecide}
        />
      ) : null}
    </article>
  )
}

function RequestSelectGroup(params: {
  donor: string
  recipient: string
  medicine: string
  facOpts: { value: string; label: string }[]
  medOpts: { value: string; label: string }[]
  setDonor: (v: string) => void
  setRecipient: (v: string) => void
  setMedicine: (v: string) => void
}) {
  const cls = 'mt-1 min-h-[44px] rounded-full bg-white px-3 text-xs font-bold text-gray-950'
  return (
    <>
      <LabeledSelect
        id="req-donor"
        label="Donor"
        value={params.donor}
        options={params.facOpts}
        onChange={params.setDonor}
        className={cls}
      />
      <LabeledSelect
        id="req-recipient"
        label="Recipient"
        value={params.recipient}
        options={params.facOpts}
        onChange={params.setRecipient}
        className={cls}
      />
      <LabeledSelect
        id="req-med"
        label="Medicine"
        value={params.medicine}
        options={params.medOpts}
        onChange={params.setMedicine}
        className={cls}
      />
    </>
  )
}

function mapOptions(facilities: Facility[], medicines: Medicine[]) {
  return {
    facOpts: facilities.map((f) => ({ value: f.id, label: `${f.code} · ${f.id}` })),
    medOpts: medicines.map((m) => ({ value: m.id, label: `${m.code} · ${m.name}` })),
  }
}

function useRequestForm(onCreate: ProposalsPanelProps['onCreate']) {
  const [donor, setDonor] = useState('FAC-B')
  const [recipient, setRecipient] = useState('FAC-A')
  const [medicine, setMedicine] = useState('MED-X')
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    onCreate({ donorFacilityId: donor, recipientFacilityId: recipient, medicineId: medicine })
  }
  return { donor, setDonor, recipient, setRecipient, medicine, setMedicine, submit }
}

function CustomRequestForm(params: {
  facilities: Facility[]
  medicines: Medicine[]
  isMutating: boolean
  onCreate: ProposalsPanelProps['onCreate']
}) {
  const form = useRequestForm(params.onCreate)
  const { facOpts, medOpts } = mapOptions(params.facilities, params.medicines)
  return (
    <form
      onSubmit={form.submit}
      className="mt-4 flex flex-wrap items-end gap-3 rounded-3xl bg-[#c8fa1e] p-4 text-gray-950"
    >
      <RequestSelectGroup {...form} facOpts={facOpts} medOpts={medOpts} />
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

export default function ProposalsPanel(props: ProposalsPanelProps) {
  const facMap = new Map(props.facilities.map((f) => [f.id, f.code]))
  const medMap = new Map(props.medicines.map((m) => [m.id, m.name]))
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
      {!canApprove ? (
        <CustomRequestForm
          facilities={props.facilities}
          medicines={props.medicines}
          isMutating={props.isMutating}
          onCreate={props.onCreate}
        />
      ) : null}
      <div className="mt-4 grid gap-4">
        {props.proposals.map((prop) => (
          <ProposalCard
            key={prop.id}
            proposal={prop}
            donorName={`Facility ${facMap.get(prop.donorFacilityId) ?? prop.donorFacilityId}`}
            recipientName={`Facility ${facMap.get(prop.recipientFacilityId) ?? prop.recipientFacilityId}`}
            medicineName={medMap.get(prop.medicineId) ?? prop.medicineId}
            canApprove={canApprove}
            isMutating={props.isMutating}
            onDecide={props.onDecide}
          />
        ))}
      </div>
    </section>
  )
}
