import { useState } from 'react'
import { ReasonField } from '../../../components/ReasonField'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Icon } from '../../../components/ui/Icon'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isNetworkError } from '../../../lib/api'
import { errorText } from '../../../lib/errorText'
import { useText } from '../../../lib/prefs'
import { DEFAULT_ZONE, HOUR, isoSeconds, localDate } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { usePitches } from '../../pitches/usePitches'
import { bookingsApi, type PanelBooking, type PanelBookingEvent } from '../api'
import { useStarts } from '../useStarts'
import { TimeFields, type Time } from './TimeFields'

/**
 * Moves a booking after a drag (`target` is where it was dropped) or entirely from the form,
 * which is how it is done with a keyboard or on a phone.
 */
export function MoveDialog({
  booking,
  target,
  zone = DEFAULT_ZONE,
  onClose,
  onMoved,
  onRejected,
}: {
  booking: PanelBookingEvent
  target?: { pitchId: string; at: number }
  zone?: string
  onClose: () => void
  onMoved: (booking: PanelBooking) => void
  /** The server refused: what is on screen may be out of date. */
  onRejected: () => void
}) {
  const { t, of, fill, join, instant, range } = useText()
  const pitches = usePitches()
  const [time, setTime] = useState<Time>({
    pitchId: target?.pitchId ?? booking.pitchId,
    date: localDate(target?.at ?? Date.parse(booking.startsAt), zone),
    at: target?.at ?? null,
  })
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const pitch = pitches.data?.find((p) => p.id === time.pitchId)
  // The amount stays as it is, so a booking only goes where the same thing is played.
  const sport = pitches.data?.find((p) => p.id === booking.pitchId)?.sport
  const free = useStarts(time.pitchId, time.date)
  const starts = free.starts(booking.slots, booking).filter((s) => s.at !== Date.parse(booking.startsAt) || time.pitchId !== booking.pitchId)
  const refusal = (error: unknown) => `${t.bookings.move.rejected} ${errorText(error, t)}`
  const move = useAction(
    (at: number, requestId) =>
      bookingsApi.move(booking.id, {
        pitchId: time.pitchId,
        startsAt: isoSeconds(at),
        reason: reason.trim(),
        version: booking.version,
        requestId,
      }),
    (error) => {
      // Without an answer nothing is known yet: the form stays, and sending again is safe.
      if (isNetworkError(error)) return
      onRejected()
      if (!target) return free.reload()
      // After a drag the booking goes back where it was.
      toast(refusal(error), 'bad')
      onClose()
    },
  )
  const nameOf = (id: string) => {
    const pitch = pitches.data?.find((p) => p.id === id)
    return pitch ? of(pitch.name) : ''
  }

  async function submit() {
    setChecked(true)
    if (time.at === null || !reason.trim()) return
    const result = await move.start(time.at)
    if (result) {
      toast(fill(t.bookings.move.done, { time: instant(result.startsAt, zone, 'dateTime') }))
      onMoved(result)
    }
  }

  const row = 'grid grid-cols-[1.25rem_minmax(0,1fr)] items-start gap-x-3'
  return (
    <Dialog
      title={t.bookings.move.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={move.busy}>
            {t.bookings.move.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <div className="grid gap-3 rounded-xl bg-raised p-4">
          <p className={row}>
            <Icon name="calendar" className="mt-0.5 size-5 text-muted" />
            <span>
              <span className="block text-sm text-ink-2">{t.bookings.move.from}</span>
              {join(nameOf(booking.pitchId), instant(booking.startsAt, zone, 'dateMedium'), range(booking.startsAt, booking.endsAt, zone))}
            </span>
          </p>
          {time.at !== null && (
            <p className={row}>
              <Icon name="move" className="mt-0.5 size-5 text-accent-text" />
              <span className="font-semibold">
                <span className="block text-sm font-normal text-ink-2">{t.bookings.move.to}</span>
                {join(
                  nameOf(time.pitchId),
                  instant(time.at, zone, 'dateMedium'),
                  range(time.at, time.at + booking.slots * HOUR, zone),
                )}
              </span>
            </p>
          )}
        </div>
        <TimeFields
          value={time}
          onChange={setTime}
          pitches={pitches.data?.filter((p) => p.sport === sport) ?? []}
          starts={starts}
          zone={zone}
          daysAhead={pitch?.bookAheadDays}
          loading={free.loading}
          loadError={free.error}
          missing={checked}
        />
        <ReasonField
          value={reason}
          onChange={setReason}
          suggestions={t.bookings.move.reasons}
          hint={booking.customer?.id ? undefined : t.form.reasonStaffOnly}
          error={checked && !reason.trim() ? t.form.reasonRequired : null}
        />
        <p className="text-sm text-ink-2">{t.bookings.move.priceNote}</p>
        {booking.customer && (
          <Note tone="warn" icon="warning">
            {booking.customer.id ? t.bookings.move.tell : t.bookings.move.tellNoAccount}
          </Note>
        )}
        {move.error !== null && !move.busy && (
          <ActionError error={move.error} text={isNetworkError(move.error) ? undefined : refusal(move.error)} />
        )}
      </div>
    </Dialog>
  )
}
