import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Bars } from '../../components/charts/Bars'
import { Meter, Stat } from '../../components/charts/Meter'
import { Button } from '../../components/ui/Button'
import { buttonClass } from '../../components/ui/buttonClass'
import { Icon } from '../../components/ui/Icon'
import { ActionError, Badge, LoadError, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { useText, useTitle } from '../../lib/prefs'
import { useAction } from '../../lib/useAction'
import { useQuery } from '../../lib/useQuery'
import { useSession } from '../auth/session'
import { matchesApi, type PanelMatch } from './api'
import { CancelMatch } from './components/CancelMatch'
import { MatchForm } from './components/MatchForm'
import { isEditable, salesTone } from './seats'
import { matchTitle } from './title'

export default function MatchSalesPage() {
  const { id = '' } = useParams()
  const { t, of, fill, join, money, number, compact, instant, day } = useText()
  const { user } = useSession()
  const [open, setOpen] = useState<'edit' | 'cancel' | null>(null)
  const match = useQuery(id, (signal) => matchesApi.get(id, signal))
  const sales = useQuery(id, (signal) => matchesApi.sales(id, signal))
  const m = match.data
  useTitle(m ? of(matchTitle(m)) : t.matches.sales.title)
  const reload = () => {
    match.reload()
    sales.reload()
  }
  const pause = useAction(
    (current: PanelMatch) => matchesApi.update(id, { salesPaused: !current.salesPaused, version: current.version }),
    reload,
  )

  const saved = (next: PanelMatch) => {
    match.setData(next)
    sales.reload()
    setOpen(null)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6 md:py-7">
      <Link to="/matches" className="-ms-1 mb-3 inline-flex min-h-11 items-center gap-1 text-ink-2 hover:text-ink">
        <Icon name="back" className="size-4" />
        {t.matches.sales.back}
      </Link>
      {!m && match.error !== null && <LoadError error={match.error} onRetry={reload} />}
      {!m && match.error === null && <SkeletonRows rows={6} />}
      {m && (
        <>
          <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="grid justify-items-start gap-1.5">
              <h1 className="text-2xl leading-tight font-semibold">{of(matchTitle(m))}</h1>
              <p className="text-ink-2">
                {join(instant(m.kickoffAt, m.stadium.timeZone, 'dateTimeFull'), of(m.stadium.name), of(m.competition.name), m.round && of(m.round))}
              </p>
              <Badge tone={salesTone[m.salesStatus]}>{t.matches.statuses[m.salesStatus]}</Badge>
            </div>
            {user.role === 'admin' && isEditable(m) && (
              <div className="flex flex-wrap gap-2">
                <Button icon="edit" onClick={() => setOpen('edit')}>
                  {t.matches.actions.edit}
                </Button>
                <Button
                  icon={m.salesPaused ? 'play' : 'pause'}
                  busy={pause.busy}
                  onClick={async () => {
                    const next = await pause.start(m)
                    if (!next) return
                    match.setData(next)
                    toast(next.salesPaused ? t.matches.paused : t.matches.resumed)
                  }}
                >
                  {m.salesPaused ? t.matches.actions.resume : t.matches.actions.pause}
                </Button>
                <Button variant="dangerQuiet" icon="close" onClick={() => setOpen('cancel')}>
                  {t.matches.actions.cancel}
                </Button>
              </div>
            )}
          </header>
          {pause.error !== null && !pause.busy && (
            <div className="mb-4">
              <ActionError error={pause.error} />
            </div>
          )}

          {!sales.data && sales.error !== null && <LoadError error={sales.error} onRetry={sales.reload} />}
          {!sales.data && sales.error === null && <SkeletonRows rows={6} />}
          {sales.data && (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-5">
                  <Stat label={t.matches.sales.sold} value={number(sales.data.sold)} />
                  <Stat label={t.matches.sales.held} value={number(sales.data.held)} />
                  <Stat label={t.matches.sales.available} value={number(sales.data.available)} />
                  <Stat label={t.matches.sales.revenue} value={money(sales.data.revenueMinor)} />
                  <Stat label={t.matches.sales.checkedIn} value={number(sales.data.checkedIn)} />
                </dl>
                <Meter className="mt-5" value={sales.data.sold} extra={sales.data.held} total={sales.data.seatCount} />
                <p className="mt-2 text-sm text-ink-2">
                  {fill(t.matches.sold, { sold: number(sales.data.sold), total: number(sales.data.seatCount) })}
                </p>
              </section>

              <section className="rounded-xl border border-line bg-surface p-5">
                <Bars
                  title={t.matches.sales.byDay}
                  head={[t.overview.date, t.matches.sales.sold]}
                  bars={sales.data.byDay.map((d) => ({
                    key: d.date,
                    tick: day(d.date, 'dayMonth'),
                    label: day(d.date, 'dateMedium'),
                    value: d.tickets,
                  }))}
                  format={number}
                  axis={compact}
                />
              </section>

              <section className="rounded-xl border border-line bg-surface p-5">
                <h2 className="mb-3 font-semibold">{t.matches.sales.byCategory}</h2>
                <ul className="grid gap-4">
                  {sales.data.byCategory.map((c) => {
                    const category = m.categories.find((x) => x.id === c.categoryId)
                    return (
                      <li key={c.categoryId}>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="font-medium">{of(c.name)}</span>
                          <span className="tabular">{money(c.revenueMinor)}</span>
                        </div>
                        <Meter className="my-1.5" value={c.sold} extra={c.held} total={c.seats} />
                        <p className="flex flex-wrap justify-between gap-x-3 text-sm text-ink-2">
                          <span>{fill(t.matches.sold, { sold: number(c.sold), total: number(c.seats) })}</span>
                          {category && (
                            <span>
                              {t.matches.sales.price} {money(category.totalMinor)}
                            </span>
                          )}
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </section>

              <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface p-5 lg:col-span-2">
                <p>
                  <span className="block text-sm text-ink-2">{t.matches.sales.window}</span>
                  {fill(t.matches.sales.windowText, {
                    from: instant(m.salesOpenAt, m.stadium.timeZone, 'dateTime'),
                    to: instant(m.salesCloseAt, m.stadium.timeZone, 'dateTime'),
                  })}
                </p>
                <p className="flex flex-wrap gap-2">
                  <Link to={`/orders?match=${m.id}`} className={buttonClass()}>
                    <Icon name="ticket" />
                    {t.matches.sales.orders}
                  </Link>
                  <Link to={`/gate?match=${m.id}`} className={buttonClass()}>
                    <Icon name="gate" />
                    {t.matches.sales.gate}
                  </Link>
                </p>
              </section>
            </div>
          )}
        </>
      )}
      {m && open === 'edit' && (
        <MatchForm key={m.version} match={m} onClose={() => setOpen(null)} onSaved={saved} onConflict={reload} />
      )}
      {m && open === 'cancel' && <CancelMatch match={m} onClose={() => setOpen(null)} onDone={saved} onFailed={reload} />}
    </div>
  )
}
