import { useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Checkbox, SelectField, TextArea, TextField } from '../../../components/ui/Field'
import { ActionError, Note } from '../../../components/ui/States'
import { toast } from '../../../components/ui/toast'
import { isApiError } from '../../../lib/api'
import { normalizePhone } from '../../../lib/format'
import { useText } from '../../../lib/prefs'
import { DEFAULT_ZONE, isoSeconds } from '../../../lib/time'
import { useAction } from '../../../lib/useAction'
import { useSession } from '../../auth/session'
import { isPeak } from '../../pitches/hours'
import { useLimits, usePitches } from '../../pitches/usePitches'
import { bookingsApi, type PanelBooking } from '../api'
import { useStarts } from '../useStarts'
import { TimeFields, type Time } from './TimeFields'

/** A booking taken on the phone or at the desk. */
export function NewBookingDialog({
  initial,
  onClose,
  onDone,
  onRejected,
}: {
  initial: Time
  onClose: () => void
  onDone: (booking: PanelBooking) => void
  onRejected?: () => void
}) {
  const { t, fill, money, count } = useText()
  const { demo } = useSession()
  const pitches = usePitches()
  const [time, setTime] = useState(initial)
  const [slots, setSlots] = useState(1)
  const [name, setName] = useState(demo ? t.bookings.create.demoName : '')
  const [phone, setPhone] = useState(demo ? '01000001234' : '')
  const [paid, setPaid] = useState(false)
  const [note, setNote] = useState('')
  const [informed, setInformed] = useState(false)
  const [checked, setChecked] = useState(false)

  const pitchId = time.pitchId || (pitches.data?.find((p) => p.active)?.id ?? '')
  const free = useStarts(pitchId, time.date)
  const zone = free.zone ?? DEFAULT_ZONE
  const pitch = pitches.data?.find((p) => p.id === pitchId)
  const limits = useLimits(pitch)
  // Only the lengths that fit before the next booking or closing time.
  const lengths = Array.from({ length: limits?.maxSlots ?? 1 }, (_, i) => i + 1).filter(
    (n) => n === 1 || (time.at !== null && free.starts(n).some((s) => s.at === time.at)),
  )
  const length = lengths.includes(slots) ? slots : 1
  const peak = pitch && time.at !== null ? isPeak(time.at, pitch.peakRules, zone) : null
  const e164 = normalizePhone(phone)

  const create = useAction((at: number, requestId) =>
    bookingsApi.create({
      pitchId,
      startsAt: isoSeconds(at),
      slots: length,
      customer: { name: name.trim(), phone: e164 ?? '' },
      paid,
      note: note.trim() || undefined,
      informedOfPolicies: true,
      requestId,
    }),
  )

  async function submit() {
    setChecked(true)
    if (!pitchId || time.at === null || !name.trim() || !e164 || !informed) return
    const result = await create.start(time.at)
    if (!result) {
      free.reload()
      onRejected?.()
      return
    }
    toast(fill(t.bookings.create.done, { code: result.code, total: money(result.totalMinor) }))
    onDone(result)
  }

  const refused = isApiError(create.error) ? create.error.fieldErrors : []
  const fieldError = (field: string) => refused.some((e) => e.field === field)

  return (
    <Dialog
      title={t.bookings.create.title}
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <Button onClick={onClose}>{t.actions.cancel}</Button>
          <Button type="submit" variant="primary" busy={create.busy}>
            {t.bookings.create.submit}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {demo && (
          <Note tone="warn" icon="warning">
            {t.bookings.create.demoNote}
          </Note>
        )}
        <TimeFields
          value={{ ...time, pitchId }}
          onChange={setTime}
          pitches={pitches.data ?? []}
          starts={free.starts(1)}
          zone={zone}
          daysAhead={limits?.bookAheadDays}
          loading={free.loading || pitches.loading}
          loadError={free.error ?? pitches.error}
          missing={checked}
        />
        <SelectField
          label={t.bookings.create.length}
          value={length}
          onChange={(e) => setSlots(Number(e.target.value))}
          hint={
            pitch && peak !== null ? (
              <>
                {fill(peak ? t.bookings.create.peakRate : t.bookings.create.normalRate, {
                  price: money((peak ? pitch.peak : pitch.offPeak).totalMinor),
                })}
                . {t.bookings.create.totalNote}
              </>
            ) : (
              t.bookings.create.totalNote
            )
          }
        >
          {lengths.map((n) => (
            <option key={n} value={n}>
              {count(n, t.calendar.slots)}
            </option>
          ))}
        </SelectField>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t.bookings.create.name}
            autoComplete="off"
            maxLength={80}
            disabled={demo}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={(checked && !name.trim()) || fieldError('customer.name') ? t.form.required : null}
          />
          <TextField
            label={t.bookings.create.phone}
            type="tel"
            dir="ltr"
            inputClassName="text-start"
            autoComplete="off"
            maxLength={24}
            disabled={demo}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={(checked && !e164) || fieldError('customer.phone') ? t.form.invalidPhone : null}
          />
        </div>
        <TextArea
          label={t.bookings.create.note}
          optional
          rows={1}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div>
          <Checkbox checked={paid} onChange={(e) => setPaid(e.target.checked)} hint={t.bookings.create.paidHint}>
            {t.bookings.create.paid}
          </Checkbox>
          <Checkbox
            checked={informed}
            onChange={(e) => setInformed(e.target.checked)}
            error={checked && !informed ? t.bookings.create.informedRequired : null}
          >
            {t.bookings.create.informed}
          </Checkbox>
        </div>
        {create.error !== null && !create.busy && <ActionError error={create.error} />}
      </div>
    </Dialog>
  )
}
