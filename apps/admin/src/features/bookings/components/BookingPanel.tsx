import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ConfirmDialog } from '../../../components/ConfirmDialog'
import { CorrectContact } from '../../../components/CorrectContact'
import { Countdown } from '../../../components/Countdown'
import { CustomerLink } from '../../../components/CustomerLink'
import { EraseDialog } from '../../../components/EraseDialog'
import { Filled } from '../../../components/Filled'
import { History } from '../../../components/History'
import { Money } from '../../../components/Money'
import { RevealPhone } from '../../../components/RevealPhone'
import { Button } from '../../../components/ui/Button'
import { SidePanel } from '../../../components/ui/Dialog'
import { ActionError, Badge, Fact, Facts, LoadError, Note, SkeletonRows } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { serverNow, useNow } from '../../../lib/clock'
import { paymentText } from '../../../lib/paymentText'
import { useText } from '../../../lib/prefs'
import { localDate } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { useWide } from '../../../lib/useMedia'
import { useQuery } from '../../../lib/useQuery'
import { useSession } from '../../auth/session'
import { isLive } from '../../calendar/model'
import { bookingsApi, type PanelBooking } from '../api'
import { bookedBy } from '../look'
import { BookingBadge } from './BookingBadge'
import { CancelDialog } from './CancelDialog'
import { MoveDialog } from './MoveDialog'

/**
 * The next moment the server changes the booking, or what staff can do with it, without anybody
 * pressing anything: a hold runs out, attendance opens, the booking completes, attendance closes.
 */
function nextTurn(b: PanelBooking, now: number): number | null {
  const moments = [b.deadlineAt, b.attendanceOpenUntil, ...(b.status === 'confirmed' ? [b.startsAt, b.endsAt] : [])]
  const ahead = moments.flatMap((at) => (at ? Date.parse(at) : [])).filter((at) => at > now)
  return ahead.length > 0 ? Math.min(...ahead) : null
}

type Ask = 'move' | 'cancel' | 'paid' | 'noShow' | 'correct' | 'erase' | null

/** Everything about one booking and everything staff can do with it. */
export function BookingPanel({
  id,
  version,
  inCalendar,
  onClose,
  onChanged,
}: {
  id: string
  /** The version on the board; the details load again when it is newer, or gone from there. */
  version?: number
  inCalendar?: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const { t, of, fill, join, instant, range, number } = useText()
  const { user } = useSession()
  const wide = useWide()
  const now = useNow(15_000)
  const [ask, setAsk] = useState<Ask>(null)
  const query = useQuery(id, (signal) => bookingsApi.get(id, signal))
  const booking = query.data
  const [known, setKnown] = useState(version)
  if (version !== known) {
    setKnown(version)
    if (booking && (version === undefined ? isLive(booking) : version > booking.version)) query.reload()
  }
  const { reload } = query
  useEffect(() => {
    // From one reading to the next, so that a device waking up late still gets there.
    const turnsAt = booking ? nextTurn(booking, serverNow()) : null
    if (turnsAt === null) return
    // Longer waits than a timer can hold would fire at once.
    const timer = setTimeout(reload, Math.min(turnsAt - serverNow() + 1000, 2 ** 31 - 1))
    return () => clearTimeout(timer)
  }, [booking, reload])

  const changed = (next: PanelBooking) => {
    query.setData(next)
    setAsk(null)
    onChanged()
  }
  /** After a refusal the details on screen may be old. */
  const refused = () => {
    query.reload()
    onChanged()
  }
  const paid = useAction((version: number) => bookingsApi.markPaid(id, version))
  const complete = useAction((version: number) => bookingsApi.complete(id, version))
  const noShow = useAction((version: number) => bookingsApi.noShow(id, version))
  const run = async (action: typeof paid, done: string) => {
    if (!booking) return
    const result = await action.start(booking.version)
    if (!result) return refused()
    toast(done)
    changed(result)
  }

  const started = booking ? Date.parse(booking.startsAt) <= now : false
  const can = {
    move: booking?.status === 'confirmed' && !started,
    attend: !!booking?.attendanceOpenUntil,
    pay: !!booking && !booking.paid && (booking.status === 'confirmed' || booking.status === 'completed'),
    cancel: !!booking && ['held', 'pendingPayment', 'confirmed'].includes(booking.status),
  }

  return (
    <>
      <SidePanel
        title={t.bookings.panel.title}
        modal={!wide}
        onClose={onClose}
        footer={
          booking &&
          Object.values(can).some(Boolean) && (
            <div className="grid grid-cols-2 gap-2 [&>:last-child:nth-child(odd)]:col-span-2">
              {can.attend && (
                <Button variant="primary" icon="check" busy={complete.busy} onClick={() => void run(complete, t.bookings.attended.completed)}>
                  {t.bookings.actions.complete}
                </Button>
              )}
              {can.attend && (
                <Button icon="absent" onClick={() => setAsk('noShow')}>
                  {t.bookings.actions.noShow}
                </Button>
              )}
              {can.move && (
                <Button icon="move" onClick={() => setAsk('move')}>
                  {t.bookings.actions.move}
                </Button>
              )}
              {can.pay && (
                <Button icon="coin" onClick={() => setAsk('paid')}>
                  {t.bookings.actions.markPaid}
                </Button>
              )}
              {can.cancel && (
                <Button variant="dangerQuiet" icon="close" onClick={() => setAsk('cancel')}>
                  {t.bookings.actions.cancel}
                </Button>
              )}
            </div>
          )
        }
      >
        {!booking && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
        {!booking && query.error === null && <SkeletonRows rows={6} />}
        {booking && (
          <div className="grid gap-6">
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <BookingBadge booking={booking} />
                {booking.status === 'completed' && !booking.paid && (
                  <Badge tone="warn" icon="coin">
                    {t.payment.unpaid}
                  </Badge>
                )}
              </div>
              <p className="text-xl font-semibold">
                <bdi>{bookedBy(booking, t)}</bdi>
              </p>
              <p>
                {instant(booking.startsAt, booking.timeZone, 'dateMedium')}
                <br />
                <span className="text-lg font-semibold">{range(booking.startsAt, booking.endsAt, booking.timeZone)}</span>
              </p>
              {booking.deadlineAt && (
                <p className="text-warn">
                  <Countdown until={booking.deadlineAt} template={t.bookings.panel.deadline} />
                </p>
              )}
            </div>

            {booking.attendanceOpenUntil && (
              <Note icon="clock">
                {fill(t.bookings.panel.attendBy, { time: instant(booking.attendanceOpenUntil, booking.timeZone, 'dateTime') })}
              </Note>
            )}
            {complete.error !== null && !complete.busy && <ActionError error={complete.error} />}

            <Facts>
              <Fact term={t.bookings.columns.code}>
                <span className="code">{booking.code}</span>
              </Fact>
              <Fact term={t.bookings.panel.pitch}>{of(booking.pitch.name)}</Fact>
              {booking.customer && (
                <Fact term={t.customer.phone}>
                  {/* A number shown before a correction must not stay on screen after it. */}
                  <RevealPhone key={booking.version} masked={booking.customer.phoneMasked} reveal={() => bookingsApi.revealPhone(id)} />
                </Fact>
              )}
              {booking.players !== null && <Fact term={t.bookings.panel.players}>{number(booking.players)}</Fact>}
              <Fact term={t.bookings.panel.source}>{t.bookings.source[booking.source]}</Fact>
              {booking.note !== null && <Fact term={t.bookings.panel.note}>{booking.note}</Fact>}
              <Fact term={t.money.total}>
                <Money minor={booking.pricing.totalMinor} />
                <span className="block text-sm font-normal text-ink-2">
                  <Filled text={t.money.withFee} values={{ fee: <Money minor={booking.pricing.feesMinor} /> }} />
                </span>
              </Fact>
              <Fact term={t.bookings.columns.payment}>{paymentText(booking.payment, { t, join })}</Fact>
              {booking.refundedMinor !== null && (
                <Fact term={t.payment.refunded}>
                  <Money minor={booking.refundedMinor} />
                </Fact>
              )}
            </Facts>

            <div className="flex flex-wrap gap-x-6 empty:hidden">
              {!inCalendar && (
                <Link
                  to={`/calendar?date=${localDate(Date.parse(booking.startsAt), booking.timeZone)}&pitch=${booking.pitchId}&booking=${booking.id}`}
                  className="inline-flex min-h-11 items-center font-medium text-accent-text underline underline-offset-4"
                >
                  {t.bookings.panel.openInCalendar}
                </Link>
              )}
              <CustomerLink id={booking.customer?.id} />
            </div>

            {booking.customer && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setAsk('correct')}>{t.contact.correct}</Button>
                {/* With an account, the whole customer is erased from their file instead. */}
                {user.role === 'admin' && booking.customer.id === null && (
                  <Button variant="dangerQuiet" onClick={() => setAsk('erase')}>
                    {t.bookings.eraseContact.action}
                  </Button>
                )}
              </div>
            )}

            <History
              entries={booking.history}
              zone={booking.timeZone}
              name={(entry) => {
                if (entry.event) return t.bookings.panel.events[entry.event]
                if (entry.from !== entry.to) return t.bookings.statuses[entry.to]
                return entry.to === 'completed' ? t.bookings.attended.completed : t.bookings.panel.moved
              }}
            />
          </div>
        )}
      </SidePanel>

      {booking && ask === 'move' && (
        <MoveDialog
          booking={booking}
          zone={booking.timeZone}
          onClose={() => setAsk(null)}
          onMoved={changed}
          onRejected={refused}
        />
      )}
      {booking && ask === 'cancel' && (
        <CancelDialog booking={booking} onClose={() => setAsk(null)} onDone={changed} onFailed={refused} />
      )}
      {booking && ask === 'correct' && (
        <CorrectContact
          customer={booking.customer}
          code={booking.code}
          reveal={() => bookingsApi.revealPhone(id)}
          save={(contact) => bookingsApi.correctContact(id, { ...contact, version: booking.version })}
          onClose={() => setAsk(null)}
          onDone={changed}
          onFailed={refused}
        />
      )}
      {booking && ask === 'erase' && (
        <EraseDialog
          texts={t.bookings.eraseContact}
          name={bookedBy(booking, t)}
          erase={(reason) => bookingsApi.eraseContact(id, reason)}
          onClose={() => setAsk(null)}
          onDone={changed}
          onFailed={refused}
        />
      )}
      {booking && ask === 'paid' && (
        <ConfirmDialog
          title={t.bookings.paid.title}
          text={<Filled text={t.bookings.paid.text} values={{ amount: <Money minor={booking.pricing.totalMinor} /> }} />}
          submit={t.bookings.paid.submit}
          busy={paid.busy}
          error={paid.error}
          onClose={() => {
            paid.reset()
            setAsk(null)
          }}
          onSubmit={() => void run(paid, t.bookings.paid.done)}
        />
      )}
      {booking && ask === 'noShow' && (
        <ConfirmDialog
          danger
          title={t.bookings.noShowConfirm.title}
          text={t.bookings.noShowConfirm.text}
          submit={t.bookings.noShowConfirm.submit}
          busy={noShow.busy}
          error={noShow.error}
          onClose={() => {
            noShow.reset()
            setAsk(null)
          }}
          onSubmit={() => void run(noShow, t.bookings.attended.noShow)}
        />
      )}
    </>
  )
}
