import { useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { CourtPlan } from '../../../components/ui/CourtPlan'
import { Icon } from '../../../components/ui/Icon'
import { OwnText } from '../../../components/ui/OwnText'
import { toast } from '../../../components/ui/toast'
import { useText } from '../../../lib/prefs'
import { localDate, timeText } from '../../../lib/time'
import type { PanelBookingEvent } from '../../bookings/api'
import { lookOf, lookStyle } from '../../bookings/look'
import type { PanelBlock } from '../api'
import { isMovable, minuteOn, type Board as BoardModel, type BoardColumn, type Placed } from '../model'
import { useDrag, type Drag } from '../useDrag'
import { BookingCard } from './BoardCard'

export type SlotPlace = { pitchId: string; date: string; at: number }

/** Where a booking would land, drawn while it is dragged and while the move is being confirmed. */
export type Ghost = Pick<Drag, 'booking' | 'target' | 'problem'>

type Props = {
  board: BoardModel
  zone: string
  now: number
  mode: 'day' | 'week'
  /** Another day is loading: the frame stays, nothing can be pressed. */
  loading: boolean
  /** One column without its header, for phones. */
  single: boolean
  selected: string | null
  pending: Ghost | null
  label: string
  /** Changes when the board shows other days, to bring the current hour into view. */
  place: string
  onSlot: (place: SlotPlace, anchor: DOMRect) => void
  onBooking: (booking: PanelBookingEvent) => void
  onBlock: (block: PanelBlock, anchor: DOMRect) => void
  onDrop: (drag: Drag) => void
  onMove: (booking: PanelBookingEvent) => void
  onDay: (date: string) => void
}

export function Board({
  board,
  zone,
  now,
  mode,
  loading,
  single,
  selected,
  pending,
  label,
  place,
  onSlot,
  onBooking,
  onBlock,
  onDrop,
  onMove,
  onDay,
}: Props) {
  const { t, of, fill, join, day, instant, clock, count, range } = useText()
  const root = useRef<HTMLDivElement>(null)
  const help = useId()
  const [focused, setFocused] = useState<string | null>(null)
  const today = localDate(now, zone)
  const { axis, columns } = board
  const length = axis.end - axis.start

  const { drag, begin, justDragged } = useDrag({
    board,
    zone,
    scroller: () => root.current,
    onCancel: () => toast(t.calendar.drag.cancelled),
    onDrop: (result) => {
      if (result.problem) toast(t.calendar.drag[result.problem], 'bad')
      else onDrop(result)
    },
  })
  const ghost: Ghost | null = drag ?? pending

  /** Brings an item into view below the header, which is as tall as the longest name in it. */
  function reveal(element: Element | null | undefined) {
    const scroller = root.current
    if (!scroller || !element) return
    scroller.style.scrollPaddingTop = `${scroller.querySelector<HTMLElement>('[data-head]')?.offsetHeight ?? 0}px`
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  // Open on what matters now, not on an empty morning.
  const target = useMemo(() => {
    const current = columns.find((c) => c.date === today)
    if (current) return minuteOn(today, now, zone) - 75
    const starts = columns.flatMap((c) => c.items.map((i) => i.start))
    return (starts.length > 0 ? Math.min(...starts) : axis.start) - 30
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place])
  useLayoutEffect(() => {
    const element = root.current
    const body = element?.querySelector<HTMLElement>('[data-body]')
    if (!element || !body) return
    const offset = (Math.max(0, target - axis.start) / length) * body.offsetHeight
    element.scrollTop = offset
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place])

  // The details open beside the board and make it narrower; what they are about stays in view.
  const selectedShown = columns.some((c) => c.items.some((i) => i.id === selected))
  useLayoutEffect(() => {
    if (selectedShown) reveal(root.current?.querySelector('[data-item][aria-pressed=true]'))
  }, [selected, selectedShown, place])

  const at = (minute: number): CSSProperties['top'] => `calc(${(minute - axis.start) / 60} * var(--hour))`
  const box = (item: { start: number; end: number; lane?: number; lanes?: number }): CSSProperties => ({
    top: at(item.start),
    height: `calc(${(item.end - item.start) / 60} * var(--hour) - 2px)`,
    insetInlineStart: `calc(${((item.lane ?? 0) / (item.lanes ?? 1)) * 100}% + 2px)`,
    width: `calc(${100 / (item.lanes ?? 1)}% - 4px)`,
  })

  function navigate(event: KeyboardEvent) {
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight'
    if (!horizontal && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    const from = (event.target as HTMLElement).closest<HTMLElement>('[data-nav]')
    if (!from || !root.current) return
    event.preventDefault()
    const stops = [...root.current.querySelectorAll<HTMLElement>('[data-nav]')].map((element) => ({
      element,
      column: Number(element.dataset.nav),
      start: Number(element.dataset.start),
    }))
    const here = { column: Number(from.dataset.nav), start: Number(from.dataset.start) }
    let next: (typeof stops)[number] | undefined
    if (horizontal) {
      const rtl = document.documentElement.dir === 'rtl'
      const step = (event.key === 'ArrowRight') === rtl ? -1 : 1
      for (let column = here.column + step; column >= 0 && column < columns.length && !next; column += step) {
        next = stops
          .filter((s) => s.column === column)
          .sort((a, b) => Math.abs(a.start - here.start) - Math.abs(b.start - here.start))[0]
      }
    } else {
      const same = stops.filter((s) => s.column === here.column).sort((a, b) => a.start - b.start)
      next = same[same.findIndex((s) => s.element === from) + (event.key === 'ArrowDown' ? 1 : -1)]
    }
    next?.element.focus()
    reveal(next?.element)
  }

  /** One stop in the tab order for the whole board; the arrows do the rest. */
  const stops = columns.flatMap((c) => [
    ...c.items.map((i) => ({ id: i.id, start: i.start })),
    ...c.slots.filter((s) => s.state === 'free').map((s) => ({ id: `${c.key}|${s.start}`, start: s.start })),
  ])
  const entry = stops.some((s) => s.id === focused) ? focused : (stops[0]?.id ?? null)
  const nav = (id: string, column: number, start: number) => ({
    'data-nav': column,
    'data-start': start,
    tabIndex: id === entry ? 0 : -1,
    onFocus: () => setFocused(id),
  })

  function item(placed: Placed, column: BoardColumn, index: number) {
    if (placed.kind === 'block') {
      const { block } = placed
      return (
        <div key={placed.id} className="absolute" style={box(placed)}>
          <button
            type="button"
            {...nav(placed.id, index, placed.start)}
            aria-label={join(t.calendar.states.block, of(column.resource.name), range(block.startsAt, block.endsAt, zone), block.reason)}
            onClick={(e) => onBlock(block, e.currentTarget.getBoundingClientRect())}
            className="stripes flex h-full w-full flex-col overflow-hidden rounded-lg border border-line-strong bg-raised px-2 py-1 text-start leading-tight text-ink-2"
          >
            <span className="flex w-full items-center gap-1 text-sm font-semibold">
              <OwnText className="min-w-0 flex-1">{block.reason}</OwnText>
              <Icon name="block" className="size-4" />
            </span>
            <span className="w-full truncate text-xs">{range(block.startsAt, block.endsAt, zone)}</span>
          </button>
        </div>
      )
    }
    const { booking } = placed
    const movable = isMovable(booking, now) && !loading
    const open = () => {
      if (!justDragged.current) onBooking(booking)
    }
    return (
      <div key={placed.id} className="absolute" style={box(placed)}>
        <BookingCard
          {...nav(placed.id, index, placed.start)}
          item={placed}
          booking={booking}
          zone={zone}
          pitch={of(column.resource.name)}
          dimmed={ghost?.booking.id === booking.id}
          selected={selected === booking.id}
          grabbable={movable}
          onClick={open}
          onPointerDown={movable ? (e) => begin(e, booking, column.key) : undefined}
          onKeyDown={(e) => {
            // The physical key, so it works with an Arabic layout too.
            if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && !e.altKey && movable) {
              e.preventDefault()
              onMove(booking)
            }
          }}
        />
      </div>
    )
  }

  const hours = Array.from({ length: length / 60 }, (_, i) => axis.start + i * 60)
  const line = columns.some((c) => c.date === today) ? minuteOn(today, now, zone) : null
  const lineShown = line !== null && line >= axis.start && line <= axis.end

  return (
    <section
      aria-label={label}
      aria-describedby={help}
      aria-busy={loading}
      ref={root}
      onKeyDown={navigate}
      className={`min-h-0 flex-1 overflow-auto overscroll-contain bg-surface ${single ? '' : 'scroll-ps-15'}`}
    >
      <p id={help} className="sr-only">
        {t.calendar.gridHelp}
      </p>
      <p className="sr-only" aria-live="assertive">
        {drag &&
          (drag.problem
            ? t.calendar.drag[drag.problem]
            : fill(t.calendar.drag.moving, {
                name: drag.booking.customer?.name ?? drag.booking.code,
                pitch: of(columns.find((c) => c.key === drag.target.column)?.resource.name ?? { ar: '', en: '' }),
                time: instant(drag.target.at, zone, 'time'),
              }))}
      </p>
      <div
        className="grid min-w-fit"
        style={{
          gridTemplateColumns: single
            ? '3.25rem minmax(0,1fr)'
            : `3.75rem repeat(${columns.length}, minmax(${mode === 'day' ? 9 : 8}rem, 24rem))`,
        }}
      >
        {!single && (
          <>
            <div data-head className="sticky start-0 top-0 z-[6] border-b border-line bg-surface" />
            {columns.map((column) => (
              <div key={column.key} className="sticky top-0 z-[5] border-s border-b border-line bg-surface">
                {mode === 'day' ? (
                  <PitchHead column={column} bookings={count(column.bookings, t.calendar.month.bookings)} />
                ) : (
                  <button
                    type="button"
                    onClick={() => onDay(column.date)}
                    className="grid min-h-14 w-full content-center px-3 py-1.5 text-start hover:bg-raised"
                  >
                    <span className={`flex items-center gap-1.5 font-semibold ${column.date === today ? 'text-accent-text' : ''}`}>
                      {day(column.date, 'weekday')}
                      {column.date === today && <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />}
                    </span>
                    <span className="flex flex-wrap gap-x-2.5 text-sm text-ink-2">
                      <span>{day(column.date, 'dayMonth')}</span>
                      <span>{count(column.bookings, t.calendar.month.bookings)}</span>
                    </span>
                  </button>
                )}
              </div>
            ))}
          </>
        )}

        <div
          data-body
          className="sticky start-0 z-[4] bg-surface"
          style={{ height: `calc(${length / 60} * var(--hour))` }}
          aria-hidden="true"
        >
          {hours.map((minute, i) => (
            <span
              key={minute}
              className={`absolute end-2 text-xs whitespace-nowrap text-muted ${i === 0 ? 'translate-y-1' : '-translate-y-1/2'}`}
              style={{ top: at(minute) }}
            >
              {clock(minute, 'hour')}
            </span>
          ))}
          {lineShown && line !== null && (
            <span
              className="absolute end-1 z-[1] -translate-y-1/2 rounded bg-(--now) px-1 text-xs font-semibold text-surface tabular"
              style={{ top: at(line) }}
            >
              {instant(now, zone, 'time').replace(/\s\S+$/, '')}
            </span>
          )}
        </div>

        {columns.map((column, index) => (
          <div
            key={column.key}
            role="group"
            aria-label={mode === 'day' ? of(column.resource.name) : day(column.date, 'dateMedium')}
            data-column={column.key}
            className={`relative border-s border-line ${column.date === today && mode === 'week' ? 'bg-accent-soft/25' : ''}`}
            style={{
              height: `calc(${length / 60} * var(--hour))`,
              backgroundImage: 'linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px)',
              backgroundSize: '100% var(--hour)',
            }}
          >
            <Closed column={column} axis={axis} at={at} />
            {/* Under the cards, so it never runs through a name or a time. */}
            {lineShown && line !== null && (mode === 'day' || column.date === today) && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 h-0.5 bg-(--now)" style={{ top: at(line) }} />
            )}
            {!loading &&
              column.resource.active &&
              column.slots.map((slot) =>
                slot.state !== 'free' ? null : (
                  <button
                    key={slot.start}
                    type="button"
                    {...nav(`${column.key}|${slot.start}`, index, slot.start)}
                    data-slot={timeText(slot.start)}
                    aria-label={fill(t.calendar.freeSlot, {
                      pitch: of(column.resource.name),
                      time: instant(slot.at, zone, mode === 'day' ? 'time' : 'dateTime'),
                    })}
                    onClick={(e) =>
                      onSlot({ pitchId: column.resource.pitchId, date: column.date, at: slot.at }, e.currentTarget.getBoundingClientRect())
                    }
                    className="group absolute flex items-center justify-center rounded-lg text-accent-text hover:bg-accent-soft focus-visible:bg-accent-soft"
                    style={box({ start: slot.start, end: slot.start + column.resource.slotMinutes })}
                  >
                    <Icon name="plus" className="size-5 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  </button>
                ),
              )}
            {!loading && column.items.map((placed) => item(placed, column, index))}
            {ghost && ghost.target.column === column.key && (
              <div
                className="pointer-events-none absolute z-[3]"
                style={box({ start: ghost.target.start, end: ghost.target.start + ghost.booking.slots * column.resource.slotMinutes })}
              >
                <div
                  data-ghost={ghost.problem ?? 'ok'}
                  className={`flex h-full flex-col overflow-hidden rounded-lg border-2 px-2 py-1 leading-tight shadow-float ${
                    ghost.problem ? 'border-dashed border-bad bg-bad-soft text-bad' : ''
                  }`}
                  style={ghost.problem ? undefined : { ...lookStyle(lookOf(ghost.booking)), borderColor: 'var(--accent)' }}
                >
                  <span className="truncate text-sm font-semibold">
                    <bdi>{ghost.problem ? t.calendar.drag[ghost.problem] : (ghost.booking.customer?.name ?? ghost.booking.code)}</bdi>
                  </span>
                  <span className="text-xs">{instant(ghost.target.at, zone, 'time')}</span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

function PitchHead({ column, bookings }: { column: BoardColumn; bookings: string }) {
  const { t, of } = useText()
  const { resource } = column
  const facility = of(resource.facility)
  return (
    <div className="flex min-h-14 items-center gap-2 px-2 py-1.5">
      <CourtPlan sport={resource.sport} className="h-6 w-9.5" />
      <div className="min-w-0 leading-tight">
        <p className="text-sm leading-snug font-semibold break-words">
          {of(resource.name)}
        </p>
        <p className="text-xs break-words text-ink-2">
          {!resource.active ? t.calendar.inactive : facility !== of(resource.name) ? facility : bookings}
        </p>
      </div>
    </div>
  )
}

/** Hours nobody can book: before opening, after closing, days off and pitches that are switched off. */
function Closed({ column, axis, at }: { column: BoardColumn; axis: { start: number; end: number }; at: (minute: number) => CSSProperties['top'] }) {
  const { t } = useText()
  const { hours, resource } = column
  const spans =
    !resource.active || !hours
      ? [axis]
      : [
          { start: axis.start, end: Math.max(axis.start, hours.start) },
          { start: Math.min(axis.end, hours.end), end: axis.end },
        ].filter((s) => s.end > s.start)
  return spans.map((span) => (
    <div
      key={span.start}
      className="hatch absolute inset-x-0 flex items-start justify-center overflow-hidden bg-sunken/70 pt-1.5 text-xs text-muted"
      style={{ top: at(span.start), height: `calc(${(span.end - span.start) / 60} * var(--hour))` }}
    >
      {resource.active ? (hours ? t.calendar.closed : t.calendar.closedDay) : t.calendar.inactive}
    </div>
  ))
}
