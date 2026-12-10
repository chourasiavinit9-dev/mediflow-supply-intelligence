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

const PILL_BASE = 'min-h-[44px] rounded-full font-semibold shadow-sm ring-1 ring-black/10'

function LocaleButton(params: { isActive: boolean; label: string; onClick: () => void }) {
  const tone = params.isActive ? 'bg-violet-700 text-white' : 'text-gray-900'
  return (
    <button
      type="button"
      onClick={params.onClick}
      aria-pressed={params.isActive}
      className={`min-h-[44px] rounded-full px-4 text-sm font-bold ${tone}`}
    >
      {params.label}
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

function LocaleSwitcher(params: Pick<HeaderBarProps, 'locale' | 'onLocaleChange'>) {
  return (
    <div
      className="inline-flex items-center rounded-full bg-white p-1 shadow-sm ring-1 ring-black/10"
      role="group"
      aria-label="Language"
    >
      <LocaleButton
        isActive={params.locale === 'en'}
        label="EN"
        onClick={() => params.onLocaleChange('en')}
      />
      <LocaleButton
        isActive={params.locale === 'hi'}
        label="हिन्दी"
        onClick={() => params.onLocaleChange('hi')}
      />
    </div>
  )
}

export function HeaderBar(props: HeaderBarProps) {
  return (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div className="text-xl font-extrabold tracking-tight text-gray-950">{props.copy.brand}</div>
      <NavLinks nav={props.copy.nav} />
      <div className="flex flex-wrap items-center gap-2">
        <LocaleSwitcher locale={props.locale} onLocaleChange={props.onLocaleChange} />
        <button
          type="button"
          onClick={props.onToggleMotion}
          aria-pressed={props.motionPaused}
          className={`${PILL_BASE} bg-white px-4 py-2 text-sm text-gray-900 hover:bg-gray-100`}
        >
          {props.motionPaused ? props.copy.resumeMotion : props.copy.pauseMotion}
        </button>
      </div>
    </header>
  )
}
