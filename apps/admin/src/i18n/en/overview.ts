import type { overview as ar } from '../ar/overview'

export const overview: typeof ar = {
  title: 'Overview',
  tabs: { label: 'Area', pitches: 'Pitches', matches: 'Matches' },
  range: { label: 'Period', 7: '7 days', 30: '30 days', 90: '90 days' },
  rangeText: '{from} to {to}',
  date: 'Day',
  pitches: {
    bookings: 'Bookings',
    revenue: 'Paid revenue',
    occupancy: 'Occupancy',
    occupancyHint: 'Booked hours out of opening hours',
    cancelled: 'Cancelled',
    noShow: 'No-shows',
    revenueByDay: 'Revenue each day',
    bookingsByDay: 'Bookings each day',
    byPitch: 'How each pitch did',
    byHour: 'Busiest hours',
    pitch: 'Pitch',
    hour: 'Hour',
  },
  matches: {
    upcoming: 'Upcoming matches',
    ticketsSold: 'Tickets sold',
    revenue: 'Revenue, fees included',
    ticketsByDay: 'Tickets sold each day',
    revenueByDay: 'Revenue each day',
    fill: 'How full the stands are',
    match: 'Match',
    sold: 'Sold',
    empty: 'No match sold tickets in this period',
  },
}
