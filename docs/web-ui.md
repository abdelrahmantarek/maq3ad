# Customer site: UI kit and shared code

What `apps/web` offers to every feature. Import components by file, for example
`import { Button } from "@/components/ui/button"`; there is no barrel file.
Every component in every state: `/ar/ui-kit` and `/en/ui-kit` (mock mode only).

Contents: [Look](#look) · [Font and pictures](#font-and-pictures) · [Page frame](#page-frame) · [Components](#components) ·
[Booking parts](#booking-parts) · [Texts](#texts) · [Session](#session) ·
[Server clock](#server-clock) · [Formatting](#formatting) ·
[Loading, empty, error](#loading-empty-error) · [Caching in Next 16](#caching-in-next-16) ·
[Search engines](#search-engines) · [Security headers](#security-headers) ·
[Checklist](#checklist-for-a-new-page)

## Look

"Stadium night": dark, quiet surfaces and one lit thing. Turquoise is the lit seat, so use
it for the main action, the selected item and links, and nothing else. Green (`pitch`) is
only for what is about a pitch. One primary button per view.

All raw values live in `src/styles/tokens.css`. Only the project's own scale compiles:

| Kind | Classes |
|---|---|
| Surfaces | `bg-bg` `bg-bg-raised` `bg-surface` `bg-surface-2` `bg-surface-3` |
| Text | `text-text` `text-muted` `text-subtle` |
| Lines | `border-line-soft` `border-line` `border-line-control` (borders that alone show a control) |
| Accent | `bg-accent` `text-accent-ink` (text on it) `text-accent-text` `bg-accent-soft` `border-accent-line` |
| Pitch | `bg-pitch` `text-pitch-text` `bg-pitch-soft` |
| States | `warn` `danger` `success` `info`, each with `-soft`; `warn-line` `danger-line` `danger-solid` |
| Type | `text-xs` to `text-4xl`: a phone's scale below `md`, the page's from `md` up; `font-normal` and `font-bold` only |
| Corners | `rounded-xs` `rounded-control` `rounded-card` `rounded-panel` `rounded-seat` `rounded-full` |
| Shadows | `shadow-raised` `shadow-overlay` `shadow-lit` |
| Breakpoints | `sm` 480, `md` 768 (header replaces the bottom bar), `lg` 1024, `xl` 1280 |

A phone is held close and shows little, so below `md` everything takes the sizes of an app: text
runs at 14px (`text-base`), small print at 12 and 13, headings at 16 to 20 and the largest at 22
to 26; a button is 40px high (the large one 44), a field 44, and the bars are lower. From `md` up
the same classes give the sizes of a page read on a desk: 16px text, 44px buttons, 48px fields, a
52px large button. The two scales are the
`--mq-text-*` and `--mq-leading-*` variables in `tokens.css`; a size is never written into a
component, and `text-[…]` is only for a label that must not grow with the scale. What a finger
presses stays 44px or more on every width, even where the control is drawn smaller (a segment,
a small button): its room to press reaches past its edge.

In plain CSS use the variables (`var(--mq-surface)`, `var(--mq-base)`, `var(--mq-ease)`), and
`var(--mq-text-base)` with `var(--mq-leading-base)` for a size of the scale.
Motion durations become `0s` with reduced motion, so never write a raw duration.
Spacing uses Tailwind's numeric scale. Named widths: `max-w-prose` `max-w-narrow` `max-w-shell`;
`max-w-md` and friends do not exist, use `max-w-112` (numbers are quarter rems).

Utilities: `shell` (centred column), `link` (link in running text), `flip-rtl` (arrows),
`above-nav` (bottom edge above the phone's bar), `short:` (a phone on its side).

RTL: write `ms-` `me-` `ps-` `pe-` `start-` `end-` `text-start`, never left and right.
`<ChevronEndIcon>` and `<ArrowEndIcon>` already point with the reading direction.

## Font and pictures

**Alexandria**, one family drawn for Arabic and Latin together, by Mohamed Gaber and Julieta
Ulanovsky. Copyright 2022 The Alexandria Project Authors, under the
[SIL Open Font License 1.1](https://github.com/google/fonts/blob/main/ofl/alexandria/OFL.txt),
which allows commercial use and serving it from our own address (checked on 2026-12-24).
`next/font` downloads it from Google Fonts while building; the font files are not in the
repository, and visitors get them from this site only.

Until it arrives the page is drawn in a font the device already has, scaled in
`styles/fallback-fonts.css` to Alexandria's widths, so that lines break in the same places and
nothing moves. Those numbers belong to this font and these two weights: a new font or weight
needs new ones. `e2e/core-font.spec.ts` watches over it.

**The stadium on the home page** (`src/assets/hero-stadium.jpg`) and the pictures for shared links
(`public/og`) are our own: drawn once with three.js from the geometry of the made-up stadium in
`packages/seatmap`, with one seat lit. No photograph, no real stadium and nothing by anybody
else is in them.

**The sign of the Saudi riyal** (`src/components/ui/riyal-sign.tsx`) is the icon `saudi-riyal` of
[Lucide 0.500.0](https://github.com/lucide-icons/lucide/blob/0.500.0/icons/saudi-riyal.svg), with a
slightly heavier line. Its licence asks for this notice in every copy:

> ISC License. Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of
> Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.
>
> Permission to use, copy, modify, and/or distribute this software for any purpose with or without
> fee is hereby granted, provided that the above copyright notice and this permission notice appear
> in all copies.
>
> THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS
> SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE
> AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
> WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT,
> NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE
> OF THIS SOFTWARE.

## Page frame

The root layout provides header, bottom bar, footer, demo strip, toasts, session and the
`common` texts. A page returns exactly one `<Page>`:

```tsx
import { Page, PageHeader, Section } from "@/components/ui/page";

<Page>
  <PageHeader title={t.title} intro={t.intro} action={<LinkButton …/>} />
  <Section title={t.upcoming} action={<Link className="link" …/>}>…</Section>
</Page>
```

| Component | Props |
|---|---|
| `Page` | `width`: `"shell"` (default), `"prose"`, `"narrow"` (one form), `"bleed"`; `immersive` hides footer, bottom bar and demo strip (the "Demo" badge stays) and is meant for the 3D picker |
| `PageHeader` | `title` (the only `h1`), `intro`, `action`, `back` |
| `Section` | `title` (`h2`), `intro`, `action`, `id` |
| `ActionBar` | Total and main button: sticks above the bottom bar on phones, an ordinary block from `md` up. The box around it has to start at the top of the page on a phone (a child of `Page`, or `max-md:contents` on what is between), or it is out of sight until the visitor scrolls |

Sizes to respect: sticky things start at `top-(--mq-header-h)`; the phone's bottom bar takes
`--mq-bottom-inset`. The header row, the payment bar and the bottom bar are lower on a phone
(`--mq-header-row`, `--mq-pending-h`, `--mq-nav-h`): use the variables, never their numbers. A full-height screen is `h-[calc(100dvh-var(--mq-header-h))]` with
`immersive`.

The bottom bar hides while a text field has the focus, since an open keyboard would lift it into
the form. The rule is in `globals.css` and covers every field that can be typed in; its room stays
reserved, so nothing moves. Pages change softly inside the site only (`PageTransition`, already in
`Page`); the first load does not animate.

Wide screens are designed as a website: columns, a side column for the summary, dialogs in
the centre. Do not stretch the phone layout.

The slots `AccountMenu` (header) and `PendingBar` (hangs under the header) are already placed;
fill the file in your feature. Both may render `null`. `AccountMenu` should keep a fixed size
(`size-11`) while the session loads so the header does not shift.

The payment bar marks itself with `data-pending-bar`, is `--mq-pending-h` high and moves the
page down by that much, so it never lands on a button someone is about to press. While it is
there `--mq-header-h` inside the page counts it: a sticky column that starts at
`var(--mq-header-h)` stays clear of it without doing anything.

On the home page `HomeNextUp`, `HomeMatches` and `HomePitches` stand in this order between the
hero and "How it works". They are part of the prerendered page: read public data in a
`"use cache"` function and the visitor's in the browser. There is no `<Suspense>` around them,
because a large one is sent after the rest of the page and pushes it down when it arrives.
`HomeMatches` and `HomePitches` render a `Section`; the space between sections comes from the
page.
`HomeNextUp` brings its own bottom margin, because most visitors never see it, and holds its
height while it loads for visitors who have a session.

## Components

### Buttons — `ui/button`

```tsx
<Button onClick={save} busy={saving} icon={<TicketIcon />}>{t.save}</Button>
<LinkButton href={localePath(locale, "/matches")} variant="secondary">{t.matches}</LinkButton>
<IconButton label={t.close} icon={<CloseIcon />} onClick={close} />
```

`variant`: `primary` (default), `secondary`, `ghost`, `danger`. `size`: `sm` (36px), `md` (40px
on a phone, 44px from `md` up), `lg` (44px on a phone, 52px from `md` up). What is drawn under
44px still takes a finger on 44px.
`block` fills the width. `busy` shows a spinner, keeps size and focus, and ignores presses.
Use `LinkButton` whenever the address changes. `buttonClass(variant, size)` dresses other
elements. `type` is `"button"` unless you pass `type="submit"`.

### Fields — `ui/field`, `ui/phone-input`

```tsx
<Input label={t.email} type="email" dir="ltr" autoComplete="email" error={errors.email} hint={t.emailHint} />
<Select label={t.sport} value={sport} onChange={…}><option …/></Select>
<Textarea label={t.notes} optional />
<Checkbox label={t.remember} checked={on} onChange={…} error={…} />
<RadioGroup label={t.surface} value={value} onChange={setValue} options={[{ value, label, hint }]} />
<PhoneInput label={t.phone} name="phone" value={phone} onChange={setPhone} error={errors.phone} />
```

`label` is required on all; `hideLabel` keeps it for screen readers only. Filters that name
themselves by their first choice ("All teams") hide it, so that a row of them stays short on a
phone. Fields are 44px high on a phone and 48px from `md` up; on the iPhone their text stays at
16px, because Safari zooms the page into a smaller field and does not zoom back. `error` marks the
field, ties the message to it and announces it. Fields are required unless `optional`.
`start` puts an icon inside an `Input`, `end` one `<IconButton>` (show the password, clear the
search); `locked` with `readOnly` shows a lock. Native
attributes and `ref` pass through. Numbers, e-mails and codes take `dir="ltr"`.
Focus the first wrong field on submit; put `noValidate` on the form.

`PhoneInput` is a country and a number. Its value is one text, `+966 050 123 4567`;
`normalizePhone` from `@/lib/phone` turns it into what is stored, or `null`. It has a module of
its own, `ui/phone-input`, because it brings the list of countries: never import it from, or
export it through, a module that pages without a phone field use.

### Dialog — `ui/dialog`

```tsx
<Dialog open={open} onClose={() => setOpen(false)} title={t.cancelTitle} description={t.cancelText}
  footer={<><Button variant="danger" …/><Button variant="ghost" …/></>}>
  …
</Dialog>
```

The only dialog: a window in the centre on wide screens and a sheet from the bottom on
phones. `placement="side"` is a panel along the end edge on wide screens. `size`: `sm`, `md`,
`lg`. `dismissible={false}` while a request runs. Focus, Escape, scroll lock and closing when
the visitor leaves the page are handled. First button in `footer` is the main one.

### Messages

| Component | Use |
|---|---|
| `toast({ message, tone, action, duration })` from `ui/toast` | What just happened. `tone`: `neutral`, `success`, `info`, `danger` |
| `Notice` from `ui/notice` | Something to know at this point of the page. `tone`: `info`, `success`, `warn`, `danger`; `title`, `action`; `live` announces one that appears after an action |
| `EmptyState` from `ui/empty-state` | `icon`, `title`, `children`, `action`, `headingLevel` |
| `ErrorState` from `ui/error-state` | `error`, `onRetry`, `busy`, `title`, `action` |
| `useErrorText()` from `ui/error-state` | `toast({ message: errorText(error), tone: "danger" })` |

### Showing things

| Component | Use |
|---|---|
| `Card`, `CardLink` from `ui/card` | `Card` takes `as` and `padded`; `CardLink` is one link, with nothing pressable inside |
| `Badge`, `StatusPill` from `ui/badge` | `tone`: `neutral` `accent` `success` `warn` `danger` `info` `pitch` |
| `Price` from `ui/price` | `minor`, `currency`, `locale`. Always the total, fee included. Draws the riyal's sign left of the figure in both languages, a third of its height away from it, as the central bank's rules for the sign ask; a currency other than SAR is written out. Every price on screen goes through it, inside a sentence with `RichText`. `formatMoney` is for labels, titles and options only |
| `DateTime` from `ui/date-time` | `iso`, `timeZone` (of the venue), `locale`, `format`, `showZone` for deadlines |
| `RichText` from `ui/rich-text` | A sentence with components in its placeholders: `<RichText text={t.x} values={{ total: <Price …/> }} />` |
| `Countdown` from `ui/countdown` | `to`, `variant`: `"clock"` or `"board"`, `onEnd`, `announce` |
| `Segmented`, `SegmentedLinks`, `Tabs` from `ui/segmented` | Values in place; addresses; panels of one subject |
| `Pagination` from `ui/pagination` | `path`, `query`, `page`, `pageSize`, `total`. Works from a server component |
| `Skeleton`, `LoadingRegion` from `ui/skeleton` | See [Loading](#loading-empty-error) |
| Icons from `ui/icons` | 1.25rem unless given a size class. Decorative: the words next to them carry the meaning |

There is no image content in the API, so there is no image viewer. If photos of pitches are
ever added, build one shared viewer here first.

## Booking parts

Both checkouts use the same parts, so they feel like one product. Folder
`components/booking`. All need the root layout's providers only; their texts are in `common`.

```tsx
"use client";
const contact = useContactForm();
const consent = useConsentForm();

async function submit() {
  // Both, so that every mistake shows at once; the contact last, so that the focus ends up
  // on the first field that is wrong.
  const acceptance = consent.validate();
  const who = contact.validate();
  if (!who || !acceptance) return;
  try {
    await ensureSession();
    const order = await api.checkout({ contact: who, acceptance, requestId });
    contact.clear();
  } catch (error) {
    if (consent.handleError(error)) return;   // terms_outdated
    contact.showServerErrors(error);          // validation_failed, next to the fields
    toast({ message: errorText(error), tone: "danger" });
  }
}

<ContactFields form={contact} />
<ConsentCheckbox form={consent} />
```

| Component | Props and behaviour |
|---|---|
| `useContactForm()` + `ContactFields` | Demo mode: no fields, only a notice that the booking gets a sample name and phone picked by the server; `validate()` returns a stand-in. Otherwise prefilled from the user and kept for the tab until `clear()`. `validate()` returns the phone in E.164 |
| `useConsentForm()` + `ConsentCheckbox` | Empty box for terms, cancellation and age; a second one when `legal.transferConsentRequired`. `validate()` returns the contract's `acceptance`. Registration uses it too, through `alsoCheck` of `useForm` |
| `CancellationNotice` | `kind`: `"tickets"` or `"pitch"`, `totalMinor`, `deadline` (`cancelDeadlineAt`), `timeZone`, `cancellable` (`cancellableAfterPayment`), `hoursBefore` (pitches). Place it right above the pay button |
| `PriceSummary` | `lines: { key, label, detail, totalMinor }[]`, `pricing` from the API, `title` |
| `HoldTimer` | `expiresAt`, `kind`: `"hold"` or `"payment"`, `onExpire`, `expiredAction`, `compact`. Turns into an explanation at the end |
| `DemoPayPanel` | `totalMinor`, `onPay(outcome, requestId)` resolving to `"paid"` or `"declined"`, `beforePay`, `disabled`. A retry after a lost answer reuses the same `requestId`; double presses are ignored |
| `BookingStatusPill` | `status` of an order or a booking. A hold that ended before it was confirmed is `expired` ("Not completed") even when the server calls it `cancelled`, and no amount stands beside it |

Rules: nothing here has, or may get, a card field or a payment logo. Figures come from the
API; components never add prices up.

## Texts

Texts live in `src/i18n/{ar,en}/<namespace>.ts`; the English file is typed as the Arabic one,
so a missing text does not compile. No text inside components.

Server components read the dictionary:

```tsx
const { matches: t, common } = await getDictionary(locale);
```

Client components read what a provider above them passed. The layout passes `common`; a
feature wraps its own client part once and sends only its namespace to the browser:

```tsx
// server component
<MessagesProvider locale={locale} messages={{ matches: dict.matches }}><MatchFilters /></MessagesProvider>

// client component
const t = useMessages("matches");
const locale = useLocale();
```

Providers nest and add up. Never import `@/i18n/ar` or `getDictionary` in a client component:
it would ship both languages.

Sentences with values use placeholders: `fill(t.page, { page })` for text, `<RichText>` for
components. Counted nouns use `plural(locale, n, { one, two, few, many, other })`; Arabic
needs all of them. Do not build sentences from pieces.

Links: `localePath(locale, "/matches")`, always.

## Session

```tsx
const { status, user, demo, legal } = useSession();
await ensureSession();       // before the first action that needs a session (hold, checkout)
await refreshSession();      // after something changed on the server
setSessionUser(user);        // with the user an auth call returned; null after signing out
```

- `status`: `"loading"`, `"ready"`, `"error"`. Prerendered HTML is always `"loading"`, so
  reserve space and do not flash "signed out".
- Opening a page never creates a session; `ensureSession()` creates a guest, once, even when
  called in parallel. It throws `ApiError`.
- `demo` is `true` until the server says otherwise.
- Signing in or out in one tab updates the others.
- `TERMS_VERSION` (`lib/legal.ts`) is what visitors read and what is sent. It must equal the
  server's `legal.termsVersion`.

Mock mode keeps the user in `mockKeys.user`. To try another deployment, set
`localStorage["mq-mock:session-config"]` to JSON such as
`{"demo":false,"legal":{"dataCountry":"DE","transferConsentRequired":true}}` and reload.

## Server clock

The device's clock is never trusted. The API client corrects the offset from every answer
that carries `serverTime`; nothing to do in features.

- `useNow()` in components: milliseconds, every second, and `null` until the page is live.
  Render reserved space for `null`. A component that counts to a moment passes it,
  `useNow(expiresAt)`, so that ten minutes that begin now never read 10:01.
- `serverNow()` in event handlers and mocks. Never while rendering.

Countdowns show only real deadlines from the API.

## Formatting

`lib/format.ts`: `formatMoney`, `formatNumber`, `formatInstant(iso, timeZone, locale, style)`,
`formatDay("2026-12-23", locale, style)`, `localDateOf(iso, timeZone)`, `countryName`.
Styles: `date` `dateLong` `time` `dateTime` `dateTimeLong` `weekday` `dayMonth` `monthYear`.
`lib/phone.ts`: `normalizePhone`, `formatPhone`, `toLatinDigits`. Phones, codes and references
go inside `<bdi dir="ltr">`.

## Loading, empty, error

- **Content that is the same for everyone** (matches, pitches) is rendered on the server from
  a cached read. No skeleton in front of it.
- **Content of the visitor** is fetched in the browser inside space that is already reserved:
  skeletons of the real size inside `<LoadingRegion label={common.ui.loading}>`.
- **Empty** is an `EmptyState` that says what would be here and how to get it.
- **Failed** is an `ErrorState` with `onRetry`, in place of the part that failed, never the
  whole page. Actions that fail say so next to the button or in a toast, and keep the input.
- A refetch keeps the old content on screen; skeletons are for the first load only.

`app/[locale]/error.tsx`, `not-found.tsx` and the catch-all route give every feature a crash
page and a 404 inside the site's frame. Call `notFound()` for an unknown match or pitch.

## Caching in Next 16

`cacheComponents` and `partialPrefetching` are on. Read the guides shipped in
`node_modules/next/dist/docs` before relying on memory.

1. Every page is prerendered. Anything that needs the request (`searchParams`, unknown
   `params`, `cookies()`) must sit inside `<Suspense>` with a fallback of the same size, or
   the build fails.
2. Public data is read in a function marked `"use cache"` with `cacheLife(…)` and
   `cacheTag(…)`. Never cache anything that depends on the visitor.
   The API clears them when staff change something, see below.
3. No `new Date()`, `Date.now()`, `Math.random()` or `crypto` while rendering on the server:
   the build fails. Use `useNow()` in a client component.
4. `usePathname()` and `useSearchParams()` need `<Suspense>` on pages with unknown params.
5. Pages you leave are hidden, not removed, and keep their state for a while. Close menus and
   sheets when they are hidden (`Dialog` does), and do not assume an effect runs only once.
   In browser tests use `getByRole`, which skips hidden pages; a bare `h1` finds two.
6. `<Link>` prefetches the page's shell when it comes into view. Do not add `prefetch={true}`
   to lists.
7. The React compiler is on: skip `useMemo` and `useCallback` unless a value must be stable
   for an outside library.
8. Heavy libraries load on first use with `next/dynamic` or `import()`. three.js must never
   reach a page that does not draw the stadium.

### Clearing the cache from the API

`POST /internal/revalidate` lets the API clear cached pages the moment staff change a pitch or
a match. It is a message between the two servers; the browser never calls it.

```http
Authorization: Bearer <REVALIDATE_SECRET>
Content-Type: application/json

{ "tags": ["matches", "match:north-v-south"] }
```

- Tags: `pitches`, `matches`, `pitch:<slug>`, `match:<slug>`, up to 20 in one message. A new
  kind of public data needs its tag in `lib/revalidation.ts`, or the message is refused.
- Answers: `204` cleared, `400` unknown tag or malformed body, `401` missing or wrong secret,
  `404` no `REVALIDATE_SECRET` in the environment.
- The data expires at once (`{ expire: 0 }`), so the next visitor waits for the new page and
  nobody is shown the old one. A page already open in a browser changes on its next visit.
- The secret is read when the server starts. On a public site it needs 32 characters or more.
- Several site servers behind one address each keep their own cache: send it to every one.

## Search engines

Only the home page and the legal pages are indexed. Use `pageMetadata` in every page:

```tsx
export async function generateMetadata({ params }) {
  const { locale } = await params;
  return pageMetadata({ locale, path: "/matches", title: t.title, description: t.intro });
}
```

`index` is `false` unless given. Everything under the paths in `lib/security-headers.ts`
(`privatePaths`) also answers with `X-Robots-Tag: noindex`. Never add `Event` or `Offer`
structured data: the matches are made up.

`robots.txt` closes a copy that runs on localhost and opens a public one. It does not block
the pages above: a crawler must be able to open them to read `noindex`. The share pictures
are `public/og/ar.jpg` and `en.jpg` (1200 × 630).

## Legal pages

The texts are in `i18n/*/legal.ts`, one `LegalDocument` per page, drawn by
`components/legal/legal-page.tsx`. They say what the platform does, so a change in behaviour
is a change here in the same commit:

- **A rule or a retention period changes on the server:** change `statedRules` in
  `lib/legal.ts` and read the sentences that use it.
- **A new cookie or storage key:** add it to the cookies page. `lib/legal.test.ts`
  looks for `mq:` and `mq_` names in the code and fails when one is missing there.
- **A new kind of personal data:** add a row to the privacy page, next to `docs/data-map.md`.
- **The meaning changes:** raise `TERMS_VERSION` and `LEGAL_UPDATED`, and the server's
  `Legal:TermsVersion` with them. Visitors are then asked to accept again.

The operator's name, address for questions and hosting country come from the environment
(`SITE_OPERATOR_NAME`, `SITE_CONTACT_EMAIL`, `SITE_HOSTING_COUNTRY`), never from the
repository. A build for a public address stops when one is missing.

## Security headers

Set in `next.config.ts` from `lib/security-headers.ts`. The content security policy allows
this origin only: no foreign scripts, fonts, images, frames or requests. Two things to know:

- `script-src` keeps `'unsafe-inline'` because pages are prerendered and Next writes its page
  data as inline scripts. A nonce needs a render per request and cannot be combined with
  prerendered shells; hashes would change with every page and every revalidation. Inline
  event handlers stay blocked (`script-src-attr 'none'`), and nothing in the site uses
  `dangerouslySetInnerHTML`; keep it that way. The site has one inline script of its own,
  `lib/language-script.ts`: a constant, with nothing from a visitor or the API in it.
- Workers and images may come from `blob:` (3D scene, downloads). Anything else that a
  library asks for is a reason to look for another library.

## Checklist for a new page

- One `<Page>`, one `h1`, headings in order; `pageMetadata` with a title.
- 320, 360, 390, 768, 1024 and 1440 wide, both languages, text at 130%: nothing cut,
  overlapping or scrolling sideways.
- Everything works with the keyboard, focus is visible, targets are at least 44px.
- State is in words, not only in colour.
- The network tab shows no other origin, and the console is clean.
- Loading, empty, error, expired and offline each looked at once.
