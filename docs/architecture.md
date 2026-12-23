# Architecture

One repository, three applications and one package:

```
apps/api        .NET 11 web API (PostgreSQL), one project with a folder per domain
apps/web        Next.js customer site (Arabic and English)
apps/admin      React + Vite staff panel
packages/seatmap  the 3D seat picker (Three.js); runs alone and inside apps/web
docs/           this file, the API contract, per-domain notes
deploy/         container files (added when the platform is deployed)
```

The browser only ever talks to its own origin: `/api/*` is forwarded to the API by the site
(Next.js rewrites in development and production; a reverse proxy may do the same). Sessions
are `HttpOnly` cookies. `docs/api-contract.md` is the contract between server and clients.

## Server (`apps/api`)

Solution `Maq3ad.Platform.slnx`: `src/Maq3ad.Platform.Api` and
`tests/Maq3ad.Platform.Api.Tests` (xUnit, real PostgreSQL). `net11.0`, nullable enabled,
warnings are errors.

### Shape of a domain

```
<Domain>/
  <Domain>Entities.cs        EF entities and status constants
  <Domain>Contracts.cs       request/response records (the contract's types)
  <Domain>Errors.cs          ErrorDef values (code, status, Arabic and English text)
  <Domain>Rules.cs           pure rules and the state machine (unit-tested)
  <Domain>Service.cs         scoped services holding the logic; return results, not exceptions
  <Domain>Controller.cs      thin `sealed` controllers for /api/app/v1
  <Domain>PanelController.cs thin controllers for /api/panel/v1
  <Domain>Setup.cs           `Add<Domain>(IServiceCollection, IConfiguration)`
Data/PlatformDbContext.<Domain>.cs   DbSets and fluent model configuration (partial class)
```

Domains: `Auth` (accounts, sessions, consents), `Payments`, `Schedule`, `Matches` (catalogue,
stadium layouts), `Ticketing` (holds, orders, tickets, check-in), `Pitches` (facilities,
availability, bookings, blocks, panel calendar), `Panel` (staff sign-in and two-factor, staff
accounts, customers, audit viewer). Cross-cutting: `Common/`, `Errors/`, `Http/` (surfaces,
request rules, rate limits, security headers), `Audit/`, `Demo/`, `Dev/`, `Data/`.

### Rules every domain follows

1. Expected failures are values: a service returns `Result<T>` carrying an `ErrorDef`; the
   controller turns it into `application/problem+json`. Exceptions are for bugs.
2. Each error is defined once with a stable `snake_case` code and both languages.
3. Every customer query starts from the signed-in user's rows; another customer's row is 404.
4. Time comes from the injected `TimeProvider`. Instants are `DateTimeOffset` in UTC; local
   calendar values are `DateOnly`/`TimeOnly` interpreted in the place's IANA time zone, and a
   local date and time are always converted together (never "midnight plus an offset").
5. Money is `long` in the smallest unit. Prices are computed on the server only.
6. The database has the last word on races: unique keys, exclusion constraints and
   conditional updates decide; a pre-check only exists to give a clear message.
7. State changes go through an explicit state machine and are never deleted; each one writes a
   history row with the actor.
8. Create, pay and cancel calls are idempotent through `requestId` and a unique index.
9. Mutable rows carry `Version` (an `int` concurrency token); a stale write is a 409.
10. No endpoint is reachable without authentication unless it is explicitly marked public.

### Extension points (they keep parallel work from colliding)

| Need | Mechanism |
|---|---|
| Register a domain's services | `Program.cs` already calls `Add<Domain>()`; fill your `<Domain>Setup.cs` |
| Map a domain's tables | `partial void Configure<Domain>(ModelBuilder)` declared in `PlatformDbContext`, implemented in your partial file |
| SQL that EF cannot express | `migrationBuilder.Sql(…)` in the migration that needs it |
| Development data | implement `IDevelopmentSeeder` |
| Items of "my schedule" | implement `IScheduleSource` |
| Something that can be paid | implement `IPaymentSubject` |
| A change visitors see on prerendered pages | `ISiteCache.Invalidate(tags)` next to the write; it is sent after the commit |
| Holds and deadlines | implement `IExpiring` (called by the expiry worker) |
| Account export, erasure, guest-to-member merge | implement `IAccountDataSource` |
| Names, phones and free text from people | pass them through `IDemoMode` before storing |
| A consent given at checkout | record it with `IConsentLog` |
| Something staff did or looked at | record it with `IAuditLog` |

The exact signatures, with an example for each, are in `docs/api-extending.md`.

**Every change of the model needs a migration** (`docs/api-extending.md` has the command); a test fails
without one. Development, test and deployed databases are all built by the same migrations, and
those include the exclusion constraint and the triggers, so that no way of applying them can leave
the protections out. Nothing migrates by itself when the application starts: `db migrate` does it, and
`/api/health/ready` answers `503` until it has run.

### Database

PostgreSQL 17, schema `platform`, EF Core default (PascalCase, quoted) names, plural tables,
`HasMaxLength` on every string, statuses stored as text from constants. Extensions:
`btree_gist` (exclusion constraints). Local development uses the `maq3ad-dev-db` container on
`127.0.0.1:54339`; tests create and drop throw-away databases.

## Customer site (`apps/web`)

Next.js (App Router), TypeScript `strict`, Tailwind, pnpm. Locale is the first path segment
(`/ar`, `/en`); Arabic is the default. Public pages are prerendered and revalidated; anything
about the signed-in visitor is fetched in the browser into reserved space.

```
src/app/[locale]/…        routes
src/components/ui/        shared primitives (one of each: button, field, dialog/sheet, toast…)
src/features/<feature>/   components/, api/{types,http,mock}.ts, domain/ (pure, tested)
src/lib/                  api client core, formatting, time, session
src/i18n/                 typed dictionaries, one file per feature and language
src/styles/               tokens (colours, type, motion) – the only place for raw values
```

- One HTTP client (`src/lib/api`): adds the client header, turns `Problem` into a typed error,
  never retries a write with a new `requestId`.
- Features meet through slots, not imports of each other's internals: the home page mounts
  `features/matches/components/HomeMatches`, `features/pitches/components/HomePitches` and
  `features/schedule/components/HomeNextUp`; the header mounts
  `features/auth/components/AccountMenu` and `features/schedule/components/PendingBar`. Each
  slot belongs to its feature and takes `{ locale }`.
- How to use the shared primitives, the session and the server clock: `docs/web-ui.md`.
- `NEXT_PUBLIC_API_MODE=mock` swaps each feature's `http.ts` for its `mock.ts` so screens can
  be built and tested without the server; `live` is the default.
- Text lives in dictionaries, never in components. Numbers, money and dates go through one
  formatting module (`ar-EG` / `en-GB`, week starts on Saturday, times shown in the place's
  time zone).
- Motion is CSS and the Web Animations API with View Transitions; reduced motion is honoured.

## Staff panel (`apps/admin`)

React + Vite + React Router, same tokens and formatting rules, talks to `/api/panel/v1`
through the dev-server proxy. Never indexed; two-factor is mandatory.

## Local ports

| | site | API |
|---|---|---|
| integration (this checkout) | 5300 | 5320 |
| staff panel | 5310 | 5320 |
| seat picker on its own | 5183 | – |
