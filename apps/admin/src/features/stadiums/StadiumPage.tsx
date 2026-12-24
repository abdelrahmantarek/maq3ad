import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Stat, Stats } from '../../components/charts/Meter'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ActionError, LoadError, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { useTitle } from '../../lib/prefs'
import { useAction } from '../../lib/useAction'
import { useQuery } from '../../lib/useQuery'
import { stadiumsApi, type PanelStadiumDetail } from './api'
import { ActiveBadge } from './components/ActiveBadge'
import { EditDetails } from './components/EditDetails'
import { Versions } from './components/Versions'
import { useStadiumText } from './useStadiumText'

export default function StadiumPage() {
  const { id = '' } = useParams()
  const { s, of, fill, number } = useStadiumText()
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

          <div className="grid gap-5">
            <section className="rounded-xl border border-line bg-surface p-5">
              <Stats>
                <Stat label={s.page.forSale} value={number(stadium.sellableSeats)} />
                <Stat label={s.page.closed} value={number(stadium.seatCount - stadium.sellableSeats)} />
                <Stat label={s.page.matches} value={number(stadium.upcomingMatches)} />
              </Stats>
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
          onSubmit={() => void toggle(stadium)}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
