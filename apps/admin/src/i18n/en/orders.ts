import type { orders as ar } from '../ar/orders'

export const orders: typeof ar = {
  title: 'Ticket orders',
  searchLabel: 'Order or ticket number, name or phone',
  match: 'Match',
  anyMatch: 'All matches',
  status: 'Status',
  anyStatus: 'Any status',
  statuses: { pendingPayment: 'Awaiting payment', confirmed: 'Confirmed', cancelled: 'Cancelled', expired: 'Expired' },
  columns: { code: 'Order', customer: 'Customer', match: 'Match', seats: 'Seats', status: 'Status', total: 'Total', created: 'Created' },
  seats: { zero: 'No seats', one: '{n} seat', other: '{n} seats' },
  panel: { title: 'Order details', tickets: 'Tickets', seat: 'Block {block}, row {row}, seat {number}', kickoff: 'Kick-off', used: 'Entered {time}' },
  ticketStatus: { valid: 'Valid', used: 'Used', cancelled: 'Cancelled' },
  cancel: {
    action: 'Cancel order…',
    title: 'Cancel order',
    refund: 'The customer gets {amount} back in full, service fee included, and the tickets stop working.',
    noRefund: 'This order is not paid yet, so there is nothing to refund. The seats go back on sale.',
    reasons: ['Asked by the customer', 'Booked by mistake', 'Breaks the terms of sale'],
    submit: 'Cancel and refund {amount}',
    submitFree: 'Cancel order',
    done: 'Order {code} cancelled',
  },
}
