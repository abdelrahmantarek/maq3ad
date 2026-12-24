# Maq3ad staff panel

The daily desk of the platform: the pitch calendar, bookings, ticket orders, match sales, the gate and
the stadiums.
React, Vite, React Router and Tailwind. Arabic and English, dark and light, phones to wide screens.

```bash
pnpm install          # from the repository root
cp .env.example .env.local
pnpm dev
```

`/api/panel` is forwarded to the API server named in `API_INTERNAL_URL`, and in development also
`/api/dev/totp`, where "Fetch the code" asks for the second factor. No other part of the API can be
reached through the panel.

With `VITE_API_MODE=mock` the panel keeps a small sample database in the browser instead and needs no
server. Any password of 8 characters works, and "Fetch the code" on the sign-in page fills in the
second factor. Sample accounts:

- `admin@maq3ad.test` and `staff@maq3ad.test`
- `gate@maq3ad.test`: a new account, which sets up its second factor and replaces its temporary
  password before the panel opens

## Layout

- `src/features/<name>`: one folder for each section. `api/types.ts` is the contract, `api/http.ts`
  calls the server and `api/mock.ts` answers from the sample database; `api/index.ts` picks one.
- `src/features/stadiums`: the stadium builder. `builder.ts` holds its rules without any screen, and the
  shapes, limits and the map come from `@maq3ad/seatmap/design`. The 3D picture is large, so only
  `Preview3d.tsx` imports it, when somebody asks for it; keep it out of every other file.
- `src/mock`: the sample database and the rules it shares between sections. A build with
  `VITE_API_MODE=live` leaves all of it out.
- `src/i18n`: every text, in Arabic and English. The English files are typed by the Arabic ones.
- `src/lib`: time in the venue's zone, formatting, queries, writes and the API client.

Rules worth knowing before changing something:

- Times belong to the venue, never to the device. Use `lib/time.ts` and the `useText()` formatters.
- The server sets prices and decides conflicts. The panel sends `requestId` and `version` with
  writes, keeps the same `requestId` after a lost answer, and shows the server's reason when refused.
- Phones and e-mails arrive masked; showing one is a separate call that the audit log records.
  Search text goes in a request body and never in the address.
- Nothing of the panel is rendered before the second factor is done. Hiding a section from staff is
  only a convenience: the server checks the role on every call.

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm e2e
```

`pnpm e2e` builds the panel with sample data, serves it on port 5310 (`E2E_PORT` changes it) and
drives the Chrome that is already installed, in both languages and themes and from 320 to 1440 pixels.

The `live-*` journeys are skipped there. They run on their own against a real API server with its
development tools on and the sample data in place, which must accept writes from the panel's origin:

```bash
E2E_API_URL=http://127.0.0.1:5320 MQ_STAFF_PASSWORD=... pnpm e2e
```

- `E2E_API_URL`: the server the freshly built panel forwards `/api` to.
- `E2E_BASE_URL`: a panel that is already being served, instead of building one. Give both to run
  the journeys against it.
- `MQ_STAFF_PASSWORD`: the password of the sample staff accounts.

They can be repeated on the same database, one run at a time: each makes its own bookings, matches,
stadiums and staff, and leaves them cancelled or switched off. The server's rate limits stay on, so a run
that signs in too often waits for the next minute.

## Serving it

The build is static files with a fallback to `index.html`, on the same origin as `/api`. Only
`/api/panel/` goes to the API server. Keep every other path under `/api` away from it (404), above
all `/api/dev` and `/api/health`, and match the path after `..` in it has been resolved, encoded or
not: the API resolves it as well, so `/api/panel/../dev` would arrive at `/api/dev`. The page
carries its own content policy; the host has to add what a page cannot say about itself:

- `Cache-Control: no-store` for `index.html` (files under `/assets` are named by their content and
  can be cached for good)
- `Strict-Transport-Security: max-age=31536000; includeSubDomains`, over HTTPS; leave
  `includeSubDomains` out while a name below this host is still served over HTTP
- `Content-Security-Policy: frame-ancestors 'none'`
- `X-Robots-Tag: noindex, nofollow`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: same-origin`
- `Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=()`; the gate uses the
  camera to read tickets, and only over HTTPS
