# Maq3ad API

.NET 11, ASP.NET Core, EF Core and PostgreSQL. One project with a folder per domain.

- [`docs/api-contract.md`](../../docs/api-contract.md): the endpoints, for everybody who calls them
- [`docs/architecture.md`](../../docs/architecture.md): how the parts fit together
- [`docs/api-extending.md`](../../docs/api-extending.md): how to add a domain, with every seam

## Run it

You need the .NET SDK of `global.json` and a PostgreSQL 17 server.

1. Create `src/Maq3ad.Platform.Api/appsettings.Local.json` (ignored by git):

   ```json
   {
     "ConnectionStrings": { "Platform": "Host=127.0.0.1;Port=5432;Database=maq3ad;Username=…;Password=…" },
     "Seed": { "CustomerPassword": "…", "StaffPassword": "…" }
   }
   ```

2. Create the tables and the sample data, then start:

   ```bash
   dotnet run --project src/Maq3ad.Platform.Api -- db reset
   ```

   ```bash
   dotnet run --project src/Maq3ad.Platform.Api      # http://127.0.0.1:5320
   ```

`db reset` drops the schema first and only runs in development. `db migrate` applies the migrations that are
missing and keeps the data. Until it has run, `/api/health/ready` answers `503` and the log says why.

A change of the model needs a migration, otherwise a test fails:

```bash
dotnet tool restore
```

```bash
dotnet ef migrations add WhatChanged --project src/Maq3ad.Platform.Api --output-dir Data/Migrations
```

A write needs the header `X-Maq3ad-Client`, whatever its value:

```bash
curl -c jar -b jar -X POST -H "X-Maq3ad-Client: curl" http://127.0.0.1:5320/api/app/v1/auth/guest
```

### Only in development

| Address | What it is |
|---|---|
| `GET /api/dev/mailbox?to=` | the e-mails that would have been sent |
| `POST /api/dev/clock/advance`, `DELETE /api/dev/clock` | moves the server's clock and puts it back |
| `GET /api/dev/openapi/app.json`, `…/panel.json` | OpenAPI documents |

## Test it

```bash
dotnet build -warnaserror
```

```bash
dotnet test
```

The tests run against the PostgreSQL server of `appsettings.Local.json` or `ConnectionStrings__Platform`. They
create databases of their own, named `maq3ad_test_…`, and drop them; the configured database is never touched.

## Deploy it

- [`.env.example`](.env.example) lists the settings. The application checks them when it starts and names
  everything that is missing instead of running half configured.
- `Dockerfile` builds an image that listens on port 8080 as an unprivileged user. Build it from the root of the
  repository: `docker build -f apps/api/Dockerfile -t maq3ad-api .`
- `db migrate` creates and updates the tables: run the image with those arguments before each new version starts. The
  application never does it by itself.
- Point the health check at `/api/health` (the process is up) and wait for `/api/health/ready` (the database
  answers and fits the application).
- Serve it below the site's own origin at `/api`: the sessions are first-party cookies.
- `SiteCache__Url` and `SiteCache__Secret` let the API clear the site's prerendered pages the moment staff change a
  match or a pitch. The address is the internal one of the site's `/internal/revalidate`, the secret the site's
  `REVALIDATE_SECRET`. Without both, changes appear when the cached pages run out. Warnings that start with
  "The site did not clear" mean the two do not reach each other or the secrets differ.
- `Api__Surfaces__0` and `Api__Surfaces__1` choose what a process serves: `app`, `panel` or both.
- The address of a calendar subscription is a secret. The application never logs request addresses; keep
  `/api/app/v1/calendar/` out of the access log of the proxy as well.
- Demo mode is on unless `Demo__Enabled` is `false`: names and phones are replaced by samples before they
  are stored, and only addresses of reserved domains such as `example.com` can register.
- No e-mail provider is connected yet: outside development messages are dropped.
