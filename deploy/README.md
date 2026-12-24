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

A push to the deploy branch does the rest: the `deploy` job of
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) builds the three images on GitHub's
machines and sends them over SSH to [`server/maq3ad-deploy.sh`](server/maq3ad-deploy.sh), which loads
them, saves the database, migrates, restarts and goes back when a container does not become healthy.
The server builds nothing.

## What the proxy has to do

- Replace `X-Forwarded-For` with the address it sees and never append to what a visitor sent
  ("Proxies and addresses" in [`docs/architecture.md`](../docs/architecture.md)). Traefik does that
  as long as its entry points trust no forwarded headers, which is its default.
- Keep `/api/app/v1/calendar/` out of its access log: the address of a calendar subscription is a
  secret.

## What each container may use

The machine may serve other projects. `compose.yml` gives every container a memory limit and a
processor limit, and asks each one how it is every 30 seconds only, every 3 seconds while it starts.
An installation with more room raises `mem_limit` and `cpus` there; nothing else depends on them.

## The installation directory

Everything of one installation lives in one directory, for example `/opt/maq3ad`:

| Path | What it is |
|---|---|
| `compose.yml` | a copy of [`compose.yml`](compose.yml), put there by hand |
| `.env` | names and addresses, from [`.env.example`](.env.example); the deploy script writes `RELEASE` |
| `db.env` | `POSTGRES_PASSWORD` of the database's administrator |
| `owner.env` | `ConnectionStrings__Platform` of the user that owns the tables; only `tools` reads it |
| `api.env` | the secrets of the API: see below |
| `web.env` | `REVALIDATE_SECRET`, the same value as `SiteCache__Secret` |
| `backups/` | the dumps: one a day and one before every release |
| `deploy.log` | what every deployment said |

The four `*.env` files hold secrets: mode `0600`, never copied, never printed. Create each value
with `openssl rand -hex 32`.

`api.env` holds `ConnectionStrings__Platform` (the user that runs the application),
`Panel__TwoFactorKey`, `Ticketing__SigningKey` and `SiteCache__Secret`.
[`apps/api/.env.example`](../apps/api/.env.example) says what each one does. Inside the containers the
database is `Host=db;Database=maq3ad`.

The compose file and the two scripts are copied to the server by hand, and again by hand when they
change. A release cannot replace them: whoever may push decides what runs inside the three containers
and nothing else on the machine.

| File here | On the server |
|---|---|
| `compose.yml` | the installation directory |
| `server/maq3ad-deploy.sh` | `/usr/local/sbin/maq3ad-deploy` |
| `server/maq3ad-backup.sh` | `/usr/local/sbin/maq3ad-backup` |

Commands below run in the installation directory, with this short form:

```bash
dc() { docker compose --project-directory . --file compose.yml "$@"; }
```

## Setting it up once

1. Fill in `.env` and the four secret files, copy the three files of the table above, then start the
   database and create its two users as "Two database users" in
   [`apps/api/README.md`](../apps/api/README.md) describes:

   ```bash
   dc up --detach db
   ```

2. Create a key pair for the deployments and allow its public half to run the deploy script, and
   nothing else, in `authorized_keys` of the user that may use Docker:

   ```
   restrict,command="/usr/local/sbin/maq3ad-deploy" ssh-ed25519 AAAA… deploy
   ```

3. In the repository, create the environment `production`, limit it to the deploy branch and give it
   the secrets and variables listed at the top of the workflow. The addresses in `API_ADDRESS` and
   `APP_SUBNET` have to be the ones of `.env`: the address of the API becomes part of the built site.

4. Push. The first release creates the tables; give the application's user its rights afterwards
   (step 3 of "Two database users") and start the release again from the Actions page.

5. A demo gets its sample data ("Sample data for a public demo" in
   [`apps/api/README.md`](../apps/api/README.md)), and somebody has to be able to sign in to the panel:

   ```bash
   dc run --rm tools db seed
   ```

   ```bash
   maq3ad-deploy renew
   ```

   ```bash
   dc run --rm tools staff reset <email>
   ```

   `tools` cannot reach the site, so the second command clears the pages the site has kept. An
   installation without sample data creates its first member of staff with
   `staff create-admin <email> <name>` instead. Both print a temporary password that works for three
   days; the first sign-in asks for a new one and sets up the second factor.

6. Run the check of "Proxies and addresses": eleven wrong sign-ins with a different invented
   `X-Forwarded-For` each must end in `429`.

## A release

Push to the deploy branch. The job tests, builds and sends; the server keeps the images of this
release and of the one before it.

- The site's build prerenders its public pages from an API with sample data that runs inside the job.
  After the containers have started, the deploy script tells the site to renew every cached page from
  the installation's own API and asks for the main pages once.
- The site carries the commit as `NEXT_DEPLOYMENT_ID`, in its build and in its image, so that pages still
  open from the release before load themselves again (`docs/web-ui.md`, "A new release and the pages already
  open"). Nothing has to be set on the server.
- When a container does not become healthy, the script starts the previous release again. A migration
  is not undone by that: `backups/` holds the dump taken just before it.
- Going back by hand: set `RELEASE` in `.env` to the commit of the previous release, then
  `dc up --detach`.
- A container of the site that was created anew, by hand or after a change to `compose.yml`, shows the
  built pages again. `maq3ad-deploy renew` on the server renews them.

## What the privacy page promises

- **Backups are kept 30 days at most**, and **server logs 14 days at most**. `maq3ad-backup` does
  both when cron runs it once a day:

  ```
  17 3 * * * root /usr/local/sbin/maq3ad-backup /opt/maq3ad
  ```

- **Where the data is stored.** `HOSTING_COUNTRY` in `.env` reaches the API (`Legal__DataRegion`) and
  the variable `SITE_HOSTING_COUNTRY` the privacy page: set both to the same country.
- **Who runs the site.** `OPERATOR_NAME` and `CONTACT_EMAIL` in `.env`, and the secrets
  `SITE_OPERATOR_NAME` and `SITE_CONTACT_EMAIL` the site is built with, hold the same two values. They
  appear on the privacy and contact pages; somebody has to read that mailbox.

## What is not connected yet

- No e-mail provider: outside development every message is dropped. Verification and password links
  do not arrive, and nothing tells a customer that staff moved or cancelled a booking.
- No payment provider: every payment is a stand-in and marked as one.
- No error monitoring: the containers' logs are the only trace.
