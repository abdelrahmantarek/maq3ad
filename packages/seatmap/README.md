# Seat picker

Pick a seat in a 3D stadium, see the view from it, and book it.

The picker is a component. The customer site mounts it on the seats page of a
match and gives it the stadium, the prices and a way to reach the server. It
also runs alone (`pnpm dev`) as a demo with placeholder data: bookings are then
stored in the visitor's own browser, and checkout takes no real payment.

## Using it

```ts
import { mountSeatPicker, SeatSession } from '@maq3ad/seatmap';
import '@maq3ad/seatmap/styles.css';

const session = new SeatSession(layout.seatCount, source, { limit: 6 });
const picker = mountSeatPicker(element, { lang, session, stadium, match, categories, currency, maxSeats, onCheckout });

await picker.ready; // false when there is no WebGL, see onFailure
picker.destroy();   // the page, WebGL, listeners and timers
session.close();
```

- `element` needs a size and `position: relative`; the picker fills it. Sizes and
  breakpoints follow that element, not the window, and the font is inherited.
- All class names start with `sm-` and every style is below `.sm`. Colours, shape and motion
  are the page's own `--mq-*` properties, with a fallback for a page without them.
- `picker.slot` and `picker.about` are empty places for the caller: a countdown beside the
  seats that are kept, and words on the match.
- Colours of categories are data and may be pale. `onLight(color)` is the shade of one that
  stands out on the light paper; the scene, the buttons and the maps all use it.
- `SeatSource` is the adapter to the server: availability as a bitset with the
  visitor's own seats, and a basket that is replaced as a whole. `SeatSession`
  polls it, follows changes from other tabs and lets go of the seats when the
  server's deadline passes. Throw `HoldRefused` with the seats that were lost.
- `StadiumLayout` (see `layouts/`) is rebuilt in the browser and compared with
  what was sent. Seats are sold by index, so a mismatch is refused, not shown.
- `@maq3ad/seatmap/core` has the session without the picture, for a list of
  seats. Three.js is only downloaded once a picker is mounted, or a little
  earlier with `preloadStadium()`, while the data is still on its way.
- `@maq3ad/seatmap/design` makes stadiums: a template and a few numbers become
  blocks, seats per row and a map (`planStadium`), a suggestion of what to sell each
  block as (`suggestUse`), and the document the server would store (`draftLayout`).
  It is plain arithmetic, fast enough to run on every keystroke, and a design that
  breaks a limit comes back with keyed `problems` and something to draw all the same.
- `@maq3ad/seatmap/preview` shows a stadium in 3D without a match or prices, for whoever
  is designing it (`mountStadiumPreview`). It brings the 3D code with it: load it with
  `import()` when there is something to show.
- A block whose category has no price in this match is there to look at only. It reads
  "not on sale", its seats cannot be chosen and nobody sits in them. Blocks marked for
  visiting supporters say so, and the best view is only looked for there by visitors who
  open one.
- The picker never adds prices up: totals come from the hold.
- Amounts in riyals take the riyal's sign, left of the figure in both languages; any other
  `currency` is written out. The drawing's notice is in `THIRD-PARTY-NOTICES.md`.

## Features

- 3D stadium with ~50,000 individually selectable seats on three tiers
- Three levels: whole stadium, block, and the view from a single seat (360° look-around),
  with the nearest free seat on either side one press away
- On a phone the stadium has the screen: a row of categories over it, one bar below that
  changes with each step, and everything else on a sheet. Larger screens have the panels in a
  column beside the picture
- All of the stadium stays on an upright screen while it turns
- View score (0–100) per seat; pressing categories lights them up and narrows the best view
- Finds the best neighbouring seats for groups of 1–6, in the stadium or in a block
- Seats are selected one at a time, also across an aisle, and then added together or
  looked from first; on touch screens the first tap brings seats close enough for a finger
- Chairs with numbered rows up close: free, sold, selected, in-basket and booked
  seats are told apart at a glance
- Touch: drag to turn, pinch to zoom, then drag to move and twist to turn
- One step back at a time, from the view to the seat, its block and the stadium: every step
  is an entry of the browser's history (`ui/steps.ts`), so the browser's own button and that
  of the page around the picker do the same
- Basket (up to 6 seats) that survives a reload, demo checkout and demo tickets
- "My bookings" reopens earlier tickets and the view from each seat
- Arabic (RTL) and English, mouse and touch, laid out for phones from 320 px,
  phones held sideways, tablets and desktops
- Mini-map and buttons give a keyboard path to every block and to free seats

## Stack

Vite, TypeScript and Three.js. No UI framework.

## Getting started

```bash
pnpm install
pnpm dev
```

## Scripts

| Command | Purpose |
|---|---|
| `pnpm dev` | Local dev server |
| `pnpm build` | Type-check and build to `dist/` |
| `pnpm preview` | Serve the production build |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript only |
| `pnpm test` | Unit tests (Vitest) |

## Project layout

```
src/
  index.ts, core.ts,
  design.ts, preview.ts  what other packages may import
  data/seatSession.ts    availability, basket and deadline, in step with a SeatSource
  domain/                seat layout, bitset, view score, selection (pure, tested)
    layout.ts            the bowl of the first stadium: never changes a seat again
    stands.ts            seats of every other stadium, on straight and curved stands
    layoutExport.ts      both kinds as the server stores them, checked and rebuilt
    design.ts            templates, limits and suggestions
  colour.ts              categories' colours on light paper
  scene/                 Three.js scene, picking, ambient match
    palette.ts           every colour, light and material value: nothing else spells one out
    environment.ts       sky, ground, haze and lights
    structure.ts         pitch, steps, walls, roof, screens
    company.ts           the people around the seat one looks from
    framing.ts           where the camera stands and how far it may go
  ui/                    the picker: panels, basket, steps of the back button
  i18n/                  Arabic and English strings
  styles/picker.css      styles of the picker
  config/venue.ts        placeholder venue and match of the demo
  standalone/            the demo page around the picker
layouts/                 stadiums as the server stores them; `<key>.design.json` is what the panel's
                         builder made one from
tests/
  fixtures/stadiums/     one stadium of every kind, also read by the API and the panel;
                         `pnpm test -u` writes them again after an intended change
```

## Configuration

There are no environment variables and no secrets. The stadium, the match and
the prices of the demo live in `src/config/venue.ts`.
