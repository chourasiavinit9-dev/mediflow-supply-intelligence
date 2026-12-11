// One transfer proposal: quantity, cover effects, six-check list, and the approver decision bar.
'use client'

import { useState } from 'react'
import { INPUT_LIMITS } from '@/lib/constants'
import type { TransferProposal } from '@/lib/types'
import { ProposalStatusBadge } from './badges'
import { ConstraintChecklist } from './ConstraintChecklist'
import { countLabel } from './copy'
import { describeWastagePrevented } from './wastageSummary'

export type DecideHandler = (id: string, decision: 'APPROVED' | 'REJECTED', note: string) => void

const DECISION_BUTTON_CLASS =
  'min-h-[44px] rounded-full px-5 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-60'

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

function DecisionNoteHint({ id }: { id: string }) {
  return (
    <p id={id} className="text-xs text-gray-700">
      Optional to approve. A reason of at least {INPUT_LIMITS.REJECTION_REASON_MIN} characters is
      required to reject.
    </p>
  )
}

function DecisionNoteInput(params: {
  proposalId: string
  note: string
  onChange: (note: string) => void
}) {
  const hintId = `note-hint-${params.proposalId}`
  return (
    <div className="flex min-w-[220px] flex-1 flex-col gap-1">
      <label htmlFor={`note-${params.proposalId}`} className="text-xs font-bold text-gray-950">
        Decision note for {params.proposalId}
      </label>
      <input
        id={`note-${params.proposalId}`}
        type="text"
        value={params.note}
        aria-describedby={hintId}
        onChange={(event) => params.onChange(event.target.value)}
        className="min-h-[44px] rounded-full border border-gray-500 px-4 text-xs text-gray-950"
      />
      <DecisionNoteHint id={hintId} />
    </div>
  )
}

const DECISION_OPTIONS = [
  { decision: 'APPROVED', label: 'Approve', toneClass: 'bg-emerald-900 hover:bg-emerald-800' },
  { decision: 'REJECTED', label: 'Reject', toneClass: 'bg-rose-900 hover:bg-rose-800' },
] as const

function ProposalDecisionBar(params: {
  proposalId: string
  isMutating: boolean
  onDecide: DecideHandler
}) {
  const [note, setNote] = useState('')
  const hasReason = note.trim().length >= INPUT_LIMITS.REJECTION_REASON_MIN
  return (
    <div className="mt-4 flex flex-wrap items-end gap-2">
      <DecisionNoteInput proposalId={params.proposalId} note={note} onChange={setNote} />
      {DECISION_OPTIONS.map((option) => (
        <DecisionButton
          key={option.decision}
          label={option.label}
          toneClass={option.toneClass}
          disabled={params.isMutating || (option.decision === 'REJECTED' && !hasReason)}
          onClick={() => params.onDecide(params.proposalId, option.decision, note)}
        />
      ))}
    </div>
  )
}

function ProposalHeading(params: { proposal: TransferProposal; route: string; medicine: string }) {
  const { proposal } = params
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-base font-extrabold text-gray-950">
        {params.route} · {countLabel(proposal.quantity, 'unit')} {params.medicine}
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

interface ProposalFactsProps {
  proposal: TransferProposal
  donorName: string
  preventedUnits: number
  batchAtRiskUnits: number
}

function ProposalFacts(params: ProposalFactsProps) {
  const { proposal } = params
  return (
    <ul className="mt-2 grid gap-1 text-xs font-semibold text-gray-800 sm:grid-cols-2">
      <li>Batch {proposal.batchId}</li>
      <li>
        Transport check: {proposal.distanceKm} km, {proposal.transitHours} h in transit
      </li>
      <li>
        Expiry check: {countLabel(proposal.expiryAfterArrivalDays, 'day')} of shelf life left after
        arrival
      </li>
      <li>
        {params.donorName} keeps {countLabel(proposal.donorCoverAfterDays, 'day')} of cover
      </li>
      <li>Recipient cover after transfer: {countLabel(proposal.recipientCoverAfterDays, 'day')}</li>
      <li>{describeWastagePrevented({ status: proposal.status, ...params })}</li>
    </ul>
  )
}

function ApprovalNotice({
  proposal,
  canApprove,
}: {
  proposal: TransferProposal
  canApprove: boolean
}) {
  if (proposal.status !== 'PROPOSED') return null
  const tail = canApprove
    ? 'Your decision is recorded in the audit log.'
    : 'Only an Authorised Approver can decide.'
  return (
    <p className="mt-2 rounded-2xl bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950">
      Proposed: waiting for an Authorised Approver. Never executed automatically. {tail}
    </p>
  )
}

export interface ProposalCardProps {
  proposal: TransferProposal
  route: string
  medicineName: string
  donorName: string
  preventedUnits: number
  batchAtRiskUnits: number
  canApprove: boolean
  isMutating: boolean
  onDecide: DecideHandler
}

export function ProposalCard(params: ProposalCardProps) {
  const { proposal } = params
  return (
    <article lang="en" className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <ProposalHeading proposal={proposal} route={params.route} medicine={params.medicineName} />
      <ProposalFacts {...params} />
      <ConstraintChecklist
        checks={proposal.constraints}
        label={`Constraint checks for ${proposal.id}`}
      />
      <ApprovalNotice proposal={proposal} canApprove={params.canApprove} />
      {proposal.status === 'PROPOSED' && params.canApprove ? (
        <ProposalDecisionBar
          proposalId={proposal.id}
          isMutating={params.isMutating}
          onDecide={params.onDecide}
        />
      ) : null}
    </article>
  )
}
