import type { Tone } from '../../components/ui/States'
import type { PanelMatch, SalesStatus } from './api'

export const salesTone: Record<SalesStatus, Tone> = {
  scheduled: 'info',
  onSale: 'good',
  soldOut: 'accent',
  closed: 'warn',
  finished: 'plain',
  cancelled: 'bad',
}

/** The list does not carry the size of the stadium; it is what is sold, held and left together. */
export const seatCountOf = (m: PanelMatch) => m.sold + m.held + m.categories.reduce((sum, c) => sum + c.seatsLeft, 0)

export const isEditable = (m: PanelMatch) => m.salesStatus !== 'cancelled' && m.salesStatus !== 'finished'
