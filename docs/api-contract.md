# API contract (v1)

The single source of truth for what the server exposes and what the clients expect.
Server and clients are built against this file in parallel; when one side needs a change,
the file is changed first. Types are written in TypeScript notation.

## 1. Conventions

- Base paths: `/api/app/v1` (customers: the website today, a mobile app later),
  `/api/panel/v1` (staff). `GET /api/health` is liveness, `GET /api/health/ready` checks the
  database. Paths below are relative to their base.
- JSON, `camelCase` properties, enums as `camelCase` strings, no envelope: an endpoint returns
  the object itself.
- Instants are ISO-8601 UTC with `Z` (`2027-01-22T18:00:00Z`). Calendar dates are
  `YYYY-MM-DD` and wall-clock times `HH:mm`, both meant in the time zone of the place
  (`timeZone`, an IANA id). The server is the clock: every response that carries a deadline
  also carries `serverTime`, and clients count down against it, not against the device clock.
- Money is an integer in the smallest currency unit (`…Minor`, piastres) plus `currency`
  (`"EGP"`). No decimals anywhere. The server computes every price; a client never sends one.
- Ids are UUID strings. Human references use the alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`:
  ticket orders `MQ-XXXX-XXXX`, pitch bookings `ML-XXXX-XXXX`, tickets `TK-XXXX-XXXX`.
- Catalogue text is `Localized = { ar: string; en: string }`; the client picks.
- Lists: `Paged<T> = { items: T[]; total: number; page: number; pageSize: number }`,
  `page` starts at 1, `pageSize` defaults to 20 and is capped at 100.
- Rows of another customer answer `404`, never `403`.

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
- Every `POST`, `PUT`, `PATCH`, `DELETE` must carry the header `X-Maq3ad-Client` (any
  non-empty value such as `web/1`) and must not come from another site (`Origin` /
  `Sec-Fetch-Site` are checked). Otherwise `client_header_required` / `cross_site_blocked`.
- Idempotency: calls that create, pay or cancel take `requestId` (8–64 chars of
  `[A-Za-z0-9_-]`, generated once per user intent). Repeating a call with the same
  `requestId` returns the first result. Double clicks and retries after a lost response are
  therefore safe.
- Optimistic concurrency: mutable resources expose `version: number`; updates send it back
  and get `version_conflict` when it is stale.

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
```

| Method and path | Body | Result |
|---|---|---|
| `GET /auth/session` | – | `{ user: User \| null; serverTime: string }` |
| `POST /auth/guest` | – | `{ user: User }`; creates a guest when there is no session, else returns the current user |
| `POST /auth/register` | `{ name, email, password, phone?, locale, acceptTerms: true, marketingConsent?: boolean }` | `{ user: User }`; a guest session is upgraded in place and keeps its bookings |
| `POST /auth/login` | `{ email, password }` | `{ user: User }`; bookings of the current guest session move to the member |
| `POST /auth/logout` | – | `204` |
| `POST /auth/password/forgot` | `{ email }` | `202` always |
| `POST /auth/password/reset` | `{ email, token, newPassword }` | `204` |
| `POST /auth/email/verify` | `{ userId, token }` | `204` |
| `POST /auth/email/resend` | – | `202` |
| `PATCH /me` | `{ name?, phone?, locale?, marketingConsent? }` | `{ user: User }` |
| `POST /me/password` | `{ currentPassword, newPassword }` | `204`; other sessions are revoked |
| `GET /me/export` | – | a JSON download with everything stored about the user |
| `DELETE /me` | `{ confirm: "DELETE", password?: string }` | `204`; personal data is erased, future bookings are released |

Codes: `invalid_credentials` 401 (also for unknown e-mail and locked accounts),
`email_taken` 409, `invalid_token` 400, `already_member` 409, `password_required` 400.
Passwords: at least 8 characters with a letter and a digit. Marketing consent is never
pre-ticked and never required.

In development only, `GET /api/dev/mailbox?to=` lists the e-mails the server would have sent
(verification, reset, confirmations), so flows can be tested without a mail provider.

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
  salesStatus: SalesStatus; salesOpenAt: string | null; salesCloseAt: string;
  priceFromMinor: number | null;      // cheapest total (price + fee)
  seatsLeft: number | null;           // null unless on sale
  currency: 'EGP';
};

type MatchCategory = {
  id: number; name: Localized; color: string;
  priceMinor: number; feeMinor: number; totalMinor: number; seatsLeft: number;
};

type MatchDetail = MatchSummary & {
  categories: MatchCategory[];
  layoutKey: string; layoutVersion: string; seatCount: number;
  policy: { maxSeatsPerOrder: number; holdMinutes: number; paymentMinutes: number;
            cancelUntilHoursBefore: number; feeRatePercent: number };
  serverTime: string;
};
```

| Method and path | Result |
|---|---|
| `GET /matches?from=&to=&teamId=&competitionId=&status=&page=&pageSize=` | `Paged<MatchSummary>`, ordered by kick-off; `from`/`to` are dates |
| `GET /matches/{slug}` | `MatchDetail` |
| `GET /teams`, `GET /competitions` | arrays, for filters |
| `GET /stadiums/{slug}/layout` | `StadiumLayout` |
| `GET /matches/{id}/seats` | `SeatMapState`; supports `If-None-Match` |

```ts
// The seat order is the canonical order of the layout: seat i belongs to the block whose
// [seatStart, seatStart + seatCount) contains i, and to the row whose range contains i.
type StadiumLayout = {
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

The committed file `packages/seatmap/layouts/grand-oasis.json` is the `StadiumLayout` of the
demo stadium; the server seeds from it and the 3D client rebuilds the same seats from `shape`
and verifies them against `blocks`.

### Holding seats

A hold is the customer's basket for one match. It has **one** deadline, set when the first
seat is held (`holdMinutes`, 10) and not extended by later changes.

| Method and path | Body | Result |
|---|---|---|
| `GET /matches/{id}/hold` | – | `TicketHold`, or `204` when there is none |
| `PUT /matches/{id}/hold` | `{ seats: number[] }` (the complete wanted set) | `TicketHold`; all or nothing |
| `DELETE /matches/{id}/hold` | – | `204` |

```ts
type SeatLine = { seat: number; block: string; row: number; number: number;
                  categoryId: number; priceMinor: number; feeMinor: number };
type Pricing = { subtotalMinor: number; feesMinor: number; totalMinor: number; currency: 'EGP' };
type TicketHold = { matchId: string; seats: SeatLine[]; expiresAt: string;
                    pricing: Pricing; serverTime: string };
```

Codes: `seats_unavailable` 409 (`params.seats`; the previous hold is unchanged),
`invalid_seat` 400, `too_many_seats` 422 (`params.max`), `match_limit_reached` 422
(`params.max`, `params.owned`: seats per customer per match, confirmed orders included),
`sales_not_open` 409, `sales_closed` 409. The fee is `round(price × feeRate)` per seat.

### Orders and tickets

| Method and path | Body | Result |
|---|---|---|
| `POST /ticket-orders` | `{ matchId, requestId, contact: { name, phone }, acceptTerms: true }` | `201 TicketOrder` (`pendingPayment`); turns the whole hold into an order |
| `GET /ticket-orders?page=&pageSize=` | – | `Paged<TicketOrder>` of the customer |
| `GET /ticket-orders/{id}` | – | `TicketOrder` |
| `POST /ticket-orders/{id}/cancel` | `{ requestId, reason?: string }` | `TicketOrder` |
| `GET /tickets/{id}/qr.svg` | – | `image/svg+xml`, owner only |

```ts
type OrderStatus = 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired';
type PaymentInfo = { id: string; provider: 'demo'; status: 'pending' | 'succeeded' | 'failed' | 'refunded';
                     amountMinor: number; currency: 'EGP' };
type Ticket = { id: string; code: string; seat: SeatLine; status: 'valid' | 'used' | 'cancelled';
                usedAt: string | null };
type TicketOrder = {
  id: string; code: string; status: OrderStatus;
  match: MatchSummary; seats: SeatLine[]; pricing: Pricing;
  contact: { name: string; phone: string };
  payment: PaymentInfo | null; paymentDueAt: string | null;
  tickets: Ticket[];                          // filled once confirmed
  canCancel: boolean; cancelDeadlineAt: string | null;
  createdAt: string; confirmedAt: string | null; cancelledAt: string | null;
  version: number; serverTime: string;
};
```

State machine: `pendingPayment → confirmed` (payment succeeded) `| expired` (deadline passed,
seats released) `| cancelled`; `confirmed → cancelled` (by the customer until
`cancelUntilHoursBefore`, by staff any time; the payment becomes `refunded`, seats are
released, tickets become `cancelled`). Codes: `hold_not_found` 409, `hold_expired` 409,
`cancel_window_closed` 409, `order_not_cancellable` 409.

The QR encodes an opaque signed token (`MQT1.<id>.<signature>`); only the server can tell
whether it is valid. Every ticket view shows that the ticket is a demo.

### Payments (demo provider)

`POST /payments/{id}/demo` with `{ outcome: 'succeed' | 'fail', requestId }` returns
`{ payment: PaymentInfo; subject: { kind: 'tickets' | 'pitch'; id: string; status: string } }`.
It stands in for a payment provider's verified callback: success confirms the order or
booking in the same transaction. Codes: `payment_not_pending` 409, `payment_expired` 409.
There are no card fields anywhere.

## 4. Customers: pitches

```ts
type Sport = 'football5' | 'football7' | 'padel' | 'tennis' | 'basketball';
type Surface = 'turf' | 'hard' | 'clay' | 'wood';
type Amenity = 'parking' | 'showers' | 'lights' | 'cafe' | 'lockers' | 'balls' | 'ac' | 'wifi';
type Area = { id: string; slug: string; name: Localized };
type Facility = { id: string; slug: string; name: Localized; area: Area; address: Localized;
                  timeZone: string; amenities: Amenity[] };

type PitchSummary = {
  id: string; slug: string; name: Localized; facility: Facility;
  sport: Sport; surface: Surface; indoor: boolean; players: number;
  priceMinor: number; peakPriceMinor: number;      // per slot, fee not included
  feeRatePercent: number; currency: 'EGP';
};

type PitchDetail = PitchSummary & {
  description: Localized;
  openingHours: { weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; opens: string; closes: string }[];
        // weekday 0 = Sunday; closes may be "24:00" or run past midnight ("02:00")
  peakRules: { weekdays: number[]; from: string; to: string }[];
  slotMinutes: number;                    // 60
  maxSlots: number;                       // 4, consecutive
  policy: { holdMinutes: number; paymentMinutes: number; cancelUntilHoursBefore: number;
            bookAheadDays: number };
  serverTime: string;
};
```

| Method and path | Result |
|---|---|
| `GET /areas` | `Area[]` |
| `GET /pitches?sport=&areaId=&indoor=&q=&page=&pageSize=` | `Paged<PitchSummary>` |
| `GET /pitches/{slug}` | `PitchDetail` |
| `GET /pitches/{id}/availability?from=YYYY-MM-DD&days=7` | `Availability`; `days` 1–14 |

```ts
type SlotStatus = 'free' | 'taken' | 'past' | 'blocked' | 'mine';
type Slot = { startsAt: string; endsAt: string; localStart: string; localEnd: string;
              status: SlotStatus; peak: boolean; priceMinor: number; feeMinor: number };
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
| `POST /pitch-bookings/{id}/checkout` | `{ contact: { name, phone }, players?: number, note?: string, acceptTerms: true, requestId }` | `PitchBooking` (`pendingPayment`) |
| `GET /pitch-bookings?page=&pageSize=` | – | `Paged<PitchBooking>` of the customer |
| `GET /pitch-bookings/{id}` | – | `PitchBooking` |
| `POST /pitch-bookings/{id}/cancel` | `{ requestId, reason?: string }` | `PitchBooking` |
| `POST /pitch-bookings/{id}/reschedule` | `{ startsAt, version, requestId }` | `PitchBooking` (same length; optional feature) |

```ts
type PitchBookingStatus = 'held' | 'pendingPayment' | 'confirmed' | 'cancelled' | 'expired'
                        | 'completed' | 'noShow';
type PitchBooking = {
  id: string; code: string; status: PitchBookingStatus;
  pitch: PitchSummary;
  startsAt: string; endsAt: string; timeZone: string; slots: number;
  lines: { startsAt: string; localStart: string; peak: boolean; priceMinor: number; feeMinor: number }[];
  pricing: Pricing;
  contact: { name: string; phone: string } | null; players: number | null; note: string | null;
  holdExpiresAt: string | null; paymentDueAt: string | null; payment: PaymentInfo | null;
  canCancel: boolean; canReschedule: boolean; cancelDeadlineAt: string | null;
  createdAt: string; confirmedAt: string | null; cancelledAt: string | null;
  version: number; serverTime: string;
};
```

State machine: `held → pendingPayment → confirmed`; `held | pendingPayment → expired`
(deadline) `| cancelled`; `confirmed → cancelled` (customer until `cancelUntilHoursBefore`,
staff any time) `| completed | noShow` (staff, or automatically `completed` after the end).
Two live bookings of one pitch can never overlap: the database refuses the second one.
Codes: `slot_unavailable` 409, `outside_opening_hours` 422, `slot_in_past` 422,
`too_far_ahead` 422, `invalid_slot_start` 422, `too_many_slots` 422 (`params.max`),
`too_many_holds` 422 (a customer may keep two unpaid bookings at a time), `pitch_inactive`
409, `booking_not_payable` 409, `cancel_window_closed` 409, `booking_not_cancellable` 409.
The fee is `round(price × feeRate)` per slot.

## 5. Customers: schedule and calendar

```ts
type ScheduleItem = {
  kind: 'match' | 'pitch';
  id: string;                  // ticket order id or pitch booking id
  code: string;
  status: 'held' | 'pendingPayment' | 'confirmed' | 'completed' | 'cancelled' | 'expired' | 'noShow';
  title: Localized;            // "Al-Shorouk v Al-Marfa" / pitch name
  subtitle: Localized;         // competition and round / sport and facility
  place: { name: Localized; city: Localized };
  startsAt: string; endsAt: string; timeZone: string;   // a match lasts 120 minutes
  quantity: number;            // tickets or slots
  totalMinor: number; currency: 'EGP';
  deadlineAt: string | null;   // hold or payment deadline while unpaid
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
| `POST /me/calendar-feed` | `{ url: string }`: creates or rotates the private subscription link |
| `DELETE /me/calendar-feed` | `204` |
| `GET /calendar/{token}.ics` | public, unguessable, revocable; no personal data beyond the bookings themselves |

## 6. Staff panel (`/api/panel/v1`)

Roles: `admin` (everything) and `staff` (calendar, bookings, orders, check-in). Two-factor
(TOTP) is mandatory before any panel data is served.

| Area | Endpoints |
|---|---|
| Session | `POST /auth/login { email, password }` → `{ twoFactor: 'required' \| 'setupRequired' }`; `POST /auth/2fa/setup` → `{ sharedKey, otpauthUri, qrSvg }`; `POST /auth/2fa/verify { code }` → `{ user: PanelUser; recoveryCodes?: string[] }`; `GET /auth/session`; `POST /auth/logout` |
| Calendar | `GET /calendar?from=YYYY-MM-DD&days=1\|7&facilityId=&pitchId=` → `PanelCalendar`; `GET /calendar/month?month=YYYY-MM&facilityId=` → `{ days: { date; bookings; blocks }[] }` |
| Pitch bookings | `GET /pitch-bookings?q=&status=&pitchId=&from=&to=&page=`; `GET /pitch-bookings/{id}` (with history); `POST /pitch-bookings` (manual: `{ pitchId, startsAt, slots, customer: { name, phone }, paid: boolean, note?, requestId }`); `POST /pitch-bookings/{id}/move { pitchId?, startsAt, version, reason }`; `POST …/cancel`, `…/complete`, `…/no-show` `{ version, reason? }` |
| Blocks | `POST /pitch-blocks { pitchId, startsAt, endsAt, reason }`; `DELETE /pitch-blocks/{id}` |
| Pitches | `GET /facilities`; `GET /pitches`; `PATCH /pitches/{id} { priceMinor?, peakPriceMinor?, active?, openingHours?, version }`; `GET /pitches/overview?days=7\|30\|90` |
| Matches | `GET /matches`; `POST /matches`; `PATCH /matches/{id}` (kick-off, sales window, category prices, status; `version`); `GET /matches/{id}/sales`; `GET /matches/overview` |
| Ticket orders | `GET /ticket-orders?q=&status=&matchId=&page=`; `GET /ticket-orders/{id}`; `POST /ticket-orders/{id}/cancel { version, reason }` |
| Check-in | `POST /check-in { code }` (a ticket code or a scanned token, `matchId?`) → `{ result: 'admitted' \| 'alreadyUsed' \| 'cancelled' \| 'wrongMatch' \| 'invalid'; ticket?: …; usedAt? }` |
| Customers | `GET /customers?q=&page=`; `GET /customers/{id}` |
| Audit | `GET /audit?actor=&action=&from=&to=&page=` |
| Staff | `GET /staff`; `POST /staff`; `PATCH /staff/{id}` (admin only) |

```ts
type PanelUser = { id: string; name: string; email: string; role: 'admin' | 'staff' };
type PanelCalendar = {
  timeZone: string; from: string; days: number; serverTime: string;
  resources: { pitchId: string; name: Localized; facility: Localized; sport: Sport; active: boolean;
               hours: { date: string; opens: string | null; closes: string | null }[] }[];
  events: { id: string; code: string; pitchId: string; startsAt: string; endsAt: string;
            status: PitchBookingStatus; source: 'online' | 'panel';
            customer: { name: string; phone: string } | null; totalMinor: number;
            paid: boolean; deadlineAt: string | null; version: number }[];
  blocks: { id: string; pitchId: string; startsAt: string; endsAt: string; reason: string }[];
};
```

Staff and customers go through the **same** booking rules; a staff move or manual booking
that would overlap is refused with `slot_unavailable` exactly like a customer's. Every panel
write is recorded in the audit log with the actor. The exact panel DTOs beyond the ones above
are documented next to their endpoints as they are built (`docs/api-panel-*.md`).
