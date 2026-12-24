import type ar from "../ar/common";

const common: typeof ar = {
  siteName: "Maq3ad",
  tagline: "Your seat at the stadium, your pitch by the hour",
  brandLine: "Sports booking",
  description: "Book your seat at a match from the stadium map, or a pitch for your team by the hour, at a final price with the service fee included.",
  skipToContent: "Skip to content",

  city: {
    label: "City",
    all: "All cities",
    noMatchesTitle: "No matches in {city} right now",
    noPitchesTitle: "No pitches in {city} yet",
    emptyText: "Choose another city, or show them all.",
    showAll: "Show all cities",
  },

  nav: {
    main: "Main navigation",
    home: "Home",
    matches: "Matches",
    pitches: "Pitches",
    bookings: "Bookings",
    calendar: "Calendar",
    language: "العربية",
    languageShort: "ع",
    languageHint: "Switch to Arabic",
  },

  pages: {
    match: "Match details",
    seats: "Choose your seats",
    pitch: "Book a pitch",
    checkout: "Complete booking",
    booking: "Booking details",
    account: "My account",
    login: "Log in",
    register: "New account",
    password: "Password",
    verify: "Confirm e-mail",
  },

  footer: {
    label: "Site links",
    book: "Book",
    yours: "Yours",
    legal: "Terms and privacy",
    privacy: "Privacy Policy",
    terms: "Terms of use",
    cancellation: "Cancellation and refunds",
    cookies: "Cookies",
    contact: "Contact",
    note: "Match seats and pitches by the hour in one place. Every price is in Saudi riyals and includes the service fee.",
  },

  actions: {
    close: "Close",
    cancel: "Cancel",
    back: "Back",
    retry: "Try again",
    save: "Save",
    continue: "Continue",
    showAll: "Show all",
  },

  ui: {
    loading: "Loading",
    required: "required",
    optional: "optional",
    notifications: "Notifications",
    dismiss: "Dismiss",
    pagination: "Result pages",
    previous: "Previous",
    next: "Next",
    page: "Page {page}",
    pageOf: "Page {page} of {count}",
    choose: "Choose",
    search: "Search",
    noResults: "No results",
    country: "Country",
    countryHint: "Search by name or calling code",
    countrySearch: "Search for a country",
  },

  errors: {
    title: "This part didn't load",
    network: "We couldn't reach the server. Check your connection, then try again.",
    offline: "You're offline. Bookings can't be completed until you're back.",
    unexpected: "Something went wrong. Try again, and if it keeps happening come back in a while.",
    rateLimited: "Too many attempts in a short time. Wait a moment, then try again.",
    notFoundName: "Page not found",
    notFoundTitle: "This page is off the pitch",
    notFoundText: "The link is wrong, or the page no longer exists.",
    notFoundAction: "Go to the home page",
    crashTitle: "Play stopped for a moment",
    crashText: "The page failed to display. Try again; your bookings are not affected.",
  },

  time: {
    days: "days",
    hours: "hours",
    minutes: "min",
    seconds: "sec",
    fiveMinutesLeft: "Five minutes left.",
    oneMinuteLeft: "One minute left.",
    ended: "Time is up.",
  },

  code: {
    failed: "The code could not be shown. Reload the page and try again.",
  },

  share: {
    button: "Share",
    heading: "Booking confirmed",
    when: "When",
    where: "Where",
    copied: "Booking details copied.",
    save: "Save the picture",
    failed: "Sharing did not work. Press again.",
  },

  bookingStatus: {
    held: "Held for you",
    pendingPayment: "Awaiting confirmation",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
    expired: "Not completed",
    noShow: "No-show",
  },

  contact: {
    title: "Contact details",
    name: "Name",
    phone: "Phone number",
    demoTitle: "No need to write your details",
    demoNotice: "The booking is made under a name and phone number that the site picks, and you will see them on it. We don't keep your name or phone. Read the {privacy}.",
    privacy: "We use your name and phone only to manage this booking. Read the {privacy}.",
    privacyLink: "Privacy Policy",
    nameRequired: "Enter a name.",
    nameLength: "A name has 2 to 80 characters.",
    phoneRequired: "Enter a phone number.",
    phoneInvalid: "That number isn't valid. Choose the country, then write the number as it is written there.",
  },

  consent: {
    terms: "I accept the {terms} and the {cancellation}, and I confirm I am 18 or older.",
    termsLink: "Terms",
    cancellationLink: "Cancellation Policy",
    termsRequired: "Accept the terms and confirm your age to continue.",
    transfer: "I agree to my data being stored on a server in {country}, outside Saudi Arabia.",
    transferRequired: "This consent is needed to continue.",
    marketing: "Send me Maq3ad offers and news by email. I can opt out at any time.",
    outdated: "The terms have changed. Reload the page and read the new version before you continue.",
  },

  cancellation: {
    title: "Cancellation",
    tickets:
      "Cancel for a full refund of {total} until {deadline}, {zone}. After that, only if the match is cancelled or rescheduled.",
    pitch: "Cancel for a full refund of {total} until {deadline}, {zone} ({before}).",
    before: {
      one: "1 hour before your slot",
      two: "2 hours before your slot",
      few: "{n} hours before your slot",
      many: "{n} hours before your slot",
      other: "{n} hours before your slot",
    },
    closedTitle: "This booking can't be cancelled",
    closed: "The cancellation period for this date has passed. You won't be able to cancel once booked.",
  },

  price: {
    summary: "Price summary",
    subtotal: "Price",
    fees: "Service fee",
    total: "Total",
    inclusive: "service fee included",
    short: "fees included",
    withFee: "{total} including service fee ({fee})",
    from: "from {total}",
    riyals: "Saudi riyals",
  },

  confirm: {
    title: "Confirm your booking",
    explain: "Check the details and the total, then confirm. No card details are asked for.",
    button: "Confirm booking · {total}",
    busy: "Confirming the booking",
    decline: "Simulate a refusal",
    declinedTitle: "The booking was not confirmed",
    declined: "Your choice is still held for you until the time runs out. You can try again.",
    failed: "The server didn't answer. Try again; it won't be booked twice.",
  },

  hold: {
    holdLabel: "Held for you, time left",
    paymentLabel: "Confirm your booking within",
    expiredHold: "Your hold has ended and your choice is open to everyone again.",
    expiredPayment: "The time to confirm has run out. The booking was cancelled and your choice is open to everyone again.",
  },
};

export default common;
