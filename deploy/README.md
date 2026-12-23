# Deploying Maq3ad

One machine with Docker, behind a Traefik proxy that owns ports 80 and 443 and gets the certificates.
Four containers: PostgreSQL, the API, the customer site and the staff panel (nginx with the built
files). Only the site and the panel are reachable from the proxy; the API and the database have no
public address at all.

```
visitor ── proxy ──┬── site (Next.js) ───────┐
                   │                          ├── API ── PostgreSQL
staff ──── proxy ──┴── panel (nginx) ─────────┘
```

## What the proxy has to do

- Replace `X-Forwarded-For` with the address it sees and never append to what a visitor sent
  ("Proxies and addresses" in [`docs/architecture.md`](../docs/architecture.md)). Traefik does that
  as long as its entry points trust no forwarded headers, which is its default.
- Keep `/api/app/v1/calendar/` out of its access log: the address of a calendar subscription is a
  secret.

## The installation directory

Everything of one installation lives in one directory, for example `/opt/maq3ad`:

| Path | What it is |
|---|---|
| `src/` | the repository at the deployed commit (`git archive`) |
| `.env` | names and addresses, from [`.env.example`](.env.example); no secrets |
| `db.env` | `POSTGRES_PASSWORD` of the database's administrator |
| `owner.env` | `ConnectionStrings__Platform` of the user that owns the tables; only `tools` reads it |
| `api.env` | the secrets of the API: see below |
| `web.env` | `REVALIDATE_SECRET`, the same value as `SiteCache__Secret` |
| `backups/` | the daily dumps |

The four `*.env` files hold secrets: mode `0600`, never copied, never printed. Create each value
with `openssl rand -hex 32`.

`api.env` holds `ConnectionStrings__Platform` (the user that runs the application),
`Panel__TwoFactorKey`, `Ticketing__SigningKey` and `SiteCache__Secret`.
[`apps/api/.env.example`](../apps/api/.env.example) says what each one does. Inside the containers the
database is `Host=db;Database=maq3ad`.

Every command below runs in the installation directory, with this short form:

```bash
dc() { docker compose --project-directory . --file src/deploy/compose.yml "$@"; }
```

## The first time

1. Copy the repository to `src/`, fill in `.env` and the four secret files.
2. Start the database and create the two users, as "Two database users" in
   [`apps/api/README.md`](../apps/api/README.md) describes:

   ```bash
   dc up --detach db
   ```

3. Build the API, create the tables, then give the application's user its rights (step 3 of the same
   section):

   ```bash
   dc build api
   ```

   ```bash
   dc run --rm tools db migrate
   ```

4. A demo gets its sample data now, and the first member of staff is created:

   ```bash
   dc run --rm tools db seed
   ```

   ```bash
   dc run --rm tools staff create-admin <email> <name>
   ```

5. Start the API, then build the site: its build asks the running API for the pages it prerenders.

   ```bash
   dc up --detach api
   ```

   ```bash
   dc build web admin
   ```

   ```bash
   dc up --detach
   ```

6. Open the home page once in each language (the first request converts the hero picture), then run
   the check of "Proxies and addresses": eleven wrong sign-ins with a different invented
   `X-Forwarded-For` each must end in `429`.

## A new version

1. Take a dump: `sh src/deploy/backup.sh .`
2. Replace `src/` with the new commit and set `RELEASE` in `.env`.
3. `dc build api`, then `dc run --rm tools db migrate`, then `dc up --detach api`.
4. `dc build web admin`, then `dc up --detach`.

Going back: set `RELEASE` to the previous commit and run `dc up --detach`; the images of earlier
versions stay on the machine until they are removed. A migration is not undone by that: restore the
dump taken in step 1 if the older version cannot read the newer tables.

## What the privacy page promises

- **Backups are kept 30 days at most**, and **server logs 14 days at most**. `backup.sh` does both
  when cron runs it once a day:

  ```
  17 3 * * * root sh /opt/maq3ad/src/deploy/backup.sh /opt/maq3ad
  ```

- **Where the data is stored.** `HOSTING_COUNTRY` in `.env` reaches the privacy page and the API
  (`Legal__DataRegion`) from one place, so the two cannot differ.
- **Who runs the site.** `OPERATOR_NAME` and `CONTACT_EMAIL` appear on the privacy and contact pages;
  somebody has to read that mailbox.

## What is not connected yet

- No e-mail provider: outside development every message is dropped. Verification and password links
  do not arrive, and nothing tells a customer that staff moved or cancelled a booking.
- No payment provider: every payment is a stand-in and marked as one.
- No error monitoring: the containers' logs are the only trace.
