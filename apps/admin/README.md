# Maq3ad staff panel

React, Vite, React Router, Tailwind. Never indexed; staff sign in with a second factor.

```bash
pnpm install          # from the repository root
cp .env.example .env.local
pnpm dev
```

`/api/*` is forwarded to the API server named in `API_INTERNAL_URL`. With
`VITE_API_MODE=mock` the panel serves built-in mock data and no server is needed.

Checks: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
