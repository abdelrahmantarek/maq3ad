import { SelectField, TextField } from '../../../components/ui/Field'
import { serverNow } from '../../../lib/clock'
import { errorText } from '../../../lib/errorText'
import { useText } from '../../../lib/prefs'
import { addDays, localDate } from '../../../lib/time'
import type { Slot } from '../../calendar/model'
import type { PanelPitch } from '../../pitches/api'

export type Time = { pitchId: string; date: string; at: number | null }

/** Pitch, day and start. Only free times are offered, plus the one already chosen. */
export function TimeFields({
  value,
  onChange,
  pitches,
  starts,
  zone,
  daysAhead,
  loading,
  loadError,
  missing,
}: {
  value: Time
  onChange: (value: Time) => void
  pitches: PanelPitch[]
  starts: Slot[]
  zone: string
  /** The last day that can be booked, counted from today; unknown until the server has said. */
  daysAhead: number | undefined
  loading: boolean
  loadError: unknown
  missing: boolean
}) {
  const { t, of, join, instant } = useText()
  const today = localDate(serverNow(), zone)
  const gone = value.at !== null && !loading && !loadError && !starts.some((s) => s.at === value.at)
  const error = loadError
    ? errorText(loadError, t)
    : gone
      ? t.errors.slot_unavailable
      : missing && value.at === null
        ? t.form.required
        : null
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label={t.bookings.create.pitch}
        className="sm:col-span-2"
        value={value.pitchId}
        onChange={(e) => onChange({ ...value, pitchId: e.target.value })}
      >
        {pitches
          .filter((p) => p.active || p.id === value.pitchId)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {join(of(p.name), t.sports[p.sport])}
            </option>
          ))}
      </SelectField>
      <TextField
        label={t.bookings.create.date}
        type="date"
        required
        min={today}
        max={daysAhead === undefined ? undefined : addDays(today, daysAhead)}
        value={value.date}
        onChange={(e) => e.target.value && onChange({ ...value, date: e.target.value, at: null })}
      />
      <SelectField
        label={t.bookings.create.start}
        value={value.at ?? ''}
        disabled={loading || (starts.length === 0 && value.at === null)}
        error={error}
        hint={!loading && starts.length === 0 ? t.bookings.create.noSlots : undefined}
        onChange={(e) => onChange({ ...value, at: e.target.value ? Number(e.target.value) : null })}
      >
        <option value="">{loading ? t.states.loading : t.matches.form.choose}</option>
        {gone && value.at !== null && <option value={value.at}>{instant(value.at, zone, 'time')}</option>}
        {starts.map((slot) => (
          <option key={slot.at} value={slot.at}>
            {instant(slot.at, zone, 'time')}
          </option>
        ))}
      </SelectField>
    </div>
  )
}
