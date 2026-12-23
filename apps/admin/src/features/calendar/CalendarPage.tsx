import { useMemo, useState } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Button } from '../../components/ui/Button'
import { Menu } from '../../components/ui/Menu'
import { Empty, LoadError, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { useNow } from '../../lib/clock'
import { useText, useTitle } from '../../lib/prefs'
import { addDays, DEFAULT_ZONE, localDate, monthOf, weekStart } from '../../lib/time'
import { useAction } from '../../lib/useAction'
import { useWide } from '../../lib/useMedia'
import { useQuery } from '../../lib/useQuery'
import { BookingPanel } from '../bookings/components/BookingPanel'
import { MoveDialog } from '../bookings/components/MoveDialog'
import { NewBookingDialog } from '../bookings/components/NewBookingDialog'
import type { PanelBooking, PanelBookingEvent } from '../bookings/api'
import { usePitches } from '../pitches/usePitches'
import { calendarApi, type PanelBlock } from './api'
import { BlockDialog } from './components/BlockDialog'
import { Board, type Ghost, type SlotPlace } from './components/Board'
import { Legend } from './components/Legend'
import { MonthView } from './components/MonthView'
import { PitchSwitcher } from './components/PitchSwitcher'
import { Toolbar } from './components/Toolbar'
import { WeekAgenda } from './components/WeekAgenda'
import { buildBoard, columnKey } from './model'
import { useCalendar } from './useCalendar'
import { useCalendarUrl } from './useCalendarUrl'

type Open =
  | { kind: 'slot'; place: SlotPlace; anchor: DOMRect }
  | { kind: 'block'; block: PanelBlock; anchor: DOMRect }
  | { kind: 'new'; pitchId: string; date: string; at: number | null }
  | { kind: 'blockTime'; place: SlotPlace }
  | { kind: 'move'; booking: PanelBookingEvent; ghost: Ghost | null }
  | { kind: 'unblock'; block: PanelBlock }

export default function CalendarPage() {
  const { t, of, fill, join, day, instant, range, count } = useText()
  useTitle(t.calendar.title)
  const wide = useWide()
  const now = useNow(20_000)
  const { place, go } = useCalendarUrl()
  const [open, setOpen] = useState<Open | null>(null)

  const facilities = useQuery('facilities', (signal) => calendarApi.facilities(signal))
  const pitches = usePitches()
  const inFacility = useMemo(
    () => (pitches.data ?? []).filter((p) => !place.facility || p.facility.id === place.facility),
    [pitches.data, place.facility],
  )
  // A week shows one pitch, and so does everything but the month on a phone.
  const needsPitch = place.view === 'week' || (place.view === 'day' && !wide)
  const chosen = inFacility.find((p) => p.id === place.pitch)?.id ?? null
  const pitchId = chosen ?? (needsPitch ? (inFacility[0]?.id ?? null) : null)

  const start = place.view === 'week' ? weekStart(place.date) : place.date
  const waiting = place.view === 'week' && !pitchId
  const calendar = useCalendar(
    place.view === 'month' || waiting
      ? null
      : {
          from: start,
          days: place.view === 'week' ? 7 : 1,
          facilityId: place.facility,
          // A day is loaded whole, so switching between pitches is immediate.
          pitchId: place.view === 'week' ? pitchId : null,
          includeEnded: place.ended,
        },
  )

  const zone = calendar.frame?.timeZone ?? DEFAULT_ZONE
  const today = localDate(now, zone)
  const { frame, data } = calendar
  const board = useMemo(() => {
    if (!frame) return null
    const dates = Array.from({ length: place.view === 'week' ? 7 : 1 }, (_, i) => addDays(start, i))
    if (data) return buildBoard(data, dates, now, pitchId)
    // Another day is on its way: same columns and hours, nothing in them yet.
    const from = frame.from
    const resources = frame.resources.map((r) => ({
      ...r,
      hours: dates.map((date, i) => ({ ...(r.hours[i % r.hours.length] ?? { opens: null, closes: null }), date })),
    }))
    return buildBoard({ ...frame, from, resources, events: [], blocks: [] }, dates, now, pitchId)
  }, [frame, data, now, start, place.view, pitchId])

  const selected = place.booking
  const onBoard = data?.events.find((e) => e.id === selected)
  const close = () => setOpen(null)
  const changed = () => calendar.refresh()
  const openBooking = (booking: Pick<PanelBookingEvent, 'id'>) => go({ booking: booking.id }, { replace: true })
  const openDay = (date: string) => go({ view: 'day', date, booking: null })
  const startNew = () => setOpen({ kind: 'new', pitchId: pitchId ?? '', date: place.date < today ? today : place.date, at: null })
  const created = (booking: PanelBooking) => {
    close()
    changed()
    // Show the new booking where it landed.
    const date = localDate(Date.parse(booking.startsAt), booking.timeZone)
    go({ booking: booking.id, ...(date === place.date ? {} : { date }), ...(needsPitch ? { pitch: booking.pitchId } : {}) }, { replace: true })
  }

  const unblock = useAction((id: string) => calendarApi.removeBlock(id).then(() => true))

  const label =
    place.view === 'week'
      ? fill(t.calendar.grid, { date: `${day(start, 'dayMonth')} – ${day(addDays(start, 6), 'dayMonth')}` })
      : fill(t.calendar.grid, { date: day(place.date, 'dateMedium') })
  const nameOf = (id: string) => {
    const pitch = pitches.data?.find((p) => p.id === id)
    return pitch ? of(pitch.name) : ''
  }
  const single = !wide && place.view === 'day'
  /** The board fills the screen and scrolls by itself; lists and the month scroll with the page. */
  const filled = place.view === 'day' || (place.view === 'week' && wide)

  return (
    <div className={`flex flex-col ${
        filled ? 'h-[calc(100dvh-7rem-env(safe-area-inset-bottom))] min-h-96 md:h-[calc(100dvh-3.5rem)]' : 'flex-1'
      }`}>
      <h1 className="sr-only">{t.calendar.title}</h1>
      <Toolbar
        place={place}
        today={today}
        zone={zone}
        facilities={facilities.data ?? []}
        pitches={inFacility.map((p) => ({ pitchId: p.id, name: p.name }))}
        pitchId={needsPitch ? pitchId : chosen}
        needsPitch={place.view === 'week'}
        wide={wide}
        checkedAt={calendar.checkedAt}
        offline={calendar.error !== null}
        onGo={(changes) => go({ booking: null, ...changes })}
        onNew={startNew}
      />

      {place.view !== 'month' && calendar.error !== null && frame && (
        <p role="status" className="border-b border-line bg-warn-soft px-4 py-2 text-sm text-warn">
          {t.states.offline}{' '}
          <button type="button" className="min-h-6 font-semibold underline underline-offset-4" onClick={calendar.refresh}>
            {t.actions.retry}
          </button>
        </p>
      )}

      {place.view === 'month' && (
        <MonthView
          month={monthOf(place.date)}
          facilityId={place.facility}
          pitchId={chosen}
          today={today}
          wide={wide}
          onDay={openDay}
        />
      )}

      {place.view !== 'month' && !board && calendar.error === null && !pitches.error && (
        <div className="p-4">
          <SkeletonRows rows={10} />
        </div>
      )}
      {place.view !== 'month' && !board && (calendar.error !== null || pitches.error !== null) && (
        <LoadError
          error={calendar.error ?? pitches.error}
          onRetry={() => {
            pitches.reload()
            calendar.refresh()
          }}
        />
      )}

      {place.view !== 'month' && board && (
        <div
          className={`relative flex min-h-0 flex-1 flex-col ${selected && wide ? 'xl:pe-(--side-panel)' : ''}`}
        >
          {!data && <div aria-hidden="true" className="progress-line absolute inset-x-0 top-0 z-[8] h-0.5 overflow-hidden" />}
          {!wide && (
            <PitchSwitcher
              pitches={inFacility}
              value={pitchId}
              onChange={(pitch) => go({ pitch, booking: null }, { replace: true })}
            />
          )}
          {board.night.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 border-b border-line bg-info-soft px-4 py-1.5 text-sm text-info">
              {count(board.night.length, t.calendar.nightNote)}
              <button type="button" className="min-h-9 font-semibold underline underline-offset-4" onClick={() => openDay(addDays(place.date, -1))}>
                {t.calendar.nightLink}
              </button>
            </p>
          )}
          {board.columns.length === 0 ? (
            <Empty
              icon="pitch"
              title={t.calendar.noPitches}
              action={<Button onClick={() => go({ facility: null, pitch: null })}>{t.actions.clear}</Button>}
            />
          ) : place.view === 'week' && !wide ? (
            <WeekAgenda
              board={board}
              zone={zone}
              today={today}
              label={label}
              onBooking={openBooking}
              onBlock={(block, anchor) => setOpen({ kind: 'block', block, anchor })}
              onDay={openDay}
            />
          ) : (
            <Board
              board={board}
              zone={zone}
              now={now}
              mode={place.view === 'week' ? 'week' : 'day'}
              loading={!data}
              single={single}
              selected={selected}
              pending={open?.kind === 'move' ? open.ghost : null}
              label={label}
              place={`${place.view}|${start}`}
              onSlot={(slot, anchor) => setOpen({ kind: 'slot', place: slot, anchor })}
              onBooking={openBooking}
              onBlock={(block, anchor) => setOpen({ kind: 'block', block, anchor })}
              onDrop={({ booking, target, problem }) => setOpen({ kind: 'move', booking, ghost: { booking, target, problem } })}
              onMove={(booking) => setOpen({ kind: 'move', booking, ghost: null })}
              onDay={openDay}
            />
          )}
          {wide && <Legend className="border-t border-line bg-surface px-4 py-2" />}
        </div>
      )}

      {selected && (
        <BookingPanel
          key={selected}
          id={selected}
          version={onBoard?.version}
          inCalendar
          onClose={() => go({ booking: null }, { replace: true })}
          onChanged={changed}
        />
      )}

      {open?.kind === 'slot' && (
        <Menu
          anchor={open.anchor}
          label={t.calendar.slotMenu.title}
          header={
            <>
              <span className="block font-semibold text-ink">{nameOf(open.place.pitchId)}</span>
              <span className="text-ink-2">{instant(open.place.at, zone, 'dateTime')}</span>
            </>
          }
          items={[
            {
              label: t.calendar.slotMenu.book,
              icon: 'plus',
              onSelect: () => setOpen({ kind: 'new', ...open.place }),
            },
            {
              label: t.calendar.slotMenu.block,
              icon: 'block',
              onSelect: () => setOpen({ kind: 'blockTime', place: open.place }),
            },
          ]}
          onClose={close}
        />
      )}
      {open?.kind === 'block' && (
        <Menu
          anchor={open.anchor}
          label={t.calendar.block.details}
          header={
            <>
              <span className="block font-semibold text-ink">{open.block.reason}</span>
              <span className="block text-ink-2">
                {join(nameOf(open.block.pitchId), range(open.block.startsAt, open.block.endsAt, zone))}
              </span>
              <span className="text-ink-2">{fill(t.calendar.block.by, { name: open.block.createdBy })}</span>
            </>
          }
          items={[
            {
              label: t.calendar.block.remove,
              icon: 'trash',
              danger: true,
              onSelect: () => setOpen({ kind: 'unblock', block: open.block }),
            },
          ]}
          onClose={close}
        />
      )}
      {open?.kind === 'new' && (
        <NewBookingDialog
          initial={{ pitchId: open.pitchId, date: open.date, at: open.at }}
          onClose={close}
          onDone={created}
          onRejected={changed}
        />
      )}
      {open?.kind === 'blockTime' &&
        (() => {
          const column = board?.columns.find((c) => c.key === columnKey(open.place.pitchId, open.place.date))
          return (
            column && (
              <BlockDialog
                column={column}
                at={open.place.at}
                zone={zone}
                onClose={close}
                onRejected={changed}
                onDone={() => {
                  close()
                  changed()
                }}
              />
            )
          )
        })()}
      {open?.kind === 'move' && (
        <MoveDialog
          booking={open.booking}
          target={open.ghost ? { pitchId: open.ghost.target.pitchId, at: open.ghost.target.at } : undefined}
          zone={zone}
          onClose={close}
          onRejected={changed}
          onMoved={() => {
            close()
            changed()
          }}
        />
      )}
      {open?.kind === 'unblock' && (
        <ConfirmDialog
          title={t.calendar.block.remove}
          text={join(open.block.reason, nameOf(open.block.pitchId), range(open.block.startsAt, open.block.endsAt, zone))}
          submit={t.calendar.block.remove}
          busy={unblock.busy}
          error={unblock.error}
          onClose={() => {
            unblock.reset()
            close()
          }}
          onSubmit={async () => {
            const done = await unblock.start(open.block.id)
            changed()
            if (!done) return
            toast(t.calendar.block.removed)
            close()
          }}
        />
      )}
    </div>
  )
}
