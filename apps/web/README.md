# Maq3ad customer site

Next.js (App Router), TypeScript, Tailwind. Arabic (default, right to left) and English,
under `/ar` and `/en`. Everything on it is made up: no real clubs, pitches or payments.

## Run

```bash
pnpm install          # from the repository root
cp .env.example .env.local
pnpm dev --port 5300
```

With `NEXT_PUBLIC_API_MODE=mock` every feature serves its built-in mock data and no server is
needed. With `live` the browser still talks to this origin only: `/api/app/*` is forwarded to the
API server.

## Environment

Checked when the site is built (`src/lib/env.ts`); a wrong value stops the build.

| Name | Meaning |
|---|---|
| `API_INTERNAL_URL` | Where this server reaches the API. Never sent to the browser |
| `NEXT_PUBLIC_API_MODE` | `live` or `mock` |
| `NEXT_PUBLIC_SITE_URL` | Public address: canonical links, sitemap, share pictures. With `https` it also turns on HSTS |
| `REVALIDATE_SECRET` | Lets the API clear cached pages through `/internal/revalidate`. Same value on both sides, 32 characters or more on a public site. Optional: without it changes appear when the cache runs out |
| `SITE_OPERATOR_NAME`, `SITE_CONTACT_EMAIL`, `SITE_HOSTING_COUNTRY` | Shown on the privacy and contact pages. Required as soon as the address is a public one |

## Check

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm start --port 5300
E2E_BASE_URL=http://localhost:5300 pnpm e2e    # uses the installed Chrome
```

## Where things are

| Path | Content |
|---|---|
| `src/app/[locale]` | Pages. Each one renders exactly one `<Page>` |
| `src/components/ui`, `booking`, `shell` | UI kit, booking parts, header and footer |
| `src/components/home`, `legal` | Home page and legal pages |
| `src/features/*` | One folder per feature: API client, mock data, components |
| `src/i18n/{ar,en}` | Every text of the site. No text lives in a component |
| `src/lib`, `src/styles` | Shared code, design tokens |
| `src/proxy.ts` | Sends `/` and addresses without a language to the visitor's language |

`/ar/ui-kit` shows every component in mock mode. The guide to the kit, the security headers,
the legal pages and the rules for a new page is `docs/web-ui.md` at the repository root; the
wider picture is `docs/architecture.md`.

## Pages are prerendered

Public pages are built once and served as files, so they answer at once. After a deployment,
open the home page once in each language: the first request for the hero picture converts it
to AVIF, the next ones come from the cache.
