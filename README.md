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
| `docs/` | architecture and the API contract |

Each application has its own README with how to run and test it. Start with
`docs/architecture.md`.
