import { isolate } from '../lib/format'
import { useText } from '../lib/prefs'
import type { HistoryEntry } from '../lib/contract'

/** What happened to a booking or an order, newest first. */
export function History<S extends string>({
  entries,
  zone,
  name,
}: {
  entries: HistoryEntry<S>[]
  zone: string
  name: (entry: HistoryEntry<S>) => string
}) {
  const { t, join, instant } = useText()
  return (
    <section>
      <h3 className="mb-3 font-semibold">{t.history}</h3>
      <ol className="grid">
        {[...entries].reverse().map((entry, i) => (
          <li key={`${entry.at}-${i}`} className="relative border-s border-line ps-4 pb-4 last:pb-0">
            <span
              aria-hidden="true"
              className={`absolute start-0 top-1.5 size-2 -translate-x-1/2 rounded-full rtl:translate-x-1/2 ${i === 0 ? 'bg-accent' : 'bg-line-strong'}`}
            />
            <p className="font-medium">{name(entry)}</p>
            <p className="text-sm text-ink-2">
              {join(entry.actorName ? isolate(entry.actorName) : t.actors[entry.actor], instant(entry.at, zone, 'dateTimeFull'))}
            </p>
            {entry.reason && <p className="mt-0.5 text-sm">{entry.reason}</p>}
          </li>
        ))}
      </ol>
    </section>
  )
}
