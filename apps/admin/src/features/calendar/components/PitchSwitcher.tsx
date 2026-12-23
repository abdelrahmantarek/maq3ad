import { useEffect, useRef } from 'react'
import { CourtPlan } from '../../../components/ui/CourtPlan'
import { useText } from '../../../lib/prefs'
import type { PanelPitch } from '../../pitches/api'

/** One pitch at a time on phones; the others are a swipe and a press away. */
export function PitchSwitcher({ pitches, value, onChange }: { pitches: PanelPitch[]; value: string | null; onChange: (id: string) => void }) {
  const { t, of } = useText()
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    root.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }, [value])
  return (
    <div
      ref={root}
      role="group"
      aria-label={t.calendar.pitch}
      className="sticky top-14 z-[7] flex gap-2 overflow-x-auto border-b border-line bg-surface px-3 py-2 [scrollbar-width:none]"
    >
      {pitches.map((pitch) => (
        <button
          key={pitch.id}
          type="button"
          aria-pressed={pitch.id === value}
          onClick={() => onChange(pitch.id)}
          className={`flex min-h-11 flex-none items-center gap-2 rounded-lg border px-2.5 text-sm whitespace-nowrap ${
            pitch.id === value ? 'border-accent bg-accent-soft font-semibold text-accent-text' : 'border-line text-ink-2'
          }`}
        >
          <CourtPlan sport={pitch.sport} className="h-5 w-8" />
          {of(pitch.name)}
        </button>
      ))}
    </div>
  )
}
