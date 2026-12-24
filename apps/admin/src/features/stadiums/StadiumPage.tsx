import { stadiumMap } from '@maq3ad/seatmap/core'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Stat, Stats } from '../../components/charts/Meter'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { Icon } from '../../components/ui/Icon'
import { ActionError, LoadError, Note, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { useTitle } from '../../lib/prefs'
import { useAction } from '../../lib/useAction'
import { useQuery } from '../../lib/useQuery'
import { stadiumsApi, type PanelStadiumDetail } from './api'
import type { Tally } from './builder'
import { ActiveBadge } from './components/ActiveBadge'
import { CapacityBar } from './components/CapacityBar'
import { EditDetails } from './components/EditDetails'
import { AwayKey, StadiumPlan } from './components/StadiumPlan'
import { Versions } from './components/Versions'
import { useStadiumText } from './useStadiumText'

export default function StadiumPage() {
  const { id = '' } = useParams()
  const { s, of, fill, number, count } = useStadiumText()
  const query = useQuery(id, (signal) => stadiumsApi.get(id, signal))
  const stadium = query.data
  useTitle(stadium ? of(stadium.name) : s.title)
  const [open, setOpen] = useState<'details' | 'stop' | null>(null)
  const turn = useAction(
    (current: PanelStadiumDetail) => stadiumsApi.update(id, { active: !current.active, version: current.version }),
    query.reload,
  )

  async function toggle(current: PanelStadiumDetail) {
    const saved = await turn.start(current)
    if (!saved) return
    query.setData(saved)
    setOpen(null)
    toast(saved.active ? s.page.started : s.page.stopped)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6 md:py-7">
      <Link to="/stadiums" className="-ms-1 mb-3 inline-flex min-h-11 items-center gap-1 text-ink-2 hover:text-ink">
        <Icon name="back" className="size-4" />
        {s.back}
      </Link>
      {!stadium && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
      {!stadium && query.error === null && <SkeletonRows rows={6} />}
      {stadium && (
        <>
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="grid justify-items-start gap-1.5">
              <h1 className="text-2xl leading-tight font-semibold">{of(stadium.name)}</h1>
              <p className="text-ink-2">{of(stadium.city)}</p>
              <ActiveBadge active={stadium.active} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/stadiums/${stadium.id}/edit?step=size`} className={buttonClass()}>
                <Icon name="edit" />
                {s.page.editLayout}
              </Link>
              <Button onClick={() => setOpen('details')}>{s.page.editDetails}</Button>
              {stadium.active ? (
                <Button
                  variant="dangerQuiet"
                  icon="pause"
                  onClick={() => {
                    turn.reset()
                    setOpen('stop')
                  }}
                >
                  {s.page.stop}
                </Button>
              ) : (
                <Button icon="play" busy={turn.busy} onClick={() => void toggle(stadium)}>
                  {s.page.start}
                </Button>
              )}
            </div>
          </header>
          {turn.error !== null && !turn.busy && open === null && (
            <div className="mb-4">
              <ActionError error={turn.error} />
            </div>
          )}

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_auto_1fr]">
            <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
              <Stats>
                <Stat label={s.page.forSale} value={number(stadium.sellableSeats)} />
                <Stat label={s.page.closed} value={number(stadium.seatCount - stadium.sellableSeats)} />
                <Stat label={s.page.matches} value={number(stadium.upcomingMatches)} />
              </Stats>
            </section>
            <section className="rounded-xl border border-line bg-surface p-5 lg:row-span-2">
              <h2 className="mb-3 font-semibold">{s.page.layout}</h2>
              <CurrentPlan stadium={stadium} label={fill(s.map.label, { name: of(stadium.name), seats: count(stadium.seatCount, s.seats) })} />
            </section>
            <section className="rounded-xl border border-line bg-surface p-5">
              <h2 className="mb-4 font-semibold">{s.page.categories}</h2>
              <CapacityBar categories={stadium.categories} sums={sumsOf(stadium)} />
            </section>
            <Versions stadium={stadium} />
          </div>
        </>
      )}
      {stadium && open === 'details' && (
        <EditDetails
          key={stadium.version}
          stadium={stadium}
          onClose={() => setOpen(null)}
          onConflict={query.reload}
          onSaved={(saved) => {
            query.setData(saved)
            setOpen(null)
          }}
        />
      )}
      {stadium && open === 'stop' && (
        <ConfirmDialog
          title={fill(s.page.stopTitle, { name: of(stadium.name) })}
          text={s.page.stopText}
          submit={s.page.stopSubmit}
          danger
          busy={turn.busy}
          error={turn.error}
          onSubmit={() => toggle(stadium)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}

function sumsOf(stadium: PanelStadiumDetail): Map<number, Tally> {
  const sums = new Map(stadium.categories.map((c) => [c.id, { seats: c.seats, blocks: 0 }]))
  const closed = stadium.seatCount - stadium.sellableSeats
  return closed > 0 ? sums.set(0, { seats: closed, blocks: 0 }) : sums
}

function CurrentPlan({ stadium, label }: { stadium: PanelStadiumDetail; label: string }) {
  const { s } = useStadiumText()
  const { layout } = stadium
  const map = useMemo(() => {
    try {
      return stadiumMap(layout)
    } catch {
      // A layout this build cannot rebuild still has its numbers.
      return null
    }
  }, [layout])
  if (!map) return <Note tone="warn" icon="warning">{s.page.noMap}</Note>
  const uses = new Map(layout.blocks.map((b) => [b.label, { category: b.category, ...('away' in b && b.away && { away: true as const }) }]))
  return (
    <>
      <StadiumPlan map={map} uses={uses} categories={stadium.categories} label={label} />
      <AwayKey uses={uses} />
    </>
  )
}
