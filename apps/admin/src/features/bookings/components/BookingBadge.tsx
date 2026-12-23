import { Icon } from '../../../components/ui/Icon'
import { useText } from '../../../lib/prefs'
import type { PanelBookingEvent } from '../api'
import { lookIcon, lookOf, lookStyle, stateText } from '../look'

export function BookingBadge({ booking }: { booking: Pick<PanelBookingEvent, 'status' | 'paid'> }) {
  const { t } = useText()
  const look = lookOf(booking)
  return (
    <span className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-sm font-medium whitespace-nowrap" style={lookStyle(look)}>
      <Icon name={lookIcon[look]} className="size-4" />
      {stateText(booking, t)}
    </span>
  )
}
