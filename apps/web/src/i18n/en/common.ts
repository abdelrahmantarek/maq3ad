import type ar from "../ar/common";

const common: typeof ar = {
  siteName: "Maq3ad",
  tagline: "Your seat at the stadium, your pitch by the hour",
  demoShort: "Demo site",
  skipToContent: "Skip to content",

  demo: {
    strip: "Demo site: clubs, matches and pitches are fictional. Nothing is sold and nothing is charged.",
    badge: "Demo",
    collapse: "Minimise the demo notice",
    expand: "Show the demo notice",
    region: "Demo notice",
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
    note: "A demo of a sports booking platform. Every name and price is made up.",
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
    offline: "You're offline. Payment is paused until you're back.",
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

  bookingStatus: {
    held: "Held for you",
    pendingPayment: "Awaiting payment",
    confirmed: "Confirmed",
    completed: "Completed",
    cancelled: "Cancelled",
    expired: "Expired",
    noShow: "No-show",
  },

  contact: {
    title: "Contact details",
    name: "Name",
    phone: "Phone number",
    demoTitle: "This demo doesn't ask for your details",
    demoNotice: "The booking is made under a sample name and phone number that the site picks, and you will see them on it. We don't keep your name or phone. Read the {privacy}.",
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
    transfer: "I agree to my data being stored on a server in {country}, outside Egypt.",
    transferRequired: "This consent is needed to complete the booking.",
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
    withFee: "{total} including service fee ({fee})",
    from: "from {total}",
    riyals: "Saudi riyals",
  },

  pay: {
    title: "Demo payment",
    explain: "This step is a demo: we never ask for card details and nothing is charged.",
    button: "Pay {total} (demo, no charge)",
    paying: "Confirming the demo payment",
    decline: "Try a declined payment",
    declinedTitle: "The demo payment was declined",
    declined: "Your booking is still held until the time runs out. You can try again.",
    failed: "The server didn't answer. Try again; it won't be processed twice.",
  },

  hold: {
    holdLabel: "Held for you, time left",
    paymentLabel: "Complete payment within",
    expiredHold: "Your hold has ended and your choice is open to everyone again.",
    expiredPayment: "Time to pay has run out. The booking was cancelled and nothing was charged.",
  },
};

export default common;
