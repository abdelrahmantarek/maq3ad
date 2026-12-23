import { Icon } from '../../../components/ui/Icon'
import { useText } from '../../../lib/prefs'
import type { PanelBookingEvent } from '../../bookings/api'
import { lookIcon, lookOf, lookStyle, stateText } from '../../bookings/look'
import type { PanelBlock } from '../api'
import type { Board } from '../model'

/** A week on a phone: seven columns do not fit, so each day is a list. */
export function WeekAgenda({
  board,
  zone,
  today,
  label,
  onBooking,
  onBlock,
  onDay,
}: {
  board: Board
  zone: string
  today: string
  label: string
  onBooking: (booking: PanelBookingEvent) => void
  onBlock: (block: PanelBlock, anchor: DOMRect) => void
  onDay: (date: string) => void
}) {
  const { t, of, join, day, count, range } = useText()
  return (
    <section aria-label={label} className="bg-surface pb-4">
      {board.columns.map((column) => (
        <div key={column.key}>
          <button
            type="button"
            onClick={() => onDay(column.date)}
            className="flex min-h-12 w-full items-center gap-2 border-y border-line bg-raised px-4 text-start"
          >
            <span className={`flex-1 font-semibold ${column.date === today ? 'text-accent-text' : ''}`}>
              {day(column.date, 'dateMedium')}
            </span>
            <span className="text-sm text-ink-2">{column.hours ? count(column.bookings, t.calendar.month.bookings) : t.calendar.closedDay}</span>
            <Icon name="forward" className="size-4 text-muted" />
          </button>
          {column.items.length > 0 && (
            <ul className="grid grid-cols-1 gap-2 px-4 py-3">
              {column.items.map((item) =>
                item.kind === 'block' ? (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={(e) => onBlock(item.block, e.currentTarget.getBoundingClientRect())}
                      className="stripes flex min-h-12 w-full items-center gap-3 rounded-lg border border-line-strong bg-raised px-3 py-1.5 text-start text-ink-2"
                    >
                      <Icon name="block" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{item.block.reason}</span>
                        <span className="text-sm">{range(item.block.startsAt, item.block.endsAt, zone)}</span>
                      </span>
                    </button>
                  </li>
                ) : (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onBooking(item.booking)}
                      aria-label={join(
                        item.booking.customer?.name ?? t.calendar.heldName,
                        of(column.resource.name),
                        range(item.booking.startsAt, item.booking.endsAt, zone),
                        stateText(item.booking, t),
                      )}
                      className="flex min-h-12 w-full items-center gap-3 rounded-lg border px-3 py-1.5 text-start"
                      style={lookStyle(lookOf(item.booking))}
                    >
                      <Icon name={lookIcon[lookOf(item.booking)]} />
                      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
                        <span className="min-w-0 flex-[1_1_8.5rem]">
                          <span className="block truncate font-semibold">
                            <bdi>{item.booking.customer?.name ?? t.calendar.heldName}</bdi>
                          </span>
                          <span className="text-sm">{range(item.booking.startsAt, item.booking.endsAt, zone)}</span>
                        </span>
                        <span className="text-sm">{stateText(item.booking, t)}</span>
                      </span>
                    </button>
                  </li>
                ),
              )}
            </ul>
          )}
        </div>
      ))}
    </section>
  )
}
