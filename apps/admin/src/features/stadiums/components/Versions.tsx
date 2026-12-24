import { Badge } from '../../../components/ui/States'
import { isolate } from '../../../lib/format'
import type { PanelStadiumDetail } from '../api'
import { useStadiumText } from '../useStadiumText'

/** Every layout the stadium has had, and which upcoming matches still use it. */
export function Versions({ stadium }: { stadium: PanelStadiumDetail }) {
  const { s, count, fill, instant, join } = useStadiumText()
  return (
    <section className="rounded-xl border border-line bg-surface p-5">
      <h2 className="font-semibold">{s.page.versions}</h2>
      <p className="mt-1 mb-2 text-sm text-ink-2">{s.page.versionsHint}</p>
      <ol className="divide-y divide-line">
        {stadium.versions.map((v) => (
          <li key={v.layoutVersion} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 last:pb-0">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2">
                <time dateTime={v.createdAt} className="font-medium">
                  {instant(v.createdAt, stadium.timeZone, 'dateTimeFull')}
                </time>
                {v.layoutVersion === stadium.layoutVersion && <Badge tone="accent">{s.page.current}</Badge>}
              </p>
              <p className="text-sm text-ink-2">
                {v.createdBy === null ? s.page.builtIn : fill(s.page.by, { name: isolate(v.createdBy) })}
              </p>
            </div>
            <p className="text-sm text-ink-2">{join(count(v.seatCount, s.seats), count(v.upcomingMatches, s.matchCount))}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
