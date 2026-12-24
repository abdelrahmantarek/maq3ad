import { displayPhone } from '@maq3ad/controls/phone'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { EraseDialog } from '../../components/EraseDialog'
import { Money } from '../../components/Money'
import { Button } from '../../components/ui/Button'
import { Icon } from '../../components/ui/Icon'
import { ActionError, Badge, Fact, Facts, LoadError, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { shortId } from '../../lib/format'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE } from '../../lib/time'
import { useAction } from '../../lib/useAction'
import { useQuery } from '../../lib/useQuery'
import { BookingBadge } from '../bookings/components/BookingBadge'
import { orderTone } from '../orders/look'
import { usePitches } from '../pitches/usePitches'
import { customersApi } from './api'
import { downloadJson } from './download'

export default function CustomerPage() {
  const { id = '' } = useParams()
  const { t, of, join, instant, range, count } = useText()
  // The name stays out of the tab title, and with it out of the browser's history.
  useTitle(t.customers.title)
  const navigate = useNavigate()
  const [erasing, setErasing] = useState(false)
  const query = useQuery(id, (signal) => customersApi.get(id, signal))
  const pitches = usePitches()
  const reveal = useAction(() => customersApi.reveal(id))
  const [contact, setContact] = useState<{ email: string | null; phone: string | null } | null>(null)
  const exporting = useAction(() => customersApi.export(id))
  const c = query.data
  // A guest has no profile: their name and phone are only on what they booked.
  const booked = c && [...c.pitchBookings, ...c.ticketOrders].find((item) => item.customer)?.customer
  const pitchOf = (pitchId: string) => pitches.data?.find((p) => p.id === pitchId)

  const value = (full: string | null | undefined, masked: string | null, link: 'mailto' | 'tel') =>
    full ? (
      <a href={`${link}:${full}`} className="code inline-flex items-center text-accent-text underline pointer-coarse:max-lg:min-h-11 underline-offset-4">
        {link === 'tel' ? displayPhone(full) : full}
      </a>
    ) : masked ? (
      <span className="code">{masked}</span>
    ) : (
      <span className="font-normal text-muted">{t.customers.notGiven}</span>
    )
  const row = 'flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-raised -outline-offset-2'

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 md:px-6 md:py-7">
      <Link to="/customers" className="-ms-1 mb-3 inline-flex min-h-11 items-center gap-1 text-ink-2 hover:text-ink">
        <Icon name="back" className="size-4" />
        {t.customers.back}
      </Link>
      {!c && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
      {!c && query.error === null && <SkeletonRows rows={6} />}
      {c && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="grid gap-5">
            <section className="grid gap-4 rounded-xl border border-line bg-surface p-5">
              <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-2xl leading-tight font-semibold" dir="auto">
                  {c.name ?? booked?.name ?? t.customers.unnamed}
                </h1>
                <Badge tone={c.kind === 'member' ? 'accent' : 'plain'}>{t.customers.kinds[c.kind]}</Badge>
              </header>
              <Facts>
                <Fact term={t.customers.email}>{value(contact?.email, c.emailMasked, 'mailto')}</Fact>
                <Fact term={t.customers.phone}>{value(contact?.phone, c.phoneMasked ?? booked?.phoneMasked ?? null, 'tel')}</Fact>
                <Fact term={t.customers.columns.since}>{instant(c.createdAt, DEFAULT_ZONE, 'date')}</Fact>
                {c.lastActivityAt && (
                  <Fact term={t.customers.columns.lastActivity}>{instant(c.lastActivityAt, DEFAULT_ZONE, 'dateTime')}</Fact>
                )}
              </Facts>
              {!contact && (c.emailMasked || c.phoneMasked) && (
                <Button
                  icon="eye"
                  className="justify-self-start"
                  busy={reveal.busy}
                  onClick={async () => setContact((await reveal.start()) ?? null)}
                >
                  {t.customers.reveal}
                </Button>
              )}
              {reveal.error !== null && !reveal.busy && <ActionError error={reveal.error} />}
            </section>
            <section className="grid gap-3 rounded-xl border border-line bg-surface p-5">
              <h2 className="font-semibold">{t.customers.rights}</h2>
              <p className="text-sm text-ink-2">{t.customers.rightsText}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  icon="download"
                  busy={exporting.busy}
                  onClick={async () => {
                    const data = await exporting.start()
                    if (!data) return
                    downloadJson(`customer-${shortId(id)}.json`, data)
                    toast(t.customers.exported)
                  }}
                >
                  {t.customers.export}
                </Button>
                <Button variant="dangerQuiet" icon="trash" onClick={() => setErasing(true)}>
                  {t.customers.erase.action}
                </Button>
              </div>
              {exporting.error !== null && !exporting.busy && <ActionError error={exporting.error} />}
            </section>
          </div>
          <div className="grid gap-5">
            <Activity
              title={t.customers.pitchBookings}
              rows={c.pitchBookings.map((b) => {
                const pitch = pitchOf(b.pitchId)
                const zone = pitch?.facility.timeZone ?? DEFAULT_ZONE
                return (
                  <li key={b.id}>
                    <Link to={`/bookings?open=${b.id}`} className={row}>
                      <span className="min-w-0">
                        <span className="block font-medium">{pitch ? of(pitch.name) : b.code}</span>
                        <span className="text-sm text-ink-2">
                          {join(instant(b.startsAt, zone, 'date'), range(b.startsAt, b.endsAt, zone))}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <BookingBadge booking={b} />
                        <Money minor={b.totalMinor} />
                      </span>
                    </Link>
                  </li>
                )
              })}
            />
            <Activity
              title={t.customers.ticketOrders}
              rows={c.ticketOrders.map((o) => (
                <li key={o.id}>
                  <Link to={`/orders?open=${o.id}`} className={row}>
                    <span className="min-w-0">
                      <span className="block font-medium">{of(o.match.title)}</span>
                      <span className="text-sm text-ink-2">
                        {join(instant(o.match.kickoffAt, DEFAULT_ZONE, 'date'), count(o.seats, t.orders.seats))}
                      </span>
                    </span>
                    <span className="flex items-center gap-3">
                      <Badge tone={orderTone[o.status]}>{t.orders.statuses[o.status]}</Badge>
                      <Money minor={o.totalMinor} />
                    </span>
                  </Link>
                </li>
              ))}
            />
          </div>
        </div>
      )}
      {c && erasing && (
        <EraseDialog
          texts={t.customers.erase}
          name={c.name ?? t.customers.unnamed}
          erase={(reason) => customersApi.erase(id, reason)}
          onClose={() => setErasing(false)}
          onDone={() => void navigate('/customers', { replace: true })}
        />
      )}
    </div>
  )
}

const FIRST = 8

function Activity({ title, rows }: { title: string; rows: ReactNode[] }) {
  const { t, fill, number } = useText()
  const [all, setAll] = useState(false)
  return (
    <section className="rounded-xl border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-3 font-semibold">{title}</h2>
      {rows.length === 0 && <p className="px-4 py-6 text-ink-2">{t.customers.none}</p>}
      <ul className="divide-y divide-line">{all ? rows : rows.slice(0, FIRST)}</ul>
      {!all && rows.length > FIRST && (
        <div className="border-t border-line p-2">
          <Button variant="quiet" className="w-full" onClick={() => setAll(true)}>
            {fill(t.customers.showAll, { n: number(rows.length) })}
          </Button>
        </div>
      )}
    </section>
  )
}
