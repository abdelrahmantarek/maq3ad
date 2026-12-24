import type { LegalDocument } from "@/lib/legal";
import type ar from "../ar/legal";

/* Working draft: see the note at the top of the Arabic file. Both change together. */

const terms: LegalDocument = {
  title: "Terms of use",
  description: "The terms of the Maq3ad site: what it offers, how holds work, and the limits on seats and pitches.",
  intro:
    "Maq3ad is a platform for booking match seats and pitches by the hour. This page explains what you can do here, and the rules of booking.",
  sections: [
    {
      id: "service",
      title: "What this site is",
      // The one place that says so, and it stays until the service is really launched.
      text: ["The service has not launched yet: no money is collected, and a booking creates neither a contract nor a right of entry."],
    },
    {
      id: "age",
      title: "Age",
      text: [
        "Booking and registering are for people aged {minAge} or over. We ask you to confirm this before every booking and when you register.",
      ],
    },
    {
      id: "account",
      title: "Booking as a guest or with an account",
      text: [
        "You can book without an account; the booking then stays tied to this browser. If you create an account, keep your password to yourself and change it if you think someone else knows it.",
      ],
    },
    {
      id: "tickets",
      title: "Booking match seats",
      list: [
        "At most {maxSeats} seats per person for one match. Seats on hold, seats waiting to be confirmed and confirmed seats all count.",
        "Your seats are held for {holdMinutes} minutes, counted from the first one. Adding a seat or reloading the page does not extend this.",
        "Once you confirm your details you have {paymentMinutes} minutes to confirm the booking.",
        "If either period runs out, the seats go back on offer and you owe nothing.",
      ],
    },
    {
      id: "pitches",
      title: "Booking a pitch by the hour",
      list: [
        "Bookings are for consecutive hours, up to {pitchMaxHours} hours at a time, on dates within the next {pitchAheadDays} days.",
        "The slot is held for {holdMinutes} minutes, then you have {paymentMinutes} minutes to confirm the booking.",
        "You cannot have more than two bookings waiting to be confirmed at the same time.",
      ],
    },
    {
      id: "prices",
      title: "Prices",
      text: [
        "Prices are in Saudi riyals, and the price you see from the start is the total, service fee included. You see the breakdown before you confirm, and no fee is added at the last step.",
      ],
    },
    {
      id: "cancel",
      title: "Cancellations and changes",
      text: [
        "The deadlines and refunds are on the {cancellation} page. If our staff move your booking, or your match is rescheduled, you will find a notice on it in {bookings}. You can accept the new time, or cancel for a full refund, even after the cancellation deadline. If you have not chosen when the new time starts, the booking stays on it.",
      ],
    },
    {
      id: "use",
      title: "Acceptable use",
      list: [
        "Do not use automated tools to book, or to keep seats and slots from other people.",
        "Do not try to reach other people's bookings or accounts.",
        "Do not write other people's details or offensive content in the notes.",
      ],
    },
    {
      id: "changes",
      title: "Changes to these terms",
      text: [
        "Every version has a number and a date at the top of the page, and we record the number of the version you accepted. If the terms change, we ask you to accept the new version before your next booking.",
      ],
    },
    {
      id: "operator",
      title: "Who runs the site",
      text: [
        "The site is run by {operator}. For questions see the {contact} page, and for your personal data see the {privacy}.",
      ],
    },
  ],
};

const privacy: LegalDocument = {
  title: "Privacy Policy",
  description:
    "What the Maq3ad site keeps about you, why, for how long, who can see it, and how to download or delete it.",
  intro:
    "We keep only what your booking needs, for a set time. We use no tracking or advertising tools, and we do not sell or share your data.",
  sections: [
    {
      id: "controller",
      title: "Who is responsible for your data",
      text: ["{operator}. You can write to {email}."],
    },
    {
      id: "given",
      title: "When the details are given",
      text: [
        "The site may show you a ready-made name and phone number instead of asking for yours. The server then stores only those, accepts only email addresses on example.com and ignores anything written in the notes, so please don't write your real details.",
      ],
    },
    {
      id: "what",
      title: "What we keep, why, and for how long",
      table: {
        head: ["Data", "Why", "How long"],
        rows: [
          [
            "Name and phone on a booking, and the number of players and the note on a pitch booking",
            "To run the booking and reach you if something about it changes",
            "Unconfirmed booking: {unpaidContactHours} to {unpaidContactLatestHours} hours after it ends. Confirmed booking: {finishedContactDays} days after its date or its cancellation",
          ],
          ["The reason for a cancellation or change, if you write one", "To understand the change", "Same as the booking"],
          [
            "Account details: name, email, language, and phone if you add it",
            "To sign you in and know that a booking is yours",
            "Until you delete the account. If its details were given by the site, it is deleted after {inactiveAccountDays} days without activity",
          ],
          [
            "Your password, in a form that cannot be read or reversed",
            "To check that it is you when you sign in",
            "Same as the account",
          ],
          [
            "The profile of a guest who books without an account",
            "So that you still see your booking in this browser",
            "{idleGuestDays} days after the last activity if you never booked, {inactiveAccountDays} days if you did",
          ],
          [
            "Your session: when it started and when it was last used",
            "To keep you signed in between pages and visits",
            "{sessionDays} days after your last visit, or until you sign out. With an account, you sign in again {memberSessionDays} days after you signed in",
          ],
          [
            "Consents: their kind, version, language and time",
            "To prove what you agreed to",
            "They stay, and belong to no one once the account is deleted",
          ],
          [
            "Your calendar subscription link, if you create one",
            "So that a calendar app can read your dates",
            "Until you stop or renew it",
          ],
          [
            "What was booked, when and for how much",
            "Booking records and reports",
            "It stays without a name or phone once the period ends or the account is deleted",
          ],
          [
            "IP address and requested page, in the server's logs",
            "Security, finding faults and preventing abuse",
            "{serverLogDays} days",
          ],
          [
            "A log of what staff viewed or changed, with identifiers and not customers' names",
            "To know who accessed your data",
            "{staffLogMonths} months",
          ],
        ],
      },
      after: [
        "We erase what has run out once a day, so anything counted in days above may stay one day longer.",
        "Backups are kept for {backupDays} days at most, so what you delete disappears from them within that time. We do not collect your date of birth, national ID, location or any card details.",
      ],
    },
    {
      id: "who",
      title: "Who can see it",
      list: [
        "Staff who use the admin panel, as far as their work needs it. They see phone numbers partly hidden, and every time one is shown in full it is logged with the staff member's name.",
        "Whoever you give your calendar link to: they see times and places, without contact details.",
        "Google, if you press the “Google Calendar” button on a booking: it opens their site with the booking's title, time, place and code. Nothing reaches them unless you press it.",
        "Nobody else: no analytics, no advertisers, no maps or fonts loaded from other sites.",
      ],
    },
    {
      id: "where",
      title: "Where it is kept",
      text: [
        "On a server in {country}. If the server is outside Saudi Arabia and the site keeps real data, we ask for your separate consent to that when you register and before every booking.",
      ],
    },
    {
      id: "basis",
      title: "On what basis",
      list: [
        "Booking and account data: to do what you asked for.",
        "Server logs and the staff log: to protect the site and your data.",
        "News and offers: only with your consent, which is optional and separate. This version sends none.",
      ],
    },
    {
      id: "rights",
      title: "Your rights and how to use them",
      text: [
        "On {account}, whether you have an account or booked as a guest, you can do this at once, without writing to anyone:",
      ],
      list: [
        "Download a copy of everything we keep about you.",
        "Delete your data. Your upcoming bookings are cancelled, and we show you the list and the amounts before you confirm.",
        "With an account: correct your name and phone in it, and withdraw your consent to news and offers.",
      ],
      after: [
        "If you booked without an account, or want to correct the name or phone on a booking you already made, ask for it through the {contact} page. Our staff correct it on the booking itself once they have checked that it is you.",
        "If that does not work for you, or you object to a particular use, write to us through the {contact} page and we will answer within {replyDays} working days. You may also complain to the Saudi authority, SDAIA, through its National Data Governance Platform.",
      ],
    },
    {
      id: "children",
      title: "Children",
      text: [
        "The site is for people aged {minAge} or over. If we learn that we hold a child's data, we delete it.",
      ],
    },
    {
      id: "changes",
      title: "Changes to this policy",
      text: [
        "We publish each new version here with its number and date. What we keep in your browser is listed on the {cookies} page.",
      ],
    },
  ],
};

const cancellation: LegalDocument = {
  title: "Cancellation and refunds",
  description:
    "When you can cancel a match or pitch booking on the Maq3ad site, how much you get back, and how to cancel.",
  intro:
    "Cancelling in time returns the full amount, service fee included. The deadline is shown before you confirm and on every booking.",
  sections: [
    {
      id: "deadlines",
      title: "Deadlines",
      table: {
        head: ["Booking", "Cancel until", "What you get back"],
        rows: [
          ["Match tickets", "{ticketCancelHours} hours before kick-off", "The full amount with the service fee"],
          ["Pitch by the hour", "{pitchCancelHours} hours before your slot", "The full amount with the service fee"],
        ],
      },
      after: ["Times are in the time zone of the stadium or pitch, which is written next to them."],
    },
    {
      id: "how",
      title: "How to cancel",
      text: [
        "Open the booking from {bookings} and press the cancel button. You see the amount you will get back, then confirm once. You do not have to give a reason or write to anyone.",
        "Cancelling a ticket order covers all of its seats.",
      ],
    },
    {
      id: "late",
      title: "After the deadline",
      text: ["A booking cannot be cancelled after its deadline, except in these cases, which return the full amount:"],
      list: [
        "The match is cancelled: your order is cancelled and refunded automatically.",
        "The match is rescheduled: you can accept the new time or cancel.",
        "Our staff move or cancel your pitch booking.",
      ],
      after: [
        "After a change of time, the choice stays open until the new time starts. If you have not chosen by then, the booking stays on the new time.",
        "If you book after the deadline has already passed, we tell you clearly before you confirm that the booking cannot be cancelled.",
      ],
    },
    {
      id: "unpaid",
      title: "Unconfirmed bookings",
      text: [
        "They need no cancelling: they end on their own when their time runs out, and the seat or slot goes back on offer.",
      ],
    },
    {
      id: "refund",
      title: "How the refund works",
      text: [
        "The booking shows as cancelled, with the refundable amount, as soon as you cancel. What applies to collecting money is in the {terms}.",
      ],
    },
    {
      id: "delete",
      title: "If you delete your data",
      text: [
        "Your upcoming bookings are cancelled with it. Those still within their deadline are refunded in full; those past it are not. We show you the list and the amounts before you confirm.",
      ],
    },
  ],
};

const cookies: LegalDocument = {
  title: "Cookies and storage",
  description: "The cookies the Maq3ad site uses: two necessary ones, and none for tracking or advertising.",
  intro:
    "We use two cookies the site needs to work, and none for tracking or advertising. That is why you see no consent banner.",
  sections: [
    {
      id: "cookies",
      title: "Cookies",
      table: {
        head: ["Name", "What it is for", "How long"],
        rows: [
          [
            "mq_session",
            "Keeps you signed in and ties your bookings to you. It is not set while you browse, only with your first booking or sign-in",
            "{sessionDays} days after your last visit, or until you sign out. With an account, you sign in again {memberSessionDays} days after you signed in",
          ],
          [
            "mq_locale",
            "Remembers the language you chose. It is set when you switch the site's language, or change your preferred language on your account page",
            "One year",
          ],
        ],
      },
    },
    {
      id: "storage",
      title: "Temporary storage in the tab",
      text: [
        "This stays in your browser only, so that a booking carries on where it was when you reload the page. All of it is erased when you close the tab, and when you sign out or delete your data.",
      ],
      table: {
        head: ["Name", "What it is for", "How long"],
        rows: [
          [
            "mq:contact-draft",
            "The name and phone you typed before confirming a booking. Not used when the site gives the details",
            "Until you confirm the booking or close the tab",
          ],
          [
            "mq:pitch-draft",
            "The number of players and the note of a pitch booking you have not finished, with that booking's number",
            "Until you confirm the booking, give it up or close the tab",
          ],
          [
            "mq:ticket-order-request",
            "A random number for your ticket order and a short fingerprint of what is in it, so that pressing twice does not order twice",
            "Until the order goes through or you close the tab",
          ],
          [
            "mq:pending-until",
            "When the time to confirm a booking runs out, so that the reminder bar keeps its place when you reload",
            "Until you confirm, the time runs out or you close the tab",
          ],
          [
            "mq:reloaded-at",
            "When a page that could not be shown last loaded itself again, so that it does not go on doing so",
            "Until you close the tab",
          ],
        ],
      },
    },
    {
      id: "choice",
      title: "Lasting storage in the browser",
      text: ["A browsing choice that says nothing about you and is never sent to the server."],
      table: {
        head: ["Name", "What it is for", "How long"],
        rows: [["mq:city", "The city you chose at the top of the site, to show only its matches and pitches", "Until you choose all cities or clear the browser's data"]],
      },
    },
    {
      id: "control",
      title: "How to control them",
      text: [
        "You can delete them in your browser's settings at any time. Deleting mq_session signs you out, and if you are a guest without an account you will no longer see your bookings.",
      ],
    },
    {
      id: "changes",
      title: "If this changes",
      text: [
        "If we ever add a tool the site does not need to work, we will ask for your consent before turning it on, and refusing will be as easy as accepting. Everything else we keep about you is in the {privacy}.",
      ],
    },
  ],
};

const contact: LegalDocument = {
  title: "Contact",
  description: "Who runs the Maq3ad site and how to reach them about a booking or personal data.",
  intro: "You can do most things yourself right away, without waiting for an answer. For anything else, send an email.",
  sections: [
    {
      id: "self",
      title: "What you can do now",
      list: [
        "Cancel a booking or follow its date: in {bookings}.",
        "Download or delete your data, and correct your name and phone if you have an account: on {account}.",
        "Check the cancellation deadlines: on the {cancellation} page.",
      ],
    },
    {
      id: "write",
      title: "When you write to us",
      list: [
        "Give the booking code if your question is about a booking. It is at the top of the booking's page.",
        "To correct the name or phone on a booking, send its code. We check that it is you before we change anything.",
        "Do not send your password, or pictures of documents or cards. We will never ask for them.",
        "We answer requests about personal data within {replyDays} working days.",
      ],
    },
  ],
};

const legal: typeof ar = {
  updated: "Last updated: {date}",
  version: "Version {version}",
  onThisPage: "On this page",
  accountLink: "your account page",
  operator: "Run by",
  email: "Email",
  hosting: "Server country",
  writeUs: "Write to us",
  unset: "[set when the site is published]",
  terms,
  privacy,
  cancellation,
  cookies,
  contact,
};

export default legal;
