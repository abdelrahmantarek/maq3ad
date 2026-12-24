import type ar from "../ar/matches";

const matches: typeof ar = {
  title: "Matches",
  intro: "Pick a match, then pick your seat from inside the stadium itself.",
  versus: "{home} v {away}",
  roundOf: "{competition}, {round}",
  notFoundTitle: "Match not found",

  filters: {
    label: "Filter matches",
    team: "Team",
    allTeams: "All teams",
    competition: "Competition",
    allCompetitions: "All competitions",
    month: "Month",
    allMonths: "All months",
    clear: "Show all",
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
    title: "No match fits these choices",
    text: "Change the team or the month, or show every upcoming match.",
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
    categories: "Categories and prices",
    categoriesIntro: "The price shown is what you pay for one seat, service fee included.",
    plan: "Plan of the stadium from above. Each colour is a category; names and prices are in the list next to it.",
    rules: "Before you book",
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
      cancelled: "This match was called off. Everyone who bought a ticket got the full amount back.",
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
