# Maq3ad

A sports booking platform: pick your seat for a match in a 3D stadium, book a pitch by the
hour, and keep every booking in one calendar with a countdown to the next one.

Everything in it is fictional demo data (clubs, stadiums, pitches, prices) and payments are
simulated: nothing is sold.

## Layout

| Path | What it is |
|---|---|
| `apps/api` | .NET web API with PostgreSQL |
| `apps/web` | Next.js customer site, Arabic and English |
| `apps/admin` | React staff panel with a booking calendar |
| `packages/seatmap` | the 3D seat picker (Three.js) |
| `packages/controls` | the select and the phone field with its country, shared by the site and the panel |
| `docs/` | architecture and the API contract |
| `deploy/` | what the server holds: the compose file and the scripts that receive a release and back up the database |
| `.github/workflows/` | the checks for every push, and the deploy for the branch that is in service |

Each application has its own README with how to run and test it. Start with
`docs/architecture.md`.

## Checks

```
pnpm install
pnpm lint && pnpm typecheck && pnpm test && pnpm build   # the site, the panel and the seat picker
cd apps/api && dotnet build -warnaserror && dotnet test   # needs PostgreSQL, see apps/api/README.md
```

The same commands run for every push. A push to the branch that is in service then builds the
three images and hands them to the server: `deploy/README.md` has the whole path, and what a
server needs before its first release.
