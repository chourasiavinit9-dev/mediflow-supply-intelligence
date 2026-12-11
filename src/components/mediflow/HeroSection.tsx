// Neo-bento hero cards, role switcher bar, and simulated data disclaimer banner.
'use client'

import { DISCLAIMER_TEXT } from '@/lib/constants'
import type { ActorRole, DashboardSnapshot } from '@/lib/types'
import { countLabel, ROLE_OPTIONS, type LocaleCode, type UiCopy } from './copy'

interface HeroSectionProps {
  copy: UiCopy
  locale: LocaleCode
  snapshot: DashboardSnapshot
  isMutating: boolean
  pendingRole?: ActorRole | null
  firebaseReady: boolean
  onSwitchRole: (role: ActorRole) => void
  onSignInGoogle: () => void
}

type RoleBarProps = Pick<
  HeroSectionProps,
  'snapshot' | 'isMutating' | 'pendingRole' | 'firebaseReady' | 'onSwitchRole' | 'onSignInGoogle'
>

const HISTORY_PILL = '90-day history'

function StarburstMark() {
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12 shrink-0 text-violet-700" aria-hidden="true">
      <path
        fill="currentColor"
        d="M32 2l6 17 16-9-6 18 14 10-17 4 4 18-17-9-11 15-2-18-17-6 15-11-9-16 18 6z"
      />
    </svg>
  )
}

function RoleButton(params: {
  option: (typeof ROLE_OPTIONS)[number]
  isActive: boolean
  disabled: boolean
  onSelect: (role: ActorRole) => void
}) {
  const tone = params.isActive
    ? 'bg-violet-700 text-white'
    : 'bg-lime-300 text-gray-950 hover:bg-lime-400'
  return (
    <button
      type="button"
      disabled={params.disabled}
      onClick={() => params.onSelect(params.option.role)}
      aria-pressed={params.isActive}
      className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-bold ${tone}`}
    >
      {params.option.label} · {params.option.badge}
    </button>
  )
}

function RoleButtons(props: RoleBarProps) {
  const activeRole = props.pendingRole ?? props.snapshot.actor.role
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Demo role switcher">
      {ROLE_OPTIONS.map((option) => (
        <RoleButton
          key={option.role}
          option={option}
          isActive={activeRole === option.role}
          disabled={props.isMutating}
          onSelect={props.onSwitchRole}
        />
      ))}
      {props.firebaseReady ? (
        <button
          type="button"
          onClick={props.onSignInGoogle}
          className="min-h-[44px] rounded-full bg-gray-950 px-4 py-2 text-xs font-bold text-white"
        >
          Google Sign-In
        </button>
      ) : null}
    </div>
  )
}

function RoleSwitcherBar(props: RoleBarProps) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-violet-800">
          Verified Session ({props.snapshot.actor.authSource})
          {props.pendingRole ? ' · Switching role...' : ''}
        </p>
        <p className="text-sm font-bold text-gray-950">{props.snapshot.actor.name}</p>
      </div>
      <RoleButtons {...props} />
    </div>
  )
}

function HeroMainCard(params: { copy: UiCopy; criticalCount: number; proposedCount: number }) {
  return (
    <div className="flex flex-col justify-between rounded-3xl bg-[#c8fa1e] p-7 text-gray-950 shadow-sm lg:col-span-7">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">{params.copy.brand}</h1>
        <StarburstMark />
      </div>
      <p className="mt-3 text-base font-bold sm:text-lg">{params.copy.tagline}</p>
      <p className="mt-3 text-sm font-semibold text-gray-900">
        {countLabel(params.criticalCount, 'critical shortage')} ·{' '}
        {countLabel(params.proposedCount, 'proposed transfer')}
      </p>
    </div>
  )
}

function StatPills({ labels }: { labels: string[] }) {
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {labels.map((label) => (
        <span key={label} className="rounded-full bg-violet-900/70 px-3.5 py-1.5 text-xs font-bold">
          {label}
        </span>
      ))}
    </div>
  )
}

function WhatIsCard(params: { copy: UiCopy; facilityCount: number; medicineCount: number }) {
  const pills = [
    countLabel(params.facilityCount, 'facility', 'facilities'),
    countLabel(params.medicineCount, 'medicine'),
    HISTORY_PILL,
  ]
  return (
    <div className="flex flex-col justify-between rounded-3xl bg-[#6d28d9] p-7 text-white shadow-sm lg:col-span-5">
      <div>
        <h2 className="text-2xl font-extrabold">{params.copy.whatIsTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-violet-100">{params.copy.whatIsBody}</p>
      </div>
      <StatPills labels={pills} />
    </div>
  )
}

function summarizeOverview(snapshot: DashboardSnapshot) {
  return {
    criticalCount: snapshot.forecasts.filter((f) => f.riskLevel === 'CRITICAL').length,
    proposedCount: snapshot.proposals.filter((p) => p.status === 'PROPOSED').length,
  }
}

export function HeroSection(props: HeroSectionProps) {
  return (
    <section id="overview" aria-label="Overview" className="mb-6">
      <div className="grid gap-5 lg:grid-cols-12">
        <HeroMainCard {...summarizeOverview(props.snapshot)} copy={props.copy} />
        <WhatIsCard
          copy={props.copy}
          facilityCount={props.snapshot.facilities.length}
          medicineCount={props.snapshot.medicines.length}
        />
      </div>
      <RoleSwitcherBar {...props} />
      <p
        role="note"
        className="mt-3 rounded-2xl bg-white/90 px-4 py-2.5 text-xs font-semibold text-gray-800 ring-1 ring-black/5"
      >
        {DISCLAIMER_TEXT[props.locale]}
      </p>
    </section>
  )
}
