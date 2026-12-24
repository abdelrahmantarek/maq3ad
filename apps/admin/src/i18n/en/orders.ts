import type { orders as ar } from '../ar/orders'

export const orders: typeof ar = {
  title: 'Ticket orders',
  searchLabel: 'Order or ticket number, name or phone',
  match: 'Match',
  anyMatch: 'All matches',
  status: 'Status',
  anyStatus: 'Any status',
  statuses: { pendingPayment: 'Awaiting confirmation', confirmed: 'Confirmed', cancelled: 'Cancelled', expired: 'Expired' },
  columns: { code: 'Order', customer: 'Customer', match: 'Match', seats: 'Seats', status: 'Status', total: 'Total', created: 'Created' },
  seats: { zero: 'No seats', one: '{n} seat', other: '{n} seats' },
  panel: { title: 'Order details', tickets: 'Tickets', seat: 'Block {block}, row {row}, seat {number}', kickoff: 'Kick-off', used: 'Entered {time}' },
  ticketStatus: { valid: 'Valid', used: 'Used', cancelled: 'Cancelled' },
  cancel: {
    action: 'Cancel order…',
    title: 'Cancel order',
    whole: 'The whole order is cancelled, {amount} in total. Its tickets stop working and its seats go back on sale.',
    unconfirmed: 'This order is not confirmed yet. It is cancelled and its seats go back on sale.',
    used: {
      one: '{n} ticket of this order was used to enter.',
      other: '{n} tickets of this order were used to enter.',
    },
    acknowledge: 'I know that tickets of this order were used to enter, and I want to cancel all of it.',
    reasons: ['Asked by the customer', 'Booked by mistake', 'Breaks the terms of sale'],
    submit: 'Cancel order',
    done: 'Order {code} cancelled',
  },
}
