# Maq3ad customer site

Next.js (App Router), TypeScript, Tailwind. Arabic (default) and English under `/ar` and `/en`.

```bash
pnpm install          # from the repository root
cp .env.example .env.local
pnpm dev --port 5300
```

`/api/*` is forwarded to the API server named in `API_INTERNAL_URL`. With
`NEXT_PUBLIC_API_MODE=mock` every feature serves its built-in mock data and no server is
needed.

Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Browser tests:
`pnpm e2e` against a running site (they use the installed Chrome).

Layout of `src/`: see `docs/architecture.md` at the repository root.
