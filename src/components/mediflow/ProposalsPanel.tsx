// Lazy-loaded smart redistribution section: proposals with checklists, rejected candidates, request form.
'use client'

import type { ReactNode } from 'react'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type {
  ActorRole,
  BatchExpiryAssessment,
  BlockedTransfer,
  Facility,
  Medicine,
  TransferProposal,
} from '@/lib/types'
import { BlockedTransfers } from './BlockedTransfers'
import { ProposalCard, type DecideHandler } from './ProposalCard'
import { TransferRequestForm } from './TransferRequestForm'
import type { BusyAction, ProposalNotice } from './useMediFlowState'
import { buildWastageSummary } from './wastageSummary'

interface ProposalsPanelProps {
  title: string
  intro?: ReactNode
  blocked: BlockedTransfer[]
  actorRole: ActorRole
  actorFacilityId?: string | null
  proposalNotice?: ProposalNotice | null
  busyAction?: BusyAction
  facilities: Facility[]
  medicines: Medicine[]
  proposals: TransferProposal[]
  assessments: BatchExpiryAssessment[]
  isMutating: boolean
  onDecide: DecideHandler
  onCreate: (input: ProposalCreateRequest) => void
}

function SavingBanner() {
  return (
    <p
      role="status"
      aria-live="polite"
      className="mt-3 rounded-2xl bg-violet-100 px-4 py-2.5 text-xs font-bold text-violet-950"
    >
      Saving decision...
    </p>
  )
}

function NoticeBanner({
  notice,
  savingDecision,
}: {
  notice: ProposalNotice | null | undefined
  savingDecision?: boolean
}) {
  if (savingDecision) return <SavingBanner />
  if (!notice) return null
  const cls = notice.kind === 'error' ? 'bg-rose-900 text-white' : 'bg-emerald-900 text-white'
  return (
    <p
      role={notice.kind === 'error' ? 'alert' : 'status'}
      aria-live="polite"
      className={`mt-3 rounded-2xl px-4 py-2.5 text-xs font-bold ${cls}`}
    >
      {notice.text}
    </p>
  )
}

function ProposalList(props: ProposalsPanelProps) {
  const facilityNames = new Map(props.facilities.map((f) => [f.id, `Facility ${f.code}`]))
  const medicineNames = new Map(props.medicines.map((m) => [m.id, m.name]))
  const atRiskByBatch = new Map(props.assessments.map((a) => [a.batchId, a.atRiskUnits]))
  const wastage = buildWastageSummary(props)
  const facilityName = (id: string) => facilityNames.get(id) ?? id
  return (
    <div className="mt-4 grid gap-4">
      {props.proposals.map((proposal) => (
        <ProposalCard
          key={proposal.id}
          proposal={proposal}
          route={`${facilityName(proposal.donorFacilityId)} → ${facilityName(proposal.recipientFacilityId)}`}
          donorName={facilityName(proposal.donorFacilityId)}
          medicineName={medicineNames.get(proposal.medicineId) ?? proposal.medicineId}
          preventedUnits={wastage.preventedByProposal.get(proposal.id) ?? 0}
          batchAtRiskUnits={atRiskByBatch.get(proposal.batchId) ?? 0}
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
      {props.intro}
      {canApprove ? null : (
        <TransferRequestForm {...props} isSubmitting={props.busyAction === 'create'} />
      )}
      <NoticeBanner notice={props.proposalNotice} savingDecision={props.busyAction === 'decide'} />
      <ProposalList {...props} />
      <BlockedTransfers {...props} />
    </section>
  )
}
