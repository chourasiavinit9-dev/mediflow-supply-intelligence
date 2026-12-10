// Floating pill navigation header with EN/HI toggle and animation pause control.
'use client'

import type { LocaleCode, UiCopy } from './copy'

interface HeaderBarProps {
  copy: UiCopy
  locale: LocaleCode
  onLocaleChange: (next: LocaleCode) => void
  motionPaused: boolean
  onToggleMotion: () => void
}

function LocaleBtn({
  active,
  label,
  onClick,
}: {
  active: boolean
  label: string
  onClick: () => void
}) {
  const cls = active ? 'bg-violet-700 text-white' : 'text-gray-900'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-[44px] rounded-full px-4 text-sm font-bold ${cls}`}
    >
      {label}
    </button>
  )
}

function NavLinks({ nav }: { nav: UiCopy['nav'] }) {
  return (
    <nav aria-label="Section navigation" className="flex flex-wrap gap-2">
      {nav.map((item) => (
        <a
          key={item.id}
          href={`#${item.id}`}
          className="inline-flex min-h-[44px] items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-black/5 hover:bg-lime-200"
        >
          {item.label}
        </a>
      ))}
    </nav>
  )
}

export function HeaderBar({
  copy,
  locale,
  onLocaleChange,
  motionPaused,
  onToggleMotion,
}: HeaderBarProps) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="text-xl font-extrabold tracking-tight text-gray-950">{copy.brand}</div>
      <NavLinks nav={copy.nav} />
      <div className="flex flex-wrap items-center gap-2">
        <div
          className="inline-flex items-center rounded-full bg-white p-1 shadow-sm ring-1 ring-black/10"
          role="group"
          aria-label="Language"
        >
          <LocaleBtn active={locale === 'en'} label="EN" onClick={() => onLocaleChange('en')} />
          <LocaleBtn active={locale === 'hi'} label="हिन्दी" onClick={() => onLocaleChange('hi')} />
        </div>
        <button
          type="button"
          onClick={onToggleMotion}
          aria-pressed={motionPaused}
          className="min-h-[44px] rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 shadow-sm ring-1 ring-black/10 hover:bg-gray-100"
        >
          {motionPaused ? copy.resumeMotion : copy.pauseMotion}
        </button>
      </div>
    </header>
  )
}
