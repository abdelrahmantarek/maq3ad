# Incident response

What to do when someone may have read, changed or taken data they should not have: a leaked
key, a stolen staff device, an account used by someone else, a hole in the code, a lost
backup. It is short on purpose. Read it once before it is needed.

This is an engineering procedure, not legal advice. Whether an incident must be reported, to
whom and how fast depends on the country and on what was exposed: **a lawyer answers that, and
is called at step 3, not at the end.**

## Who decides

| Role | Who | Decides |
|---|---|---|
| Incident lead | the owner of the platform, or the person the owner named | severity, taking the site offline, what is said and to whom |
| Technical lead | whoever operates the server that day | containment, evidence, the fix |
| Lawyer | retained by the owner | notifications to authorities and customers, and their deadlines |

One person may hold the first two roles. If the lead cannot be reached, the technical lead
contains first and informs after: containment needs nobody's permission. Keep the names and
phone numbers outside this repository, somewhere that works when the server does not.

## How serious is it

| Level | Examples | First action |
|---|---|---|
| High | customer contact details read or copied; a panel account in someone else's hands; a leaked database password, signing key or backup | contain now, then everything below |
| Medium | a hole that could have exposed data, with no sign that it was used | close it today, then look for signs of use |
| Low | failed sign-in attempts, a scan, a lost device that was locked | note it, watch |

When in doubt, take the higher level and lower it later.

Attempts to get into accounts are in the log of the API under two fixed names, with the id of the
account and never its address: `PasswordRefused` (every password that was not accepted, and why) and
`AccountPaused` (five wrong ones in a row). Many accounts in a short time means that somebody is
trying one password on all of them.

## Steps

### 1. Write down the time

Start a log outside the platform: when it was noticed, by whom, and every action from now on
with its time (UTC). Everything later depends on it.

### 2. Contain

Pick what applies; the order is from the narrowest to the widest.

| Situation | Action |
|---|---|
| One staff account | Panel → Staff → deactivate the account. Its sessions stop at the next request. Before it is enabled again, reset its password and two-factor from the server: `staff reset <e-mail>`. |
| One customer account | The customer changes the password, or resets it by e-mail when they cannot sign in. Either one ends the account's other sessions and stops its calendar subscription link; the customer makes a new link afterwards. Staff erase the account when the customer asks. |
| Unclear who is inside, or session or signing keys leaked | Revoke everything (below). |
| The database password leaked | Change it in PostgreSQL and in the server's settings, restart, then revoke everything. |
| The hole is still open | Take the API offline. A closed site is better than an open leak. |

**Revoke every session and calendar link at once**, customers and staff, from the server:

```
dotnet Maq3ad.Platform.Api.dll access revoke-all confirm
```

It prints how many of each kind it revoked and leaves one row for each in the `MaintenanceRuns`
table (the audit log is about staff accounts, and nobody is signed in here). Everyone has to
sign in again; guests who never made an account lose access to their bookings on the site
(the bookings themselves stay, and staff can find them by code), so use it when it is needed
and not as a precaution. Subscribed calendars stop updating until the customer makes a new
link.

**Nobody can sign in to the panel any more**, because the only admin lost the phone and the
recovery codes, or the account was taken over. From the server:

```
dotnet Maq3ad.Platform.Api.dll staff reset <e-mail>
dotnet Maq3ad.Platform.Api.dll staff create-admin <e-mail> <name>
```

Both print a temporary password once. The first also ends the account's sessions and makes it set
up two-factor again. Hand the password over in person or by phone. It works for 72 hours
(`Panel:TemporaryPasswordHours`), and the panel shows nothing until its owner has replaced it. When it
ran out unused, run `staff reset` again.

### 3. Call the lawyer

Tell them what is known, what is not, and which countries' residents may be affected. They
decide on notifications and their deadlines. The clock may already be running from the moment
the incident was noticed, which is why step 1 exists.

### 4. Keep the evidence

Copy before cleaning up. Store the copies where the affected server cannot reach them, and
limit who can open them: they contain personal data too.

- The audit log for the period: Panel → Audit, or the `AuditEntries` table. It says which
  staff account did or looked at what, by identifier.
- The API and proxy logs. They are kept for a short time only, so copy them first.
- A database backup from before and one from after.
- The deployed version (commit) and the configuration **names** in use. Never copy secret
  values into the log.

### 5. Find out what was touched

- Which rows, which columns, how many people. `docs/data-map.md` says where each kind of
  personal data lives and who can see it.
- For a staff account: filter the audit log by its id. These entries mean that personal data was
  shown: `customer.view`, `customer.reveal`, `customer.export`, `ticketOrder.revealPhone` and
  `pitchBooking.revealPhone`. `customer.erase` means an account was removed, and
  `pitchBooking.eraseContact` the name and phone of a booking that has no account. A name or a
  phone that was changed on request is `pitchBooking.correctContact` or `ticketOrder.correctContact`.
  Lists of bookings, orders and customers show names next to masked phones and leave no entry.
- When that account signed in: `staff.signIn`, and `staff.signInRecovery` for a sign-in with a
  recovery code instead of the authenticator. Ask the person about every one of the latter.
- Attempts that failed are in the API log, not in the audit log, one line each. For the password:
  `PasswordRefused … staff <id>`, and `AccountPaused` for the fifth in a row; without an id the address
  belongs to no staff account, or to one that is switched off. For what comes after a right password:
  `Panel sign-in refused for <id>`, with the reason: a wrong code, paused codes, or a temporary
  password that has expired.
- For a customer account: its own bookings and contact details only.
- What was **not** touched, and how that is known. "No evidence" and "evidence of nothing" are
  different answers; write down which one it is.

### 6. Fix and recover

1. Close the hole, with a test that fails without the fix.
2. Replace every secret that may have been seen, at its source: database password, ticket
   signing key, `Panel:TwoFactorKey`, mail and payment credentials. Removing a secret from a file
   is not enough. After `Panel:TwoFactorKey` changes, the stored two-factor secrets cannot be read:
   sign in with a recovery code and reset two-factor in the panel, or run `staff reset` for each
   account.
3. Restore data from the backup if it was changed.
4. Reset the password and two-factor of every staff account that may have been exposed.
5. Bring the site back and watch sign-ins and the audit log closely for some days.

### 7. Tell people

What the lawyer confirmed, and nothing speculative: what happened, which data, what was done,
what the person should do, and how to reach a human. In Arabic and English. Never ask for a
password or a code in such a message.

### 8. Afterwards

Within a week, write one page: the timeline, the cause, what worked, what was slow, and at
most three changes with an owner and a date. Delete the evidence copies when the lawyer says
they are no longer needed.

## What to prepare before launch

The settings and promises to check are in `apps/api/README.md`, "Before the first public launch". For this procedure:

- The names and phone numbers of the three roles.
- A tested restore of a backup.
- A rehearsal of `access revoke-all` on a copy of the database.
- The lawyer's written answer on who has to be notified, and how fast, in every country the
  platform serves.
