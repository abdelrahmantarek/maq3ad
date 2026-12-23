import { useRef, useState } from 'react'
import { Button, IconButton } from '../../../components/ui/Button'
import { Dialog } from '../../../components/ui/Dialog'
import { Checkbox, CompactSelect, Segmented, SelectField } from '../../../components/ui/Field'
import { Icon } from '../../../components/ui/Icon'
import { useNow } from '../../../lib/clock'
import { useText } from '../../../lib/prefs'
import { addDays, DEFAULT_ZONE, monthOf, shiftMonth, weekStart } from '../../../lib/time'
import type { Facility } from '../../pitches/api'
import type { CalendarResource } from '../api'
import type { CalendarPlace, CalendarView } from '../useCalendarUrl'
import { Legend } from './Legend'

type Props = {
  place: CalendarPlace
  today: string
  zone: string | null
  facilities: Facility[]
  pitches: Pick<CalendarResource, 'pitchId' | 'name'>[]
  /** The pitch shown when the address names none; week and phone views need one. */
  pitchId: string | null
  needsPitch: boolean
  wide: boolean
  checkedAt: number | null
  offline: boolean
  onGo: (changes: Partial<CalendarPlace>) => void
  onNew: () => void
}

export function Toolbar(props: Props) {
  const { place, today, facilities, pitches, wide, onGo, onNew } = props
  const { t, of, day } = useText()
  const [filters, setFilters] = useState(false)
  const { view, date } = place

  const step = (by: number) =>
    onGo({ date: view === 'day' ? addDays(date, by) : view === 'week' ? addDays(date, by * 7) : shiftMonth(date, by) })
  const start = weekStart(date)
  const title =
    view === 'month'
      ? day(`${monthOf(date)}-01`, 'month')
      : view === 'week'
        ? `${day(start, 'dayMonth')} – ${day(addDays(start, 6), 'dayMonth')}`
        : day(date, wide ? 'dateMedium' : 'dayMonth')
  const isNow = view === 'day' ? date === today : view === 'week' ? weekStart(today) === start : monthOf(today) === monthOf(date)

  const views = (
    <Segmented<CalendarView>
      label={t.calendar.views.label}
      value={view}
      onChange={(next) => onGo({ view: next })}
      options={(['day', 'week', 'month'] as const).map((value) => ({ value, label: t.calendar.views[value] }))}
    />
  )
  const dates = (
    <div className="flex min-w-0 items-center">
      <IconButton icon="back" label={t.calendar.previous[view]} onClick={() => step(-1)} />
      <DateTitle title={title} hint={view === 'day' && !wide ? day(date, 'weekday') : null} value={date} onPick={(next) => onGo({ date: next })} />
      <IconButton icon="forward" label={t.calendar.next[view]} onClick={() => step(1)} />
      {!isNow && (
        <Button small className="ms-1" onClick={() => onGo({ date: today })}>
          {t.calendar.today}
        </Button>
      )}
    </div>
  )

  const facilityOptions = (
    <>
      <option value="">{t.calendar.allFacilities}</option>
      {facilities.map((f) => (
        <option key={f.id} value={f.id}>
          {of(f.name)}
        </option>
      ))}
    </>
  )
  const pitchOptions = (
    <>
      {!props.needsPitch && <option value="">{t.calendar.allPitches}</option>}
      {pitches.map((p) => (
        <option key={p.pitchId} value={p.pitchId}>
          {of(p.name)}
        </option>
      ))}
    </>
  )

  if (!wide) {
    const active = Number(!!place.facility) + Number(place.ended)
    return (
      <div className="grid gap-2 border-b border-line bg-surface px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          {dates}
          <Button variant="primary" className="min-w-11 px-0" aria-label={t.calendar.newBooking} onClick={onNew}>
            <Icon name="plus" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 [&>div]:w-full">{views}</span>
          <span className="relative">
            <IconButton icon="filter" label={t.calendar.filters} onClick={() => setFilters(true)} />
            {active > 0 && <span className="absolute end-1.5 top-1.5 size-2 rounded-full bg-accent" aria-hidden="true" />}
          </span>
        </div>
        {filters && (
          <Dialog title={t.calendar.filters} onClose={() => setFilters(false)}>
            <div className="grid gap-4 pb-3">
              <SelectField
                label={t.calendar.facility}
                value={place.facility ?? ''}
                onChange={(e) => onGo({ facility: e.target.value || null, pitch: null })}
              >
                {facilityOptions}
              </SelectField>
              <Checkbox checked={place.ended} onChange={(e) => onGo({ ended: e.target.checked })}>
                {t.calendar.includeEnded}
              </Checkbox>
              <div>
                <p className="mb-2 text-sm font-medium text-ink-2">{t.calendar.legend}</p>
                <Legend />
              </div>
            </div>
          </Dialog>
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-surface px-4 py-2 xl:gap-x-4">
      {dates}
      {views}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <CompactSelect
          label={t.calendar.facility}
          className="w-32 xl:w-40"
          value={place.facility ?? ''}
          onChange={(e) => onGo({ facility: e.target.value || null, pitch: null })}
        >
          {facilityOptions}
        </CompactSelect>
        <CompactSelect
          label={t.calendar.pitch}
          className="w-32 xl:w-40"
          value={props.pitchId ?? ''}
          onChange={(e) => onGo({ pitch: e.target.value || null })}
        >
          {pitchOptions}
        </CompactSelect>
        {view !== 'month' && (
          <label className="flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm text-ink-2 hover:text-ink">
            <input
              type="checkbox"
              className="size-4 accent-(--accent)"
              checked={place.ended}
              onChange={(e) => onGo({ ended: e.target.checked })}
            />
            {t.calendar.includeEnded}
          </label>
        )}
      </div>
      <div className="ms-auto flex items-center gap-3 xl:gap-4">
        <Freshness checkedAt={props.checkedAt} offline={props.offline} zone={props.zone ?? DEFAULT_ZONE} />
        <Button variant="primary" icon="plus" onClick={onNew}>
          {t.calendar.newBooking}
        </Button>
      </div>
    </div>
  )
}

/** The date is also the date picker; the browser's own picker opens over it. */
function DateTitle({ title, hint, value, onPick }: { title: string; hint: string | null; value: string; onPick: (date: string) => void }) {
  const { t } = useText()
  const input = useRef<HTMLInputElement>(null)
  return (
    <span className="relative min-w-0">
      <button
        type="button"
        aria-label={`${t.calendar.pickDate}: ${title}`}
        onClick={() => {
          try {
            input.current?.showPicker()
          } catch {
            input.current?.focus()
          }
        }}
        className="min-h-11 rounded-lg px-1.5 text-start leading-tight hover:bg-raised"
      >
        <span className="block font-semibold whitespace-nowrap md:text-lg">{title}</span>
        {hint && <span className="block text-xs text-ink-2">{hint}</span>}
      </button>
      <input
        ref={input}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={value}
        onChange={(e) => e.target.value && onPick(e.target.value)}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px opacity-0"
      />
    </span>
  )
}

/** Whether what is on screen can be trusted right now. */
function Freshness({ checkedAt, offline, zone }: { checkedAt: number | null; offline: boolean; zone: string }) {
  const { t, fill, instant } = useText()
  const now = useNow(5000)
  if (checkedAt === null && !offline) return null
  const late = offline || (checkedAt !== null && now - checkedAt > 45_000)
  return (
    <p className={`flex items-center gap-1.5 text-sm ${late ? 'text-warn' : 'text-ink-2'}`} title={t.calendar.zone}>
      <span aria-hidden="true" className={`size-2 rounded-full ${late ? 'bg-warn' : 'bg-accent'}`} />
      <span className={late ? '' : 'max-xl:sr-only'}>
        {late ? (checkedAt ? fill(t.calendar.updated, { time: instant(checkedAt, zone, 'time') }) : t.calendar.paused) : t.calendar.live}
      </span>
    </p>
  )
}

