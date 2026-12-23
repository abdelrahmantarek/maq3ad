import type { KeyboardEvent, PointerEvent } from 'react'
import { Countdown } from '../../../components/Countdown'
import { Icon } from '../../../components/ui/Icon'
import { OwnText } from '../../../components/ui/OwnText'
import { useText } from '../../../lib/prefs'
import type { PanelBookingEvent } from '../../bookings/api'
import { lookIcon, lookOf, lookStyle, stateText } from '../../bookings/look'
import type { Placed } from '../model'

export function BookingCard({
  item,
  booking,
  zone,
  pitch,
  dimmed,
  selected,
  grabbable,
  ...events
}: {
  item: Placed
  booking: PanelBookingEvent
  zone: string
  pitch: string
  dimmed: boolean
  selected: boolean
  grabbable: boolean
  onClick: () => void
  onKeyDown: (event: KeyboardEvent) => void
  onPointerDown?: (event: PointerEvent<HTMLElement>) => void
}) {
  const { t, join, range } = useText()
  const look = lookOf(booking)
  const name = booking.customer?.name ?? (booking.status === 'held' ? t.calendar.heldName : t.customer.anonymous)
  const time = range(booking.startsAt, booking.endsAt, zone)
  const owes = booking.status === 'completed' && !booking.paid
  // One slot has room for two lines; shared or shorter cards keep the name.
  const narrow = item.lanes > 2
  return (
    <button
      type="button"
      data-item={booking.id}
      aria-label={join(name, pitch, time, stateText(booking, t), owes && t.payment.unpaid)}
      aria-pressed={selected}
      {...events}
      style={lookStyle(look)}
      className={`flex h-full w-full flex-col justify-start overflow-hidden rounded-lg border px-2 py-1 text-start leading-tight transition-[opacity,box-shadow] select-none ${
        dimmed ? 'opacity-35' : 'hover:shadow-md'
      } ${selected ? 'ring-2 ring-accent ring-offset-1 ring-offset-surface' : ''} ${grabbable ? 'cursor-grab' : ''}`}
    >
      <span className="flex w-full items-center gap-1">
        <OwnText className={`min-w-0 flex-1 text-sm font-semibold ${look === 'ended' ? 'line-through' : ''}`}>{name}</OwnText>
        {!narrow && <Icon name={owes ? 'coin' : lookIcon[look]} className="size-4" />}
      </span>
      <span className="w-full truncate text-xs">
        {booking.deadlineAt ? <Countdown until={booking.deadlineAt} template={t.calendar.remaining} /> : time}
      </span>
      {booking.slots > 1 && item.lanes === 1 && booking.note && <span className="mt-1 line-clamp-2 text-xs opacity-90">{booking.note}</span>}
    </button>
  )
}
