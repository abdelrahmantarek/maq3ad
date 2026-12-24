import type { CSSProperties } from 'react'
import type { IconName } from '../../components/ui/Icon'
import type { Dictionary } from '../../i18n'
import type { PanelBookingEvent } from './api'

/** How a booking is recognised on the board and in lists: colour, icon and words together. */
export type Look = 'paid' | 'unpaid' | 'held' | 'pending' | 'done' | 'absent' | 'ended'

export function lookOf(b: Pick<PanelBookingEvent, 'status' | 'paid'>): Look {
  switch (b.status) {
    case 'confirmed':
      return b.paid ? 'paid' : 'unpaid'
    case 'held':
      return 'held'
    case 'pendingPayment':
      return 'pending'
    case 'completed':
      return 'done'
    case 'noShow':
      return 'absent'
    default:
      return 'ended'
  }
}

export const lookIcon: Record<Look, IconName> = {
  paid: 'check',
  unpaid: 'coin',
  held: 'clock',
  pending: 'clock',
  done: 'check',
  absent: 'absent',
  ended: 'close',
}

/** Unfinished and ended bookings have a broken outline, so the state shows without colour too. */
export function lookStyle(look: Look): CSSProperties {
  return {
    backgroundColor: `var(--${look}-bg)`,
    borderColor: `var(--${look}-edge)`,
    color: `var(--${look}-ink)`,
    borderStyle: look === 'held' || look === 'pending' || look === 'ended' ? 'dashed' : 'solid',
  }
}

/** Who a booking is for. There is nobody yet while it is held, and nobody any more once the contact is erased. */
export function bookedBy(b: Pick<PanelBookingEvent, 'status' | 'customer'>, t: Dictionary): string {
  return b.customer?.name ?? (b.status === 'held' ? t.calendar.heldName : t.customer.anonymous)
}

export function stateText(b: Pick<PanelBookingEvent, 'status' | 'paid'>, t: Dictionary): string {
  return b.status === 'confirmed' ? t.calendar.states[b.paid ? 'paid' : 'unpaid'] : t.calendar.states[b.status]
}
