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

`db reset` drops the schema first and only runs in development. `db seed` adds the sample data that is missing.
`db migrate` applies the migrations that are missing and keeps the data. Until it has run, `/api/health/ready` answers
`503` and the log says why.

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

`packages.lock.json` pins every NuGet package with its hash. `dotnet restore` rewrites it when a version in the
project file changes: commit it with the change. The image is built in locked mode and fails when the two differ.

## Deploy it

Read [Before the first public launch](#before-the-first-public-launch) as well: part of what the site promises its
visitors is kept by the deployment and not by the code.

- [`.env.example`](.env.example) lists the settings. The application checks them when it starts and names
  everything that is missing instead of running half configured.
- `Dockerfile` builds an image that listens on port 8080 as an unprivileged user. Build it from the root of the
  repository: `docker build -f apps/api/Dockerfile -t maq3ad-api .`
- `db migrate` creates and updates the tables: run the image with those arguments before each new version starts. The
  application never does it by itself.
- Point the health check at `/api/health` (the process is up) and wait for `/api/health/ready` (the database
  answers and fits the application; the answer is up to five seconds old). The image has no `curl`, but it has `bash`:

  ```bash
  bash -c 'exec 3<>/dev/tcp/127.0.0.1/8080 && printf "GET /api/health HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n" >&3 && read -r _ status _ <&3 && [ "$status" = 200 ]'
  ```
- `Api__TrustedProxies__…` lists the hops in front of the API. "Proxies and addresses" in
  [`docs/architecture.md`](../../docs/architecture.md) says what each hop has to do and how to test it.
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
- No e-mail provider is connected yet: outside development messages are dropped. With demo mode off the application
  warns about it when it starts.

### Two database users

The user that owns the tables can change and empty them and switch off the triggers that protect the audit log and
the consents. The application needs none of that, so it runs as another user, and the owner's password is only
given to `db migrate`.

1. Once, as an administrator of the server. Set the passwords with `\password` in `psql`, so that they do not end
   up in a file or a log:

   ```sql
   CREATE ROLE maq3ad_owner LOGIN;
   CREATE ROLE maq3ad_app LOGIN;
   CREATE DATABASE maq3ad OWNER maq3ad_owner;
   REVOKE ALL ON DATABASE maq3ad FROM PUBLIC;
   GRANT CONNECT ON DATABASE maq3ad TO maq3ad_app;
   ```

2. Run `db migrate` with the owner in `ConnectionStrings__Platform`. It creates the schema.

3. Once after the first migration, as `maq3ad_owner` in the database. The default privileges cover the tables of
   later migrations:

   ```sql
   GRANT USAGE ON SCHEMA platform TO maq3ad_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform TO maq3ad_app;
   GRANT USAGE ON ALL SEQUENCES IN SCHEMA platform TO maq3ad_app;
   REVOKE INSERT, UPDATE, DELETE ON platform."__EFMigrationsHistory" FROM maq3ad_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA platform GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO maq3ad_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA platform GRANT USAGE ON SEQUENCES TO maq3ad_app;
   ```

4. Start the application with `maq3ad_app`. The other commands (`staff …`, `access …`) work with it, too.

### Sample data for a public demo

`db seed` fills an empty database with invented teams, matches, pitches, bookings and accounts. On a server it only runs
in demo mode and only while there are no matches and pitches; `db reset` never runs there.

1. After `db migrate` and the `GRANT`s above, run the image with `db seed` and the settings of the application, as
   `maq3ad_app`. All of it is stored or, when something fails, none.
2. It prints the passwords of the three sample accounts once, random ones as long as `Seed__CustomerPassword` and
   `Seed__StaffPassword` are empty. `member@maq3ad.test` can sign in on the site.
3. The two staff accounts cannot sign in yet, because nobody knows their second factor. `staff reset admin@maq3ad.test`
   prints a temporary password; the first sign-in with it sets up the owner's phone. To run the panel under another
   address use `staff create-admin <email> <name>`. In demo mode it has to be one of a reserved domain (`….test`,
   `example.com`).

The dates are relative to the day of the command: the last match is 38 days later, the bookings of the pitches reach two
weeks ahead. To renew them, stop the application and repeat everything, because the schema takes its privileges and
**all accounts with it, the owner's as well**: as `maq3ad_owner` `DROP SCHEMA platform CASCADE;`, then `db migrate`, the
`GRANT`s of step 3, `db seed` and `staff reset`.

Pages the site has kept are cleared by `db seed` itself, provided that `SiteCache__…` is set and the command can reach the
site. A warning that starts with "The site did not clear" is normal while no site is running. If one is, its pages of
pitches stay old for up to an hour.

### Before the first public launch

Settings: without the ones marked *required* the API does not start and names them. Names only; the values belong in the
settings of the server and never in the repository.

- [ ] `ConnectionStrings__Platform` (*required*): the user that cannot change tables, see
      [Two database users](#two-database-users).
- [ ] `Panel__TwoFactorKey` (*required*): a random secret of its own, 32 characters or more.
- [ ] `Ticketing__SigningKey` (*required*): another one.
- [ ] `Platform__SiteUrl` and `Api__AllowedOrigins__…` (*required*): the public addresses, with https.
- [ ] `Legal__DataRegion` (*required*) and the site's `SITE_HOSTING_COUNTRY`: **the same country**, the one the database
      really is in. The privacy page shows the site's value and the API decides with its own whether customers must
      agree to a transfer abroad. Nothing compares the two; when they differ, the page contradicts the consent.
- [ ] `Legal__TermsVersion` is the site's `TERMS_VERSION`.
- [ ] `Api__TrustedProxies__…`: every hop in front of the API. The start of the log has no warning about it, and the test
      with invented addresses under "Proxies and addresses" in [`docs/architecture.md`](../../docs/architecture.md)
      ended in `429`.
- [ ] `SiteCache__Url` and `SiteCache__Secret`, the secret being the site's `REVALIDATE_SECRET`: both or neither.

Promises of the privacy page (`apps/web/src/lib/legal.ts`). If a number has to be different on the server, change the page
first:

- [ ] Logs of the server and of every proxy are deleted after **14 days** (`serverLogDays`). They contain addresses of
      visitors. The application writes to the console and deletes nothing itself.
- [ ] Backups are deleted after **30 days** (`backupDays`), and one has been restored as a test.
- [ ] Whoever restores a backup knows that people who deleted their account after it was taken **are back**. `retention run`
      applies the deadlines again, but it cannot know about them: take the ids with an `ErasedAt` from the replaced
      database while it can still be read, and erase those accounts again.

What does not exist yet:

- [ ] **E-mail.** Outside development not a single message leaves the server: no password recovery, no confirmation of an
      address, and a customer learns about a changed time only on the site. That is fine in demo mode. Real customers
      (`Demo__Enabled=false`) need a provider first.
- [ ] **Error monitoring.** Until there is one, check `/api/health` and `/api/health/ready` regularly from outside and read
      the log for `fail:`, `PasswordRefused` and `AccountPaused`.

For the owner of the repository and the platform:

- [ ] Secret scanning and push protection are switched on in GitHub **before** the branch is pushed.
- [ ] The list "What to prepare before launch" in [`docs/incident-response.md`](../../docs/incident-response.md).
