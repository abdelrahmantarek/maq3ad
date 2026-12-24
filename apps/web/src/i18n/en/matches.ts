import type ar from "../ar/matches";

const matches: typeof ar = {
  title: "Matches",
  heading: "Choose [your match]",
  intro: "Numbered seats. Every price is for one seat, service fee included.",
  versus: "{home} v {away}",
  roundOf: "{competition}, {round}",
  notFoundTitle: "Match not found",

  filters: {
    label: "Filter matches",
    search: "Search a team, stadium or city",
    clearSearch: "Clear the search",
    open: "Filter by team and month",
    chosen: "{label} ({n})",
    remove: "Remove: {name}",
    team: "Team",
    allTeams: "All teams",
    competition: "Competition",
    month: "Month",
    allMonths: "All months",
    all: "All",
    clear: "Show all",
    reset: "Clear these",
    show: {
      zero: "No matches",
      one: "Show {n} match",
      two: "Show {n} matches",
      few: "Show {n} matches",
      many: "Show {n} matches",
      other: "Show {n} matches",
    },
    onDay: "Matches on {date}",
    count: {
      zero: "No matches",
      one: "{n} match",
      two: "{n} matches",
      few: "{n} matches",
      many: "{n} matches",
      other: "{n} matches",
    },
  },

  view: {
    label: "View",
    list: "List",
    calendar: "Calendar",
  },

  calendar: {
    title: "Match calendar",
    previous: "Previous month",
    next: "Next month",
    hint: "Choose a day with a match to see that day alone.",
    day: "{date}, {count}",
  },

  empty: {
    title: "No match found",
    text: "Try another team's name, or change the competition or the month.",
    showAll: "Show every match",
    noneTitle: "No upcoming matches right now",
    noneText: "Matches appear here as soon as they join the season's fixtures.",
  },

  status: {
    scheduled: "Not on sale yet",
    onSale: "On sale",
    soldOut: "Sold out",
    closed: "Sales closed",
    finished: "Finished",
    cancelled: "Cancelled",
  },
  card: { choose: "Choose your seat", details: "Details" },
  opensOn: "On sale from {date}",

  seatsLeft: {
    zero: "No seats available",
    one: "{n} seat available",
    two: "{n} seats available",
    few: "{n} seats available",
    many: "{n} seats available",
    other: "{n} seats available",
  },

  placeOf: "{stadium}, {city}",
  summary: "{match}, {date}, {place}. {round}. Choose your seat and see the view from it before you book.",

  detail: {
    kickoffIn: "Time left until kick-off",
    when: "Kick-off",
    where: "Place",
    gates: "Gates open",
    price: "Price per seat",
    inclusive: "service fee included",
    choose: "Choose your seats",
    chooseFromList: "Or choose from a list, without the 3D view",
    categories: "Seat categories",
    categoriesIntro: "The price shown is what you pay for one seat, service fee included.",
    plan: "Plan of the stadium from above. Each colour is a category; names and prices are in the list next to it.",
    rules: "Before you book",
    cancelling: "Cancelling",
    ticket: "Ticket",
    ticketText: "Issued with a QR code as soon as you confirm. Find it in your bookings and your calendar.",
    seats: "Seats",
    maxSeats: {
      one: "{n} seat per customer for this match.",
      two: "Up to {n} seats per customer for this match.",
      few: "Up to {n} seats per customer for this match.",
      many: "Up to {n} seats per customer for this match.",
      other: "Up to {n} seats per customer for this match.",
    },
    holdMinutes: {
      one: "Your seats are kept for {n} minute after you choose them.",
      two: "Your seats are kept for {n} minutes after you choose them.",
      few: "Your seats are kept for {n} minutes after you choose them.",
      many: "Your seats are kept for {n} minutes after you choose them.",
      other: "Your seats are kept for {n} minutes after you choose them.",
    },
    cancelUntil: "You can cancel for a full refund until {deadline} {zone}.",
    cancelClosed: "The time to cancel has passed for this match. Tickets bought now cannot be cancelled.",
    others: "Other matches",
    states: {
      scheduled: "Seats go on sale {date} {zone}.",
      soldOut: "Every seat for this match is taken. If a booking is cancelled, its seats return here.",
      closed: "Sales for this match are closed.",
      finished: "This match is over.",
      cancelled: "This match was called off, and every booking for it was cancelled with it.",
    },
  },

  home: {
    title: "Next match",
    show: "Show all",
    more: "Upcoming matches",
    book: "Book now",
    all: "All matches",
    details: "Match details",
  },
};

export default matches;
