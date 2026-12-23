import type { ReactNode } from 'react'
import { DemoBadge, Mark } from '../../../components/Brand'
import { PrefButtons } from '../../../components/PrefButtons'
import { useText } from '../../../lib/prefs'

/** The only screens seen without a session: a half-pitch behind a single form. */
export function EntryFrame({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const { t } = useText()
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      <svg
        viewBox="0 0 600 900"
        aria-hidden="true"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full text-accent opacity-15"
      >
        <g fill="none" stroke="currentColor" strokeWidth="3">
          <path d="M30 30h540v840H30zM30 450h540M150 30v150h300V30M225 30v55h150V30M150 870V720h300v150M225 870v-55h150v55" />
          <circle cx="300" cy="450" r="92" />
          <path d="M235 180a80 80 0 0 0 130 0M235 720a80 80 0 0 1 130 0" />
        </g>
      </svg>
      <header className="flex flex-wrap items-center gap-x-3 px-4 py-3 md:px-6">
        <Mark />
        <p className="leading-tight">
          <span className="block font-semibold">{t.app.name}</span>
          <span className="text-sm whitespace-nowrap text-ink-2">{t.app.panel}</span>
        </p>
        <DemoBadge />
        <span className="ms-auto flex items-center">
          <PrefButtons />
        </span>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-[6vh] pb-10 md:items-center md:pt-0">
        <section className="grid w-full max-w-md gap-5 rounded-2xl border border-line bg-surface p-5 shadow-float sm:p-7">
          <div>
            <h1 className="text-2xl font-semibold">{title}</h1>
            {intro && <p className="mt-1.5 text-ink-2">{intro}</p>}
          </div>
          {children}
        </section>
      </main>
    </div>
  )
}
