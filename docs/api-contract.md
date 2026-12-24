# API contract (v1)

The single source of truth for what the server exposes and what the clients expect.
Server and clients are built against this file in parallel; when one side needs a change,
the file is changed first. Types are written in TypeScript notation.

## 1. Conventions

- Base paths: `/api/app/v1` (customers: the website today, a mobile app later),
  `/api/panel/v1` (staff). `GET /api/health` is liveness, `GET /api/health/ready` checks the
  database. Paths below are relative to their base.
- JSON, `camelCase` properties, enums as `camelCase` strings, no envelope: an endpoint returns
  the object itself. `null` is sent explicitly; properties are never omitted.
- Instants are ISO-8601 UTC with `Z` (`2027-01-22T18:00:00Z`). Calendar dates are
  `YYYY-MM-DD` and wall-clock times `HH:mm`, both meant in the time zone of the place
  (`timeZone`, an IANA id). The server is the clock: every response that carries a deadline
  also carries `serverTime`, and clients count down against it, not against the device clock.
- Money is an integer in the smallest currency unit (`…Minor`, halalas) plus `currency`
  (`"SAR"`). No decimals anywhere. The server computes every price; a client never sets one
  and never adds prices up. Wherever a price is shown to a customer the figure to show is the
  **total** (`totalMinor` = price + service fee); the split is secondary detail. The one amount a
  client sends is the total the customer agreed to when ordering seats (section 3): the server
  compares it with its own and refuses when they differ, it never charges it.
- Ids are UUID strings. Human references use the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`:
  ticket orders `MQ-XXXX-XXXX`, pitch bookings `ML-XXXX-XXXX`, tickets `TK-XXXX-XXXX`.
- Catalogue text is `Localized = { ar: string; en: string }`; the client picks.
- Lists: `Paged<T> = { items: T[]; total: number; page: number; pageSize: number }`,
  `page` starts at 1, `pageSize` defaults to 20 and is capped at 100.
- Rows of another customer answer `404`, never `403`.
- Phone numbers are stored and answered in E.164. Every field and search that takes one also
  takes `00` in place of `+`, spaces and dashes, Arabic digits, and a mobile number written
  locally: Saudi `05XXXXXXXX` (→ `+9665XXXXXXXX`) and Egyptian `01XXXXXXXXX` (→ `+201XXXXXXXXX`).
  Any other number needs its country code. What cannot be read as a phone number is the field
  error `invalid_phone`.
- Personal data never travels in a URL: searches by name, phone or e-mail are `POST` bodies.

### Errors

Every failure is `application/problem+json`:

```ts
type Problem = {
  status: number;
  code: string;                       // stable, snake_case; clients branch on this only
  message: string;                    // localized by Accept-Language (ar default, en)
  params?: Record<string, unknown>;   // machine-readable details, e.g. { seats: [12, 13] }
  errors?: { field: string; code: string; message: string }[];   // validation only
  traceId: string;
};
```

General codes: `validation_failed` 400, `client_header_required` 400, `unauthenticated` 401,
`forbidden` 403, `cross_site_blocked` 403, `not_found` 404, `version_conflict` 409,
`request_mismatch` 409 (same `requestId`, different payload), `rate_limited` 429 (with
`Retry-After`).

### Sessions and request rules

- The session is an `HttpOnly`, `SameSite=Lax` cookie (`Secure` outside development):
  `mq_session` for customers, `mq_panel` for staff. Nothing is kept in `localStorage`.
  Opening a page never creates a session; `POST /auth/guest` does, right before the first
  action that needs one. A customer session lasts 30 days from its last use; members sign in
  again 180 days after they signed in, however often they come back.
- Every `POST`, `PUT`, `PATCH`, `DELETE` must carry the header `X-Maq3ad-Client` (any
  non-empty value such as `web/1`) and must not come from another site (`Origin` /
  `Sec-Fetch-Site` are checked). Otherwise `client_header_required` / `cross_site_blocked`.
- Texts are one line without control characters or characters that override the reading
  direction; notes and the reasons staff write may contain `\n`. Anything else is
  `validation_failed` with the code `invalid` for that field.
- Idempotency: calls that create, pay or cancel take `requestId` (8–64 chars of
  `[A-Za-z0-9_-]`, generated once per user intent). Repeating a call with the same
  `requestId` returns the first result. Double clicks and retries after a lost response are
  therefore safe.
- Optimistic concurrency: mutable resources expose `version: number`; updates send it back
  and get `version_conflict` when it is stale.
- Polling: `GET /matches/{id}/seats` and the panel's `GET /calendar` answer with an `ETag`
  and honour `If-None-Match` (`304`). There are no web sockets; a client refetches after its
  own writes and polls while the screen is open (seats every 8 s, calendar every 15 s).

### Demo mode and consent

`GET /auth/session` tells every client how the deployment is configured:

```ts
type SessionInfo = {
  user: User | null;
  demo: boolean;
  legal: { termsVersion: string; dataCountry: string;      // ISO 3166-1 alpha-2
           transferConsentRequired: boolean };
  serverTime: string;
};
type Acceptance = { terms: true; termsVersion: string; dataTransfer?: boolean };
```

- **Demo mode** (`demo: true`, the default outside development) guarantees that no real
  personal data is stored. The server then: accepts only e-mail addresses on the reserved
  domains `example.com`, `example.org`, `example.net` and `*.test` (`demo_email_only` 422);
  replaces every customer-supplied name and phone (profile, booking contact, manual staff
  bookings) with generated ones ("Guest", a number from a range nobody has); discards free text written by customers (`note`, `reason`).
  Clients show a "sample details" notice, prefill and lock those fields, and still send them.
- **Consent.** Registration and both checkouts carry `acceptance`. One unticked checkbox
  covers the terms, the cancellation policy and being 18 or older; the server stores each
  consent with the version, language and time, and never edits those rows. A stale
  `termsVersion` answers `terms_outdated` 409 (`params.current`). When
  `transferConsentRequired` is true, `acceptance.dataTransfer` must be `true`
  (`transfer_consent_required` 422). Marketing consent is separate, never pre-ticked, never
  required, and can be withdrawn with one `PATCH /me`.

## 2. Customers: accounts (`/api/app/v1`)

```ts
type User = {
  id: string;
  kind: 'guest' | 'member';
  name: string | null;
  email: string | null;
  emailVerified: boolean;
  phone: string | null;          // E.164
  locale: 'ar' | 'en';
  marketingConsent: boolean;
  createdAt: string;
};
type Contact = { name: string; phone: string };
```

| Method and path | Body | Result |
|---|---|---|
| `GET /auth/session` | – | `SessionInfo` |
| `POST /auth/guest` | – | `{ user: User }`; creates a guest when there is no session, else returns the current user |
| `POST /auth/register` | `{ name, email, password, phone?, locale, acceptance, marketingConsent?: boolean }` | `{ user: User }`; a guest session is upgraded in place and keeps its bookings |
| `POST /auth/login` | `{ email, password }` | `{ user: User }`; bookings of the current guest session move to the member |
| `POST /auth/logout` | – | `204` |
| `POST /auth/password/forgot` | `{ email }` | `202` always |
| `POST /auth/password/reset` | `{ userId, token, newPassword }` | `204`; every session and the calendar link are revoked |
| `POST /auth/email/verify` | `{ userId, token }` | `204` |
| `POST /auth/email/resend` | – | `202` |
| `PATCH /me` | `{ name?, phone?, locale?, marketingConsent? }` | `{ user: User }` |
| `POST /me/password` | `{ currentPassword, newPassword }` | `204` with a new session cookie; other sessions and the calendar link are revoked |
| `GET /me/export` | – | a JSON download with everything stored about the user, consents included |
| `GET /me/deletion-preview` | – | `{ items: { kind: 'match' \| 'pitch'; id; code; title: Localized; startsAt; refundMinor: number }[]; totalRefundMinor: number; currency: 'SAR' }` |
| `DELETE /me` | `{ confirm: "DELETE", password?: string }` | `204` |

`DELETE /me` works for guests and members, immediately. Upcoming bookings are cancelled
(refunded when still inside their cancellation window, as the preview lists); name, e-mail,
phone, notes and reasons are erased from every table; the bookings themselves stay as
anonymous records (reference, amounts, dates); sessions and the calendar link are revoked.

Codes: `invalid_credentials` 401 (also for unknown e-mail and locked accounts),
`email_taken` 409, `invalid_token` 400, `already_member` 409, `password_required` 400,
`demo_email_only` 422, `terms_outdated` 409, `transfer_consent_required` 422.
Passwords: at least 8 characters with a letter and a digit. Registration asks for a name,
an e-mail and a password; the phone is optional; nothing else is collected.

Links in e-mails carry their secret after `#`, which a browser never sends to a server:
`/{locale}/verify-email#userId=…&token=…` and `/{locale}/reset-password#userId=…&token=…`.
The page reads the two values and posts them. A reset link works for an hour and a
verification link for 24 hours; only the newest link of each kind works. `password/forgot` and
`email/resend` send nothing when a link of the same kind went to that account within the last
minute, and answer `202` all the same: wait a minute before offering to send another one.

## 3. Customers: matches and tickets

```ts
type Team = { id: string; slug: string; name: Localized; short: string; colors: [string, string] };
type Competition = { id: string; slug: string; name: Localized };
type StadiumRef = { id: string; slug: string; name: Localized; city: Localized; timeZone: string };
type SalesStatus = 'scheduled' | 'onSale' | 'soldOut' | 'closed' | 'finished' | 'cancelled';

type MatchSummary = {
  id: string; slug: string;
  competition: Competition; round: Localized | null;
  home: Team; away: Team; stadium: StadiumRef;
  kickoffAt: string;
  salesStatus: SalesStatus; salesOpenAt: string; salesCloseAt: string;
  fromTotalMinor: number | null;      // cheapest seat still available, fee included
  seatsLeft: number | null;           // a plain number, null unless on sale
  currency: 'SAR';
};

type MatchCategory = {
  id: number; name: Localized; color: string;
  priceMinor: number; feeMinor: number; totalMinor: number; seatsLeft: number;
};

type MatchDetail = MatchSummary & {
  categories: MatchCategory[];
  layoutKey: string; layoutVersion: string; seatCount: number;
  policy: { maxSeatsPerCustomer: number; holdMinutes: number; paymentMinutes: number;
            cancelUntilHoursBefore: number; feeRatePercent: number; gatesOpenHoursBefore: number };
  cancelDeadlineAt: string;           // kick-off minus cancelUntilHoursBefore
  serverTime: string;
};
```

`salesStatus` is derived by the server: `cancelled`; else `finished` from 120 minutes after
kick-off; else `closed` after `salesCloseAt` or while staff paused sales; else `scheduled`
before `salesOpenAt`; else `soldOut` when nothing is left; else `onSale`.

| Method and path | Result |
|---|---|
| `GET /matches?from=&to=&teamId=&competitionId=&status=&page=&pageSize=` | `Paged<MatchSummary>`, ordered by kick-off; `from`/`to` are dates; past matches only when asked for |
| `GET /matches/{slug}` | `MatchDetail` |
| `GET /teams`, `GET /competitions` | arrays, for filters |
| `GET /stadiums/{slug}/layout?v={layoutVersion}` | `StadiumLayout` (`ETag`). With `v` exactly that version, or `404`; it never changes and may be cached for a year. Without `v` the version new matches are planned with, for an hour. Always send the `layoutVersion` of the match: its seat numbers only mean something there |
| `GET /matches/{id}/seats` | `SeatMapState`; supports `If-None-Match` |

```ts
// The seat order is the canonical order of the layout: seat i belongs to the block whose
// [seatStart, seatStart + seatCount) contains i, and to the row whose range contains i.
type StadiumLayout = StadiumLayoutV1 | StadiumLayoutV2;      // V2 has `format: 2`, see section 8
type StadiumLayoutV1 = {
  key: string; version: string; seatCount: number;
  shape: { bowl: { a: number; b: number; seatWidth: number; aisle: number };
           tiers: { id: number; rows: number; blocks: number; innerOffset: number; baseY: number;
                    rowDepth: number; rowRise: number; labelBase: number }[] };
  blocks: { index: number; label: string; tier: number; category: number;
            seatStart: number; seatCount: number;
            rows: [row: number, seatStart: number, count: number][] }[];
};

type SeatMapState = {
  matchId: string; layoutVersion: string; seatCount: number;
  revision: number;                 // grows with every change of the match's seats
  taken: string;                    // base64 of a bitset, seat i = byte i>>3, bit i&7 (LSB first):
                                    // 1 = not available (sold, held by someone else, not on sale)
  mine: { held: number[]; holdExpiresAt: string | null; booked: number[] };
  serverTime: string;
};
```

The committed files in `packages/seatmap/layouts` are the layouts of the sample stadiums: `grand-oasis.json`
is a `StadiumLayoutV1`, `blue-coral.json` and `white-sail.json` are what the panel's builder makes of the
`<key>.design.json` next to them. The server keeps them byte for byte; the 3D client rebuilds the same seats
from `shape` and verifies them against `blocks`. Section 8 describes the layouts staff make.

`stadium.city` is in the list as well as in the detail. Clients that group or filter by city compare
`city.en`; the server has no parameter for it.

The categories of a match are those of its layout version. `seatCount` counts every seat of the
layout, closed ones included, because it is the length of the bitset.

### Holding seats

A hold is the customer's basket for one match. It has **one** deadline, set when the first
seat is held (`holdMinutes`, 10) and never extended by later changes or by reloading.

| Method and path | Body | Result |
|---|---|---|
| `GET /matches/{id}/hold` | – | `TicketHold`, or `204` when there is none |
| `PUT /matches/{id}/hold` | `{ seats: number[] }` (the complete wanted set) | `TicketHold`; all or nothing. An empty set releases the basket and answers `204` |
| `DELETE /matches/{id}/hold` | – | `204` |

```ts
type SeatLine = { seat: number; block: string; row: number; number: number; categoryId: number;
                  priceMinor: number; feeMinor: number; totalMinor: number };
type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: 'SAR' };
type TicketHold = {
  matchId: string; seats: SeatLine[]; expiresAt: string; pricing: Pricing;
  cancelDeadlineAt: string;
  cancellableAfterPayment: boolean;   // false once the deadline has passed: say so before payment
  serverTime: string;
};
```

Codes: `seats_unavailable` 409 (`params.seats`; the previous hold is unchanged),
`invalid_seat` 400, `too_many_seats` 422 (`params.max`, `params.owned`: one customer may own
at most `maxSeatsPerCustomer` seats of a match, counting the hold, unpaid and confirmed
orders), `sales_not_open` 409, `sales_closed` 409. The limit applies to every purchase of an
account, when seats are held and again when the order is placed. Signing in as a member can
take an account beyond it, because the orders of the guest session move along: none of them is
cancelled and unpaid ones can still be paid, but `too_many_seats` answers every new hold and
order until the account is below the limit again. The fee is `round(price × feeRate)` per
seat. Two customers can never hold or own the same seat of a match: the database refuses.

### Orders and tickets

| Method and path | Body | Result |
|---|---|---|
| `POST /ticket-orders` | `{ matchId, requestId, seats: number[], totalMinor: number, contact: Contact, acceptance }` | `201 TicketOrder` (`pendingPayment`); turns the whole hold into an order, if it is still the one the customer saw |
| `GET /ticket-orders?page=&pageSize=` | – | `Paged<TicketOrder>` of the customer |
| `GET /ticket-orders/{id}` | – | `TicketOrder` |
| `POST /ticket-orders/{id}/cancel` | `{ requestId, reason?: string }` | `TicketOrder` |
| `POST /ticket-orders/{id}/accept-change` | `{ requestId, version?: number }` | `TicketOrder`; with `version`, a change newer than the one the customer saw is not accepted (`version_conflict`) |
| `GET /tickets/{id}/qr.svg` | – | `image/svg+xml`, owner only, `Cache-Control: private, no-store` |

```ts
type OrderStatus = 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired';
type PaymentInfo = { id: string; provider: 'demo' | 'onSite';
                     status: 'pending' | 'succeeded' | 'refunded' | 'cancelled';
                     amountMinor: number; currency: 'SAR'; attempts: number };
type Ticket = { id: string; code: string; seat: SeatLine; status: 'valid' | 'used' | 'cancelled';
                usedAt: string | null };
// Something staff did that the customer must be told about, since the site is the only channel.
type ChangeNotice = {
  kind: 'moved' | 'cancelledByStaff' | 'matchRescheduled' | 'matchCancelled';
  reason: string; at: string; previousStartsAt: string | null;
  needsAnswer: boolean;       // moved / rescheduled: accept it, or cancel for a full refund;
                              // false from the new start on, the booking or order then stands
};
type TicketOrder = {
  id: string; code: string; status: OrderStatus;
  match: MatchSummary; seats: SeatLine[]; pricing: Pricing;      // prices as they were at purchase
  contact: Contact;
  payment: PaymentInfo | null; paymentDueAt: string | null;
  tickets: Ticket[];                          // filled once confirmed
  cancelDeadlineAt: string; canCancel: boolean;
  refundableMinor: number;                    // what cancelling right now gives back
  refundedMinor: number | null;
  changeNotice: ChangeNotice | null;
  termsVersion: string;
  createdAt: string; confirmedAt: string | null; cancelledAt: string | null;
  version: number; serverTime: string;
};
```

State machine: `pendingPayment → confirmed` (payment succeeded) `| expired` (deadline passed,
seats released) `| cancelled`; `confirmed → cancelled`. A customer may cancel a confirmed
order until `cancelDeadlineAt`, and after it while `changeNotice.needsAnswer` is true. That
choice closes when the match starts at its new date: whoever has not answered keeps the order,
`needsAnswer` reads false, and cancelling or accepting is refused with `cancel_window_closed`
or `no_pending_change`. Staff may cancel at any time. Cancelling a paid order always refunds
the **whole** total, fee included; the payment becomes `refunded`, the seats are released and
the tickets become `cancelled`. When staff reschedule or cancel a match, every confirmed order
gets a `changeNotice` (a cancelled match is refunded automatically).

An order is for what the customer was looking at. `seats` are the seats of the summary, in any
order, and `totalMinor` is the amount on the button that was pressed; both are required. When the
hold has other seats or another total by then, because it was changed in another tab or on another
device, the answer is `hold_changed` 409 with the hold as it is now in `params.seats` and
`params.totalMinor`. Nothing is ordered and the hold stays: show the customer the new summary and
let them press again. A hold that was emptied meanwhile answers `hold_not_found`. `seats` that are
empty, repeated or negative and a `totalMinor` that is not positive are `invalid`. Repeating a
`requestId` gives the order it made, whatever has become of the hold since.

Codes: `hold_not_found` 409, `hold_expired` 409, `hold_changed` 409, `cancel_window_closed` 409,
`order_not_cancellable` 409, `no_pending_change` 409.

The QR encodes an opaque signed token (`MQT1.<id>.<signature>`) with no personal data; only
the server can tell whether it is valid.

### Payments (demo provider)

`POST /payments/{id}/demo` with `{ outcome: 'succeed' | 'decline', requestId }` returns
`{ payment: PaymentInfo; declined: boolean;
   subject: { kind: 'tickets' | 'pitch'; id: string; status: string } }`.
It stands in for a payment provider's verified callback: success confirms the order or
booking in the same transaction; a decline leaves the payment `pending` (the customer may
try again until the deadline) and counts an attempt. Codes: `payment_not_pending` 409,
`payment_expired` 409. There are no card fields and no card data anywhere.

## 4. Customers: pitches

```ts
type Sport = 'football5' | 'football7' | 'padel' | 'tennis' | 'basketball';
type Surface = 'turf' | 'hard' | 'clay' | 'wood';
type Amenity = 'parking' | 'showers' | 'lights' | 'cafe' | 'lockers' | 'balls' | 'ac' | 'wifi';
type Area = { id: string; slug: string; name: Localized;
              city: Localized };         // clients group and filter by city.en
type Facility = { id: string; slug: string; name: Localized; area: Area; address: Localized;
                  timeZone: string; amenities: Amenity[] };
type SlotPrice = { priceMinor: number; feeMinor: number; totalMinor: number };

type PitchSummary = {
  id: string; slug: string; name: Localized; facility: Facility;
  sport: Sport; surface: Surface; indoor: boolean; players: number;
  offPeak: SlotPrice; peak: SlotPrice;             // per slot
  fromTotalMinor: number;                          // the lower of the two totals
  feeRatePercent: number; currency: 'SAR';
};

type PitchDetail = PitchSummary & {
  description: Localized;
  openingHours: { weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; opens: string; closes: string }[];
        // weekday 0 = Sunday; closes may be "24:00" or run past midnight ("02:00")
  peakRules: { weekdays: number[]; from: string; to: string }[];
  slotMinutes: number;                    // 60
  maxSlots: number;                       // consecutive, 1 to 6
  policy: { holdMinutes: number; paymentMinutes: number; cancelUntilHoursBefore: number;
            bookAheadDays: number };
  serverTime: string;
};
```

| Method and path | Result |
|---|---|
| `GET /areas` | `Area[]` |
| `GET /pitches?sport=&areaId=&indoor=&q=&page=&pageSize=` | `Paged<PitchSummary>` (`q` matches pitch and facility names only) |
| `GET /pitches/{slug}` | `PitchDetail` |
| `GET /pitches/{id}/availability?from=YYYY-MM-DD&days=7` | `Availability`; `days` 1–14 |

```ts
type SlotStatus = 'free' | 'taken' | 'past' | 'blocked' | 'mine';
type Slot = { startsAt: string; endsAt: string; localStart: string; localEnd: string;
              status: SlotStatus; peak: boolean;
              priceMinor: number; feeMinor: number; totalMinor: number };
type AvailabilityDay = { date: string; weekday: number; closed: boolean; slots: Slot[] };
type Availability = { pitchId: string; timeZone: string; days: AvailabilityDay[]; serverTime: string };
```

`taken` covers confirmed bookings and other customers' live holds; nothing about who holds a
slot is ever exposed. A slot that has started is `past`. Days are days of the pitch's time
zone, and on daylight-saving changes a day simply has the slots that really exist.

### Booking a pitch

| Method and path | Body | Result |
|---|---|---|
| `POST /pitch-bookings` | `{ pitchId, startsAt, slots, requestId }` | `201 PitchBooking` (`held`) |
| `POST /pitch-bookings/{id}/checkout` | `{ contact: Contact, players?: number, note?: string, acceptance, requestId }` | `PitchBooking` (`pendingPayment`) |
| `GET /pitch-bookings?page=&pageSize=` | – | `Paged<PitchBooking>` of the customer |
| `GET /pitch-bookings/{id}` | – | `PitchBooking` |
| `GET /pitch-bookings/{id}/qr.svg` | – | `image/svg+xml`, owner only and once confirmed, `Cache-Control: private, no-store`: the booking's `code`, which the panel's search finds it by |
| `POST /pitch-bookings/{id}/cancel` | `{ requestId, reason?: string }` | `PitchBooking` |
| `POST /pitch-bookings/{id}/accept-change` | `{ requestId }` | `PitchBooking` |
| `POST /pitch-bookings/{id}/reschedule` | `{ startsAt, version, requestId }` | `PitchBooking` (same length and same total only; optional feature) |

```ts
type PitchBookingStatus = 'held' | 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired'
                        | 'completed' | 'noShow';
type PitchBooking = {
  id: string; code: string; status: PitchBookingStatus;
  pitch: PitchSummary;
  startsAt: string; endsAt: string; timeZone: string; slots: number;
  lines: { startsAt: string; localStart: string; peak: boolean;
           priceMinor: number; feeMinor: number; totalMinor: number }[];
  pricing: Pricing;                               // prices as they were when the hold was made
  contact: Contact | null; players: number | null; note: string | null;   // note: 200 chars at most
  holdExpiresAt: string | null; paymentDueAt: string | null; payment: PaymentInfo | null;
  cancelDeadlineAt: string;                       // known from the moment of the hold
  cancellableAfterPayment: boolean;               // false when the deadline has already passed
  canCancel: boolean; canReschedule: boolean;
  refundableMinor: number; refundedMinor: number | null;
  changeNotice: ChangeNotice | null;
  termsVersion: string | null;
  createdAt: string; confirmedAt: string | null; cancelledAt: string | null;
  version: number; serverTime: string;
};
```

State machine: `held → pendingPayment → confirmed`; `held | pendingPayment → expired`
(deadline) `| cancelled`; `confirmed → cancelled | completed | noShow` (the last two by
staff, or automatically `completed` after the end); `completed → noShow` when staff record
within 24 hours after the end that nobody came to a booking that was completed
automatically. A customer may cancel a confirmed booking until `cancelDeadlineAt`, and after
it while `changeNotice.needsAnswer` is true. That choice closes when the booking starts at its
new time: whoever has not answered keeps the booking, `needsAnswer` reads false, and
cancelling, rescheduling or accepting is refused with `cancel_window_closed` or
`no_pending_change`. Staff may cancel until its end. The payment of a booking that expired is
`cancelled`, never `pending`.
Cancelling a paid booking refunds the whole total. Creating a hold releases the customer's
earlier `held` booking of the same pitch. Two live bookings of one pitch can never overlap:
the database refuses the second one.
Codes: `slot_unavailable` 409, `outside_opening_hours` 422, `slot_in_past` 422,
`too_far_ahead` 422, `invalid_slot_start` 422, `too_many_slots` 422 (`params.max`),
`too_many_holds` 422 (two unpaid bookings at a time), `pitch_inactive` 409,
`booking_not_payable` 409, `cancel_window_closed` 409, `booking_not_cancellable` 409,
`price_differs` 409, `no_pending_change` 409. The fee is `round(price × feeRate)` per slot.

## 5. Customers: schedule and calendar

```ts
type ScheduleItem = {
  kind: 'match' | 'pitch';
  id: string;                  // ticket order id or pitch booking id
  code: string;
  status: 'held' | 'pendingPayment' | 'confirmed' | 'completed' | 'cancelled' | 'expired' | 'noShow';
  title: Localized;            // "Oasis Falcons v Marsa Stars" / pitch name
  subtitle: Localized;         // competition and round / sport and facility
  place: { name: Localized; city: Localized };
  startsAt: string; endsAt: string; timeZone: string;   // a match lasts 120 minutes
  quantity: number;            // tickets or slots
  totalMinor: number; currency: 'SAR';
  deadlineAt: string | null;   // hold or payment deadline while unpaid
  confirmedAt: string | null;  // when it was confirmed; stays after a cancellation, null when it never was
  notice: ChangeNotice['kind'] | null;   // a new date only while it needs an answer; a cancellation by staff stays
  path: string;                // site path without the locale, e.g. "/bookings/tickets/<id>"
};
```

| Method and path | Result |
|---|---|
| `GET /me/schedule?from=&to=&scope=upcoming\|past\|all&page=&pageSize=` | `Paged<ScheduleItem> & { serverTime }`; upcoming ascending, past descending |
| `GET /me/schedule/next` | `{ item: ScheduleItem \| null; serverTime }`: the next confirmed item, for countdowns |
| `GET /me/schedule/pending` | `{ items: ScheduleItem[]; serverTime }`: unpaid holds and orders still within their deadline |
| `GET /me/schedule.ics` | all upcoming confirmed items as an iCalendar file |
| `GET /me/schedule/{kind}/{id}.ics` | one item |
| `GET /me/calendar-feed` | `{ active: boolean; createdAt: string \| null }` |
| `POST /me/calendar-feed` | `{ url: string }`: creates or rotates the private subscription link; shown once |
| `DELETE /me/calendar-feed` | `204` |
| `GET /calendar/{token}.ics` | public, unguessable, revocable; no personal data beyond the bookings themselves |

Guests have a schedule too: everything here works with any session. Site paths used in
`path`: `/bookings/tickets/{id}` and `/bookings/pitches/{id}`.

- A basket of seats is not an order yet: its item has `status: 'held'`, an empty `code`, the
  hold's id, and the path `/matches/{slug}/seats`.
- `upcoming` is everything that has not ended yet, whatever its status, so a booking that
  staff cancelled stays there with its notice until its time has passed. `next` is the
  nearest confirmed item that has not started.
- `cancelled` with `confirmedAt: null` and no notice is a hold that its owner gave up. It was
  never a booking: the site shows it as not completed, without an amount.
- The `.ics` downloads take `?lang=ar|en`, because a plain link cannot send the site's
  language; without it `Accept-Language` decides. A downloaded file holds the confirmed
  items to come; the subscription link also keeps what ended in the last 30 days, so that
  an event does not vanish from the customer's calendar when the match ends.

## 6. Staff panel (`/api/panel/v1`)

Roles: `admin` (everything) and `staff` (calendar, bookings, orders, check-in; no customer
list, no audit log, no staff management). Two-factor (TOTP) is mandatory before any panel
data is served. Staff and customers go through the **same** booking rules; a staff move or
manual booking that would overlap is refused with `slot_unavailable` exactly like a
customer's. Every panel write, and every view of a customer's file or phone number, is
recorded in the audit log with the actor. Phone numbers and e-mails are masked in lists
(`••• ••• 4321`) and revealed one at a time by an audited call.

### Session

```ts
type PanelUser = { id: string; name: string; email: string; role: 'admin' | 'staff';
                   mustChangePassword: boolean };   // true while the password is a temporary one
```

| Method and path | Body | Result |
|---|---|---|
| `POST /auth/login` | `{ email, password }` | `{ step: 'twoFactor' \| 'twoFactorSetup' }` (a short-lived pre-auth cookie) |
| `POST /auth/2fa/setup` | – | `{ sharedKey: string; otpauthUri: string; qrSvg: string }` (only in step `twoFactorSetup`) |
| `POST /auth/2fa/verify` | `{ code }` (a TOTP code or a recovery code) | `{ user: PanelUser; recoveryCodes: string[] \| null }` (codes only right after setup) |
| `GET /auth/session` | – | `{ user: PanelUser \| null; demo: boolean; serverTime: string }` |
| `POST /auth/password` | `{ currentPassword, newPassword }` | `204`; this browser stays signed in with a new cookie, the account's other sessions end, and `mustChangePassword` becomes `false` |
| `POST /auth/logout` | – | `204` |

Codes: `invalid_credentials` 401, `invalid_code` 401, `two_factor_required` 401,
`password_change_required` 403. A code is accepted once: the same code from a second browser
answers `invalid_code`. Five wrong passwords, or five wrong codes, pause the account for 15
minutes.

**Temporary passwords.** `POST /staff` and the server's `staff create-admin` and `staff reset`
give an account a password that its owner has to replace:

- It can be used to sign in for 72 hours (`Panel:TemporaryPasswordHours`). After that
  `POST /auth/login` answers `invalid_credentials`, exactly as for a wrong password.
- The sign-in goes on as always, second factor included. While `user.mustChangePassword` is
  `true`, in the answers of `POST /auth/2fa/verify` and `GET /auth/session`, every panel path
  outside `auth/*` answers `password_change_required`. (What the role may never do stays
  `forbidden`.)
- `POST /auth/password` ends that state at once; the session goes on, without a new sign-in. A
  new password that equals the current one is refused with `validation_failed`, field
  `newPassword`, code `same_password`; one that is too weak with `weak_password`.

### Pitch calendar and bookings

```ts
type PanelCustomerRef = { id: string | null; name: string; phoneMasked: string };  // id null: walk-in
type PanelBookingEvent = {
  id: string; code: string; pitchId: string; startsAt: string; endsAt: string; slots: number;
  status: PitchBookingStatus; source: 'online' | 'panel';
  customer: PanelCustomerRef | null;          // null while only held, and once the contact is erased
  totalMinor: number; paid: boolean; deadlineAt: string | null; note: string | null;
  version: number;
};
type PanelBlock = { id: string; pitchId: string; startsAt: string; endsAt: string; reason: string;
                    createdBy: string };
type PanelCalendar = {
  timeZone: string; from: string; days: number; serverTime: string;
  resources: { pitchId: string; name: Localized; facility: Localized; sport: Sport;
               active: boolean; slotMinutes: number;
               hours: { date: string; opens: string | null; closes: string | null }[] }[];
  events: PanelBookingEvent[];                // live ones, plus cancelled/expired when asked
  blocks: PanelBlock[];
};
type BookingHistory = { at: string; from: PitchBookingStatus | null; to: PitchBookingStatus;
                        actor: 'customer' | 'staff' | 'system'; actorName: string | null;
                        reason: string | null;
                        event: 'paid' | 'contactCorrected' | 'changeAccepted' | null }[];
type PanelBooking = PanelBookingEvent & {
  pitch: { id: string; name: Localized; facility: Localized }; timeZone: string;
  pricing: Pricing; players: number | null; payment: PaymentInfo | null;
  refundableMinor: number; refundedMinor: number | null;
  createdAt: string; confirmedAt: string | null; cancelledAt: string | null;
  attendanceOpenUntil: string | null;         // set only while attendance can be recorded: when that ends
  history: BookingHistory;
};
```

| Method and path | Body / query | Result |
|---|---|---|
| `GET /calendar` | `from=YYYY-MM-DD&days=1\|7&facilityId=&pitchId=&includeEnded=` | `PanelCalendar` (`ETag`) |
| `GET /calendar/month` | `month=YYYY-MM&facilityId=&pitchId=` | `{ timeZone: string; days: { date: string; bookings: number; revenueMinor: number; blocks: number }[] }` |
| `POST /pitch-bookings/search` | `{ q?, status?: PitchBookingStatus[], pitchId?, from?, to?, page?, pageSize? }` | `Paged<PanelBookingEvent>` |
| `GET /pitch-bookings/{id}` | – | `PanelBooking` |
| `POST /pitch-bookings` | `{ pitchId, startsAt, slots, customer: Contact, paid: boolean, note?, informedOfPolicies: true, requestId }` | `201 PanelBooking` (`confirmed`; `paid` records an on-site payment) |
| `POST /pitch-bookings/{id}/move` | `{ pitchId?, startsAt, reason, version, requestId }` | `PanelBooking`; the customer gets a `changeNotice` |
| `POST /pitch-bookings/{id}/cancel` | `{ reason, version, requestId }` | `PanelBooking`; full refund, `changeNotice` |
| `POST /pitch-bookings/{id}/mark-paid` | `{ version }` | `PanelBooking` |
| `POST /pitch-bookings/{id}/complete`, `…/no-show` | `{ version }` | `PanelBooking` |
| `POST /pitch-bookings/{id}/reveal-phone` | – | `{ phone: string }` (audited) |
| `PATCH /pitch-bookings/{id}/contact` | `{ name, phone, version }` | `PanelBooking`; `contact_erased` 409 |
| `POST /pitch-bookings/{id}/erase-contact` | `{ confirm: "ERASE", reason }` | `PanelBooking`; `admin` only; `booking_has_account` 409 |
| `POST /pitch-blocks` | `{ pitchId, startsAt, endsAt, reason, requestId }` | `201 PanelBlock`; `slot_unavailable` (`params.bookings`: codes) when it would cover a live booking |
| `DELETE /pitch-blocks/{id}` | – | `204` |

`q` finds a booking by its reference or the customer's name, by any part of them. It finds a
phone number in two cases only: the whole number, written locally or internationally, or
exactly its last four digits, which the list shows anyway. Any other part of a number finds
nothing, so that a search cannot reveal what `reveal-phone` records.

Codes, besides the customer ones: `booking_not_movable` 409 (only a confirmed booking that
has not started moves), `attendance_not_open` 409 (`attendanceOpenUntil` is null),
`already_paid` 409.

Attendance (`complete`, `no-show`) is recorded once by a member of staff, from the start of a
confirmed booking until 24 hours after its end, and never touches the payment. A booking that
became `completed` by itself at its end still counts as not recorded: `no-show` turns it into
`noShow`, `complete` keeps it `completed` as the decision of staff. `attendanceOpenUntil` is
the only thing a client needs to look at to offer the two.

In `history`, a row with an `event` tells something that changed no status: money taken at the
desk later on (`paid`), a corrected contact (`contactCorrected`, without any values) or the
customer agreeing to a time staff had moved the booking to (`changeAccepted`). Its `from` and
`to` are the status of that moment. Any other row whose `from` equals its `to` is a move when
both are `confirmed`, and attendance confirmed by staff when both are `completed`. The first two
events come from the audit log and stay as long as its entries do.

Data rights at the desk, for people who booked without an account or have lost their session.
`PATCH …/contact` corrects the name and phone of this one booking, whatever its status; the
customer sees the new ones, and an account keeps its own. The fields are checked like those of
a new booking. A booking that has no contact, because it was erased or not given yet, answers
`contact_erased`. `POST …/erase-contact` is for bookings without an account
(`customer.id` is null): it removes the name, the phone, the note and the reasons, and leaves
the status, the time and the amounts. Afterwards `customer` is null, `reveal-phone` answers
`not_found` and a search finds the booking by its reference only; calling it again changes
nothing. A booking with an account answers `booking_has_account`: erase the customer instead.
The audit log records `pitchBooking.correctContact` without any values, and
`pitchBooking.eraseContact` with the reason, stripped of names, phones and addresses.

### Pitches

```ts
type PanelPitch = PitchSummary & {
  description: Localized;
  active: boolean; openingHours: PitchDetail['openingHours']; peakRules: PitchDetail['peakRules'];
  slotMinutes: number;                        // the length of one slot; prices are per slot
  maxSlots: number; bookAheadDays: number;    // the limits of a manual booking and of a move
  version: number;
};
type PitchesOverview = {
  from: string; to: string; currency: 'SAR';
  totals: { bookings: number; revenueMinor: number; cancelled: number; noShow: number;
            occupancyPercent: number };       // booked slot-hours over open slot-hours
  byDay: { date: string; bookings: number; revenueMinor: number }[];
  byPitch: { pitchId: string; name: Localized; bookings: number; revenueMinor: number;
             occupancyPercent: number }[];
  byHour: { hour: number; bookings: number }[];
};
```

| Method and path | Body / query | Result |
|---|---|---|
| `GET /areas` | – | `Area[]`, those without a facility included |
| `POST /areas` | `{ name: Localized, city: Localized, requestId }` | `201 Area` |
| `PATCH /areas/{id}` | `{ name?, city? }` | `Area` |
| `GET /facilities` | – | `Facility[]`, those without a pitch included |
| `POST /facilities` | `{ name: Localized, address: Localized, areaId, amenities?: Amenity[], requestId }` | `201 Facility` |
| `PATCH /facilities/{id}` | `{ name?, address?, areaId?, amenities? }` | `Facility` |
| `GET /pitches` | – | `PanelPitch[]` |
| `POST /pitches` | `{ facilityId, name: Localized, description: Localized, sport, surface, indoor, players, priceMinor, peakPriceMinor, slotMinutes, maxSlots, openingHours, peakRules?, requestId }` | `201 PanelPitch`, on sale at once |
| `PATCH /pitches/{id}` | `{ name?, description?, sport?, surface?, indoor?, players?, priceMinor?, peakPriceMinor?, slotMinutes?, maxSlots?, active?, openingHours?, peakRules?, version }` | `PanelPitch`; `pitch_has_bookings` 409 |
| `GET /pitches/overview` | `days=7\|30\|90` | `PitchesOverview` |

Every `POST` and `PATCH` here is for `admin` (`forbidden` 403 for `staff`), who decides on
prices, hours and what is on sale; bookings, moves, cancellations, blocks and attendance are
for every member of staff.

- Only what is sent changes. `name`, `city`, `description` and `address` are sent whole, in both
  languages.
- The city belongs to the area. It is free text, so the areas of one city have to spell it alike, in
  English above all: clients offer one filter per `city.en`.
- The server gives a new area, facility or pitch its `slug`, made from the English name and
  numbered (`-2`, `-3`) when it is taken. It never changes, so a new name breaks no link. New
  entries come last in every list.
- A facility's `timeZone` is the platform's (`Platform:TimeZone`) and is not sent.
- A pitch stays in its facility: `facilityId` is for a new pitch only.
- `slotMinutes` is 60. It is the only value accepted for now, and any other needs the site to
  support it first: the site writes prices per hour and counts slots as hours, and so does the
  moving of bookings in the panel.
- Existing bookings keep their price, their time and their length whatever changes. The
  `slotMinutes` of a pitch stored with another length answers `pitch_has_bookings` while a
  booking or a live hold of it is still to end; everything else may change at any time.
- Areas and facilities have no `version`: of two changes of the same field the later one stays.
- Every write is in the audit log (`area.create`, `area.update`, `facility.create`,
  `facility.update`, `pitch.create`, `pitch.update`) and clears the site's cached pitches, so a
  new pitch is in the customers' list and has its page on the next visit.

| Field | Rule | Field codes |
|---|---|---|
| `name.ar`, `name.en` | up to 80 characters for an area, 120 for a facility or a pitch | `required`, `too_long`, `invalid` |
| `city.ar`, `city.en` | of an area, up to 80 characters | `required`, `too_long`, `invalid` |
| `address.ar`, `address.en` | up to 200 characters | `required`, `too_long`, `invalid` |
| `description.ar`, `description.en` | up to 600 characters, may contain `\n` | `required`, `too_long`, `invalid` |
| `areaId`, `facilityId` | one that exists | `required`, `invalid` |
| `amenities`, `sport`, `surface` | the values of `Amenity`, `Sport` and `Surface` | `required` (not `amenities`), `invalid` |
| `indoor` | – | `required` |
| `players` | 2 to 50 | `required`, `out_of_range` |
| `priceMinor`, `peakPriceMinor` | per slot, more than 0 and up to 10,000,000 | `required`, `out_of_range` |
| `slotMinutes` | 60, the only value accepted for now | `required`, `invalid` |
| `maxSlots` | 1 to 6 | `required`, `out_of_range` |
| `openingHours` | a new pitch needs at least one day | `required`, `invalid_weekday`, `duplicate_weekday`, `invalid_time`, `overlapping_hours` |
| `peakRules` | none means one price all week | `invalid_weekday`, `invalid_time` |

### Matches, ticket orders and the gate

```ts
type PanelMatch = MatchSummary & {
  categories: MatchCategory[]; layoutVersion: string; salesPaused: boolean;
  sold: number; held: number; revenueMinor: number; version: number;
};
type MatchSales = {                         // seatCount, here and in the overview: without closed seats
  matchId: string; seatCount: number; sold: number; held: number; available: number;
  revenueMinor: number; checkedIn: number;
  byCategory: { categoryId: number; name: Localized; seats: number; sold: number; held: number;
                revenueMinor: number }[];
  byDay: { date: string; tickets: number; revenueMinor: number }[];
};
type MatchesOverview = {
  upcoming: number; ticketsSold: number; revenueMinor: number; currency: 'SAR';
  byMatch: { matchId: string; title: Localized; kickoffAt: string; sold: number; seatCount: number;
             revenueMinor: number }[];
  byDay: { date: string; tickets: number; revenueMinor: number }[];
};
type PanelTicketOrder = {
  id: string; code: string; status: OrderStatus;
  match: { id: string; slug: string; title: Localized; kickoffAt: string };
  seats: number; totalMinor: number; customer: PanelCustomerRef | null;
  createdAt: string; version: number;
};
type PanelTicketOrderDetail = PanelTicketOrder & {
  seatLines: SeatLine[]; pricing: Pricing; payment: PaymentInfo | null;
  refundableMinor: number; refundedMinor: number | null; tickets: Ticket[];
  usedTickets: number;                      // that let somebody in, also after the order was cancelled
  history: { at: string; from: OrderStatus | null; to: OrderStatus;
             actor: 'customer' | 'staff' | 'system'; actorName: string | null; reason: string | null }[];
};
type CheckInResult = {
  result: 'admitted' | 'alreadyUsed' | 'cancelled' | 'wrongMatch' | 'notYetOpen' | 'invalid';
  ticket: { code: string; block: string; row: number; number: number; category: Localized;
            match: Localized; kickoffAt: string } | null;       // seat and status only, no person
  usedAt: string | null;
};
```

| Method and path | Body / query | Result |
|---|---|---|
| `GET /matches` | `status=&from=&to=&page=&pageSize=` | `Paged<PanelMatch>` |
| `GET /matches/{id}` | – | `PanelMatch` |
| `POST /matches` | `{ competitionId, round?: Localized, homeTeamId, awayTeamId, stadiumId, kickoffAt, salesOpenAt?, salesCloseAt?, prices: { categoryId: number; priceMinor: number }[] }` | `201 PanelMatch`; planned on the stadium's current layout, whose categories `prices` refers to. A stadium that is not `active` is refused: `stadiumId`, `invalid` |
| `PATCH /matches/{id}` | `{ kickoffAt?, salesOpenAt?, salesCloseAt?, salesPaused?, prices?, reason?, version }` | `PanelMatch`; a new `kickoffAt` needs `reason` and gives every confirmed order a `changeNotice`; new prices never touch existing orders |
| `POST /matches/{id}/cancel` | `{ reason, version, requestId }` | `PanelMatch`; every order is cancelled and refunded in full |
| `GET /matches/{id}/sales` | – | `MatchSales` |
| `GET /matches/overview` | `days=7\|30\|90` | `MatchesOverview` |
| `GET /teams`, `GET /competitions` | – | arrays, for the form |
| `GET /stadiums` | – | `PanelStadium[]`, see section 8; the form offers the `active` ones |
| `POST /ticket-orders/search` | `{ q?, status?: OrderStatus[], matchId?, page?, pageSize? }` | `Paged<PanelTicketOrder>` |
| `GET /ticket-orders/{id}` | – | `PanelTicketOrderDetail` |
| `POST /ticket-orders/{id}/cancel` | `{ reason, version, requestId, acknowledgeUsed?: boolean }` | `PanelTicketOrderDetail`; full refund, `changeNotice`. An order with used tickets needs `acknowledgeUsed: true` |
| `PATCH /ticket-orders/{id}/contact` | `{ name, phone, version }` | `PanelTicketOrderDetail`; corrects the contact at the customer's request (audited, without the values) |
| `POST /ticket-orders/{id}/reveal-phone` | – | `{ phone: string }` (audited) |
| `POST /check-in` | `{ code: string; matchId?: string }` (a ticket code or the scanned token) | `CheckInResult`, always `200` |
| `GET /check-in/stats` | `matchId=` | `{ admitted: number; total: number }` |

`q` of the order search is an order or ticket code, a part of the name, or a phone number:
either the whole number (local or international) or exactly its last four digits, the ones
`phoneMasked` shows. No other part of a number matches, so a search never tells more about it
than the list does; the rest takes `reveal-phone`.

A contact is corrected for a customer who cannot do it: someone who bought as a guest, or lost
the session. Staff make sure of who is asking first. The rules are those of `Contact` at
purchase, with the fields `name` and `phone`; demo mode replaces the values as everywhere. The
order may be in any state. Its tickets and their codes stay the same, the customer sees the new
values on the order, and the account of a member is not touched. `contact_erased` 409: the
personal data of the order was erased, and it is never linked to a person again.

Staff may cancel an order whose tickets were used at the gate already, for a match that was called
off after the gates opened or to make up for something, but not by accident: without
`acknowledgeUsed: true` the answer is `tickets_used` 409 with their number in `params.used`. The
refund is the whole total as always, and the audit log says how many tickets had been used.

`check-in/stats` counts people. `admitted` is every ticket that let somebody in, `total` those and
the tickets that still can. Whoever is inside stays counted in both when their order is cancelled
afterwards; the ticket itself reads `cancelled` everywhere and keeps its `usedAt`.

Codes: `stadium_busy` 409 (two matches in one stadium need 120 minutes between their
kick-offs), `match_not_editable` 409 (finished or cancelled), `tickets_used` 409. Writing matches
is for `admin`; orders and the gate are for every member of staff. The gate opens
`gatesOpenHoursBefore` before kick-off.

### Customers, audit and staff (admin only)

```ts
type PanelCustomer = {
  id: string; kind: 'guest' | 'member'; name: string | null;
  emailMasked: string | null; phoneMasked: string | null;
  createdAt: string; bookings: number; lastActivityAt: string | null;
};
type PanelCustomerDetail = PanelCustomer & {
  ticketOrders: PanelTicketOrder[]; pitchBookings: PanelBookingEvent[];
};
type AuditEntry = {
  id: string; at: string; actor: { id: string; name: string; role: 'admin' | 'staff' };
  action: string;                                       // e.g. "pitchBooking.move", "customer.revealPhone"
  subject: { kind: string; id: string; code: string | null; name: Localized | null };
  summary: string | null;                               // plain English; amounts read "3150.00 SAR"
};
type PanelStaff = { id: string; name: string; email: string; role: 'admin' | 'staff'; active: boolean;
                    twoFactorEnabled: boolean; lastLoginAt: string | null };
```

| Method and path | Body / query | Result |
|---|---|---|
| `POST /customers/search` | `{ q?, page?, pageSize? }` | `Paged<PanelCustomer>` |
| `GET /customers/{id}` | – | `PanelCustomerDetail` (the view is audited) |
| `POST /customers/{id}/reveal` | – | `{ email: string \| null; phone: string \| null }` (audited) |
| `POST /customers/{id}/export` | – | the same JSON the customer's own export gives |
| `POST /customers/{id}/erase` | `{ confirm: "ERASE", reason }` | `204`; the same erasure as `DELETE /me` |
| `GET /audit` | `actorId=&action=&from=&to=&page=&pageSize=` | `Paged<AuditEntry>` (read-only) |
| `GET /staff` | – | `PanelStaff[]` |
| `POST /staff` | `{ name, email, role }` | `{ staff: PanelStaff; temporaryPassword: string }`; the password is shown once, see "Temporary passwords" |
| `PATCH /staff/{id}` | `{ role?, active?, resetTwoFactor?: true }` | `PanelStaff`; `last_admin` 409 when it would leave no active admin |

The subject of an entry has a `code` when it has a reference (bookings, orders and tickets) and a
`name` when staff know it by one: a match by its teams, a stadium, pitch, facility or area, blocked
time by its pitch, a colleague. It is the name of today, and null when the thing is gone. A customer
is only ever an id. Ids begin with the time they were made, so a client that has to shorten one shows
its last characters. Times in `summary` are local times, like those of the filters.

The actions there are:

| Subject | Actions |
|---|---|
| `staff` | `staff.signIn`, `staff.signInRecovery`, `staff.enableTwoFactor`, `staff.changePassword`, `staff.create`, `staff.changeRole`, `staff.activate`, `staff.deactivate`, `staff.resetTwoFactor` |
| `customer` | `customer.view`, `customer.reveal`, `customer.export`, `customer.erase` |
| `stadium` | `stadium.create`, `stadium.update`, `stadium.layout` |
| `match` | `match.create`, `match.update`, `match.reschedule`, `match.pauseSales`, `match.resumeSales`, `match.cancel` |
| `ticketOrder` | `ticketOrder.cancel`, `ticketOrder.revealPhone`, `ticketOrder.correctContact` |
| `ticket` | `ticket.checkIn` |
| `area`, `facility`, `pitch` | `area.create`, `area.update`, `facility.create`, `facility.update`, `pitch.create`, `pitch.update` |
| `pitchBooking` | `pitchBooking.create`, `pitchBooking.move`, `pitchBooking.cancel`, `pitchBooking.markPaid`, `pitchBooking.complete`, `pitchBooking.noShow`, `pitchBooking.revealPhone`, `pitchBooking.correctContact`, `pitchBooking.eraseContact` |
| `pitchBlock` | `pitchBlock.create`, `pitchBlock.delete` |

`POST /customers/search` finds `q` anywhere in a name. An e-mail matches only as the whole address,
in upper or lower case. A phone number matches in two cases only: the whole number, written locally
or internationally, or exactly its last four digits, which the list shows anyway. Any other part of
an address or a number finds nothing, so that a search cannot reveal what `reveal` records.

A guest types a name and a phone for each booking and has neither on the account. Where the account
lacks one of the two, the list, `GET /customers/{id}`, `reveal` and the search use the one on the
customer's newest ticket order or pitch booking that still has a contact; older ones do not count.
Both are null again once retention or an erasure has removed them from the bookings.

Signing in is audited as `staff.signIn`, and as `staff.signInRecovery` when a recovery code took
the place of the authenticator.

There is no bulk export of customers.

## 7. Development helpers

Mapped only when the server runs in development, never elsewhere:

| Method and path | What it does |
|---|---|
| `GET /api/dev/mailbox?to=` | the e-mails the server would have sent (verification, reset): `{ items: { to, kind, subject, text, sentAt }[] }` |
| `GET /api/dev/totp?email=` | a two-factor code of a seeded staff account: `{ code, usableAt, serverTime }`. A code is accepted once, so when `usableAt` is later than `serverTime` the caller waits until then |
| `POST /api/dev/clock/advance` `{ seconds }`, `DELETE /api/dev/clock` | shifts the server's clock forward (to watch holds and deadlines expire) and resets it: `{ serverTime, offsetSeconds }`. Sessions follow the same clock, so a staff session ends once it is 12 hours ahead |

## 8. Stadium layouts

A stadium is sold by seat number, and a seat number only means something in one version of the
stadium's layout. So a layout version is never changed or deleted. Staff who edit a stadium
create the next version: matches planned from then on use it, and **every match that already
exists stays on the version it was created with**, with that version's seats, blocks and
categories.

The client generates the shape and the number of seats in every row; the server checks them,
numbers the seats and names the version. Nobody but the server computes `index`, `seatStart`,
`seatCount` or `version`; a client treats `version` as an opaque text of at most 32 characters.

### The document

```ts
type LineEdge = {                     // a straight stand
  type: 'line';
  x: number; z: number;               // middle of the inner edge (m)
  nx: number; nz: number;             // outward normal along an axis: one is 1 or -1, the other 0
  length: number;
};
type ArcEdge = {                      // a ring, a horseshoe or a round corner
  type: 'arc';
  cx: number; cz: number;
  a: number; b: number;               // semi-axes of the inner edge
  span: [number, number] | null;      // ellipse parameters t0 < t1 in radians; null is a full ring
};
type StandTier = { id: number;        // 1..4, numbered from the pitch outwards
                   rows: number; innerOffset: number; baseY: number; rowDepth: number; rowRise: number };
type StandId = 'ring' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | 'n' | 'ne';
type Stand = { id: StandId; edge: LineEdge | ArcEdge;
               blocks: number[] };    // blocks per tier, in the order of the tiers; 0 = no such tier here
type StandsShape = { kind: 'stands'; seatWidth: number; aisle: number; tiers: StandTier[]; stands: Stand[] };

type StadiumLayoutV2 = {
  format: 2;
  key: string; version: string;
  seatCount: number;                  // closed seats included
  shape: StandsShape;
  blocks: {
    index: number; label: string; tier: number; stand: StandId;
    category: number;                 // 0 = closed: never offered, never sold
    away?: true;                      // sold as usual, marked for visiting supporters; left out otherwise
    seatStart: number; seatCount: number;
    rows: [row: number, seatStart: number, count: number][];
  }[];
};
```

- The origin is the centre of the pitch, `x` runs along its length, `y` is up; the pitch is
  105 × 68 m. `e` looks at the pitch from +x, `s` from +z, `w` from −x, `n` from −z.
- A point of an arc at parameter `t` and offset `off` is `cx + (a + off)·cos t`, `cz + (b + off)·sin t`.
- Row `r` (from 1) of a tier lies `innerOffset + (r − 0.5) × rowDepth` behind the inner edge, at the
  height `baseY + (r − 1) × rowRise`.
- Canonical order: tier, then stand, then block, then row, then seat. The stands are listed as
  `e, se, s, sw, w, nw, n, ne`; `ring` stands alone.
- A block is called `tier.id × 100 + n`, where `n` counts from 1 through all stands of the tier.
- The names and colours of the categories are not part of the document: renaming one makes no new
  version. Customers read them from `MatchDetail.categories`, staff from `PanelStadium.categories`.
- A category of the layout that a match has no price for is closed in that match.

### Panel endpoints (`/api/panel/v1`)

Every member of staff reads; writing is for `admin` (`forbidden` 403).

```ts
type DraftBlock = { stand: StandId; tier: number; label: string; category: number; away?: true;
                    rows: number[] };                       // seats per row, from the first row
type StadiumDraft = {
  shape: StandsShape;
  design: object;                     // what the builder needs to open the stadium again; stored, never read
  categories: { id: number; name: Localized; color: string }[];
  blocks: DraftBlock[];               // canonical order
};
type PanelStadium = StadiumRef & {
  categories: { id: number; name: Localized; color: string; seats: number }[];   // of the current layout
  layoutVersion: string;              // the one new matches are planned with
  seatCount: number; sellableSeats: number;                 // all seats; seats that are not closed
  active: boolean;                    // false: no new matches; the existing ones go on
  upcomingMatches: number;            // neither cancelled nor over, on any version
  version: number;
};
type PanelStadiumDetail = PanelStadium & {
  design: object | null;              // of the current layout; null when it came with the application
  layout: StadiumLayout;              // the current one
  versions: {                         // newest first, the current one included
    layoutVersion: string; seatCount: number; createdAt: string;
    createdBy: string | null;         // name of the member of staff; null when it came with the application
    upcomingMatches: number;
  }[];
};
```

| Method and path | Body | Result |
|---|---|---|
| `GET /stadiums` | – | `PanelStadium[]`, ordered by `slug`, inactive ones included |
| `GET /stadiums/{id}` | – | `PanelStadiumDetail` |
| `GET /stadiums/{id}/layouts/{layoutVersion}` | – | `StadiumLayout` of this stadium, current or earlier |
| `POST /stadiums` | `{ requestId, name: Localized, city: Localized } & StadiumDraft` | `201 PanelStadiumDetail` |
| `PUT /stadiums/{id}/layout` | `{ version } & StadiumDraft` | `PanelStadiumDetail` |
| `PATCH /stadiums/{id}` | `{ name?: Localized, city?: Localized, active?: boolean, version }` | `PanelStadiumDetail` |

- `POST` derives `slug` from the English name and numbers it when it is taken. The slug and the time
  zone never change afterwards.
- `PUT` replaces the whole layout, categories included. Existing matches keep their version. When
  shape, blocks and their use equal an earlier version of this stadium, that version becomes the
  current one again, keeps its `design`, and takes over the names and colours that were sent, also
  for the matches that are on it. Sending what is current already changes nothing.
- `PATCH` changes only what is sent. There is no deletion: set `active` to `false`.

Codes: `not_found` 404, `forbidden` 403, `version_conflict` 409, `request_mismatch` 409, and
`validation_failed` 400 with one entry per field. `does_not_fit` and `duplicate` are new field codes.
Any value of the draft that is missing is `required`, next to the codes below; one of the wrong JSON
type is `invalid`.

| Field | Rule | Code when it is broken |
|---|---|---|
| `name.ar`, `name.en`, `city.ar`, `city.en` | both languages, 80 characters at most, one line | `required`, `too_long`, `invalid` |
| `categories` | 1 to 8 | `required`, `out_of_range` |
| `categories[i].id` | 1 to 255, each once | `required`, `out_of_range`, `duplicate` |
| `categories[i].name.ar`, `….en` | like `name` | like `name` |
| `categories[i].color` | `#rrggbb` | `invalid` |
| `categories[i]` | at least one block uses it | `does_not_fit` |
| `design` | a JSON object of at most 8 KB | `required`, `invalid`, `too_long` |
| `shape`, `shape.kind` | present; `stands` | `required`, `invalid` |
| `shape.seatWidth`, `shape.aisle` | 0.45 to 0.70; 0.9 to 2.5 | `out_of_range` |
| `shape.tiers` | 1 to 4 | `required`, `out_of_range` |
| `shape.tiers[i].id` | `i + 1` | `invalid` |
| `shape.tiers[i].rows`, `.rowDepth`, `.rowRise` | 3 to 40; 0.7 to 1.2; 0.2 to 0.8 | `out_of_range` |
| `shape.tiers[i].innerOffset`, `.baseY` | 0 to 200; 0 to 60 | `out_of_range` |
| the same two | not before the tier in front ends (`rows × rowDepth`, `rows × rowRise`) | `does_not_fit` |
| `shape.stands` | 1 to 8; `ring` only alone | `required`, `out_of_range`; `invalid` |
| `shape.stands[i].id` | a `StandId`, each once, in the order above | `invalid`, `duplicate` |
| `shape.stands[i].blocks` | one number, 0 or more, for every tier | `does_not_fit`, `out_of_range` |
| `shape.stands[i].edge.type` | `line` for `e`, `s`, `w`, `n`; `arc` for `ring` and the corners | `invalid` |
| `….edge.nx`, `….edge.nz` | the direction of the stand's `id` | `invalid` |
| `….edge.length` | 8 to 200 | `out_of_range` |
| `….edge.a`, `….edge.b` | 5 to 200 | `out_of_range` |
| `….edge.x`, `.z`, `.cx`, `.cz` | −200 to 200 | `out_of_range` |
| `….edge.span` | `t0 < t1`, at most a full turn, both within −4π to 4π; not null for a corner | `invalid` |
| `….edge` | a line at least 2 m behind the touchline or goal line; an arc that nowhere enters the pitch, and a `ring` that has all four corners of the pitch inside | `does_not_fit` |
| `blocks` | exactly the blocks of the shape | `required`, `does_not_fit` |
| `blocks` | at most 99 in a tier, 240 and 80,000 seats in all; not everything closed | `out_of_range`; `required` |
| `blocks[i].tier`, `.stand`, `.label` | those of the block at this place in the canonical order | `does_not_fit` |
| `blocks[i].category` | 0 or the id of a category | `invalid` |
| `blocks[i].away` | not on a closed block | `invalid` |
| `blocks[i].rows` | one number for every row of the tier | `does_not_fit` |
| `blocks[i].rows` | 4 to 60 seats in a row | `out_of_range` |
| `blocks[i].rows` | as many as fit, see below | `does_not_fit` |

`blocks` are compared with the shape once the shape itself is right, so a second attempt can name
fields the first one did not.

Seats that fit: a row of a stand is shared evenly by its blocks, each block loses one `aisle`, and
`floor((length / blocks − aisle) / seatWidth)` seats are left. On a line the number has to be exactly
this one. On an arc `length` is the length of the row itself, which browsers approximate; there the
number may be smaller, and larger by one.

Audit: `stadium.create`, `stadium.layout` and `stadium.update`, with the subject `stadium`. The summary
holds the slug, the layout versions and the number of seats.

### Planned

Not available yet, and not to be built against: moving a match that nobody has booked to the
stadium's current layout (`POST /matches/{id}/adopt-layout`), the list of such matches in
`PanelStadiumDetail`, and the layout version a client chose its seats on in `PUT /matches/{id}/hold`.
