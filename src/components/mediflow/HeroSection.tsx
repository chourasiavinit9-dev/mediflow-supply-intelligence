// Neo-bento hero cards, role switcher bar, and simulated data disclaimer banner.
'use client'

import { DISCLAIMER_TEXT } from '@/lib/constants'
import type { ActorRole, DashboardSnapshot } from '@/lib/types'
import { ROLE_OPTIONS, type LocaleCode, type UiCopy } from './copy'

interface HeroSectionProps {
  copy: UiCopy
  locale: LocaleCode
  snapshot: DashboardSnapshot
  isMutating: boolean
  firebaseReady: boolean
  onSwitchRole: (role: ActorRole) => void
  onSignInGoogle: () => void
}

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

function RoleButtons(
  props: Pick<
    HeroSectionProps,
    'snapshot' | 'isMutating' | 'firebaseReady' | 'onSwitchRole' | 'onSignInGoogle'
  >
) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Demo role switcher">
      {ROLE_OPTIONS.map((opt) => {
        const active = props.snapshot.actor.role === opt.role
        const cls = active
          ? 'bg-violet-700 text-white'
          : 'bg-lime-300 text-gray-950 hover:bg-lime-400'
        return (
          <button
            key={opt.role}
            type="button"
            disabled={props.isMutating}
            onClick={() => props.onSwitchRole(opt.role)}
            aria-pressed={active}
            className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-bold ${cls}`}
          >
            {opt.label} · {opt.badge}
          </button>
        )
      })}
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

function RoleSwitcherBar(
  props: Pick<
    HeroSectionProps,
    'snapshot' | 'isMutating' | 'firebaseReady' | 'onSwitchRole' | 'onSignInGoogle'
  >
) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 shadow-sm ring-1 ring-black/5">
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-violet-800">
          Verified Session ({props.snapshot.actor.authSource})
        </p>
        <p className="text-sm font-bold text-gray-950">{props.snapshot.actor.name}</p>
      </div>
      <RoleButtons {...props} />
    </div>
  )
}

function HeroMainCard({
  copy,
  criticalCount,
  pendingCount,
}: {
  copy: UiCopy
  criticalCount: number
  pendingCount: number
}) {
  return (
    <div className="flex flex-col justify-between rounded-3xl bg-[#c8fa1e] p-7 text-gray-950 shadow-sm lg:col-span-7">
      <div className="flex items-start justify-between gap-4">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">{copy.brand}</h1>
        <StarburstMark />
      </div>
      <p className="mt-3 text-base font-bold sm:text-lg">{copy.tagline}</p>
      <p className="mt-3 text-sm font-semibold text-gray-900">
        {criticalCount} critical shortages · {pendingCount} pending proposals
      </p>
    </div>
  )
}

function WhatIsCard({
  copy,
  facilityCount,
  medicineCount,
}: {
  copy: UiCopy
  facilityCount: number
  medicineCount: number
}) {
  const pills = [`${facilityCount} facilities`, `${medicineCount} medicines`, '90-day history']
  return (
    <div className="flex flex-col justify-between rounded-3xl bg-[#6d28d9] p-7 text-white shadow-sm lg:col-span-5">
      <div>
        <h2 className="text-2xl font-extrabold">{copy.whatIsTitle}</h2>
        <p className="mt-2 text-sm leading-relaxed text-violet-100">{copy.whatIsBody}</p>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {pills.map((label) => (
          <span
            key={label}
            className="rounded-full bg-violet-900/70 px-3.5 py-1.5 text-xs font-bold"
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function HeroSection(props: HeroSectionProps) {
  const criticalCount = props.snapshot.forecasts.filter((f) => f.riskLevel === 'CRITICAL').length
  const pendingCount = props.snapshot.proposals.filter((p) => p.status === 'PENDING').length
  return (
    <section id="overview" aria-label="Overview" className="mb-6">
      <div className="grid gap-5 lg:grid-cols-12">
        <HeroMainCard copy={props.copy} criticalCount={criticalCount} pendingCount={pendingCount} />
        <WhatIsCard
          copy={props.copy}
          facilityCount={props.snapshot.facilities.length}
          medicineCount={props.snapshot.medicines.length}
        />
      </div>
      <RoleSwitcherBar
        snapshot={props.snapshot}
        isMutating={props.isMutating}
        firebaseReady={props.firebaseReady}
        onSwitchRole={props.onSwitchRole}
        onSignInGoogle={props.onSignInGoogle}
      />
      <p
        role="note"
        className="mt-3 rounded-2xl bg-white/90 px-4 py-2.5 text-xs font-semibold text-gray-800 ring-1 ring-black/5"
      >
        {DISCLAIMER_TEXT[props.locale]}
      </p>
    </section>
  )
}
