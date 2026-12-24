# Data map

Every piece of personal data the platform stores: where it is, why, who can see it, how long
it stays and how it goes away. When a domain starts storing something new about a person, this
file, its `IAccountDataSource` and the retention job change in the same commit.

Periods are engineering decisions (configuration section `Retention`), not periods taken from
a law. A lawyer confirms them before real customers are served.

## Principles

- **Demo mode** (the default outside development) stores no real personal data: names and
  phones are replaced with samples before saving, only reserved e-mail domains are accepted,
  and free text from customers is dropped. What is left is technical: sessions, IP addresses
  in the server's logs, and booking times.
- Personal data never travels in a URL and is never written to the application's logs.
- The audit log holds identifiers, never names, phones or e-mails; the maintenance log and the
  list of data requests hold not even those. The reason staff give for an erasure is stored
  without the person's name, address and phone.
- A booking is a business record and stays; the person on it does not. Erasing keeps the
  reference, the amounts and the dates, and removes the link to a person.
- Nothing is sent to a third party: no analytics, fonts, maps or mail provider.

## Customers

| Data | Where | Why | Who sees it | Kept | Erased by |
|---|---|---|---|---|---|
| Name, e-mail, phone, language | account (`Auth`) | to sign in, and to know whose booking it is | the customer; `admin` staff, masked in lists, in full one at a time (audited) | until the account is erased; inactive accounts below | erasure |
| Password | account, as a slow salted hash | to sign in | nobody | same as the account | erasure |
| Sessions: when they started, were last used and end | `UserSessions` (`Auth`), the token as a hash; the cookie `mq_session` holds the token | to stay signed in | the customer, in the export | the row goes a day after the session ended | retention job; sign-out, a password change, erasure and `access revoke-all` end a session at once |
| Last sign-in, last activity | account | to find idle accounts | `admin` | same as the account | erasure of the account |
| Consents: kind, version of the text, language, time | `ConsentRecords` (`Auth`), append-only | proof of what was accepted | the customer, in the export | stays; after an erasure the account number it names belongs to nobody | – |
| Contact on a ticket order: name, phone | order (`Ticketing`) | to reach the buyer about this match; the newest one also finds a guest who asks about their data | the customer; staff, phone masked and revealed one at a time (audited); `admin` also in the customer list, the same way | unpaid: 24 hours after it ended; paid: 30 days after the match or the cancellation | retention job, erasure |
| Contact, player count, note on a pitch booking | booking (`Pitches`) | to run the booking; name and phone as above | same as above | same as above | retention job, erasure; without an account, an `admin` on request |
| Reasons written when cancelling or moving | booking and order history | to explain the change | the customer; staff | same as the contact | retention job, erasure |
| What was booked, when, and for how much | orders, tickets, bookings, payments | the booking itself, reports | the customer; staff | stays, without a person after erasure | – |
| Calendar subscription link | calendar feeds (`Schedule`), as a hash | to serve the customer's calendar app | whoever has the link: times and places, no contact details | until it is rotated or stopped | the customer, a new password, erasure, `access revoke-all` |
| E-mail verification and password reset links | `AccountTokens` (`Auth`), as a hash | to prove the address | nobody | usable once and for a short time; the row stays as long as the account | erasure |

There are no card fields and no card data anywhere. The demo payment stores an amount, a
status and a time.

## Staff

| Data | Where | Why | Who sees it | Kept | Erased by |
|---|---|---|---|---|---|
| Name, work e-mail, role, active or not | account (`Auth`) | to sign in and to know who did what | `admin`; the name appears next to actions in the panel | while the person works here | deactivation keeps the row so that the audit log still makes sense; replace the name and e-mail on request |
| Password | account, as a slow salted hash | to sign in | nobody | same | – |
| That the password is a temporary one, and until when | `StaffTemporaryPasswords` (`Panel`) | to refuse it after 72 hours and to have it replaced | the staff member, as a request to change it | until its owner chooses a password | the staff member |
| Two-factor secret, last accepted step | `StaffTwoFactors` (`Panel`), encrypted with `Panel:TwoFactorKey` | the second factor | the staff member, once, during set-up | until two-factor is reset | reset by an `admin`, `staff reset` |
| Recovery codes | `StaffRecoveryCodes` (`Panel`), as slow salted hashes | to sign in without the phone | the staff member, once | until two-factor is reset | reset by an `admin`, `staff reset` |
| Last sign-in time | account (`Auth`) | to notice unused accounts | `admin` | same as the account | – |
| Actions, and views of customers' details | audit log (`Audit`) | to answer who did or saw what | `admin`, read-only | 12 months | retention job |

## Technical

| Data | Where | Why | Kept |
|---|---|---|---|
| Failed panel sign-ins: account number and reason, never the address that was typed | server logs | to notice guessing | 14 days, as below |
| IP address, path, status | proxy and server logs | security, faults | 14 days, set on the log store by whoever deploys the server |
| IP address for rate limits | memory only | to slow down guessing | minutes |
| Maintenance log: which rule or command, when, how many | `MaintenanceRuns` (`Panel`) | proof that the retention job ran and that access was revoked | stays; it identifies nobody |
| Data requests: export or erasure, through which channel, how it ended, when | `DataRequests` (`Auth`) | proof that requests are answered | stays; it identifies nobody |
| Backups | the backup store | recovery | an erased person disappears from backups when the last one that contains them expires: keep backups 30 days at most. A restore brings back whoever was erased after the backup was taken, and `retention run` cannot know about them: it only applies the deadlines again. Take the ids that have an `ErasedAt` from the replaced database while it can still be read, and erase those accounts again |

## The retention job

Runs once a day (`Retention:RunAtHour`, UTC) and on demand:

```
dotnet Maq3ad.Platform.Api.dll retention run
```

| Rule | Setting | Default |
|---|---|---|
| Contact details of orders and bookings that ended unpaid | `UnpaidContactHours` | 24 hours |
| Contact details of paid ones, after the match, the slot or the cancellation | `FinishedContactDays` | 30 days |
| Guests who never booked, after their last activity | `IdleGuestDays` | 30 days |
| Guests with old bookings; members, **in demo mode only** | `InactiveAccountDays` | 90 days |
| Audit entries | `AuditMonths` | 12 months |
| Rows of ended sessions | – | a day after they ended |

Every rule leaves one row in the maintenance log. A rule or an account that fails is logged by
its identifier, does not stop the others and is tried again on the next run.

Accounts with something still ahead are never touched. Accounts are erased through the same
`AccountLifecycle` a customer's own "delete my account" uses, so both leave the same trace:
none. Outside demo mode members are not erased for inactivity, because they would have to be
warned first and the platform sends no such message yet.

## What a customer can do, and where

Before staff do any of this for somebody else, they follow [`data-requests.md`](data-requests.md):
how to check who is asking, what not to say until then, and which button does it.

| Right | Site | Panel, for someone who asks another way |
|---|---|---|
| See and download everything | Account → Download my data (`GET /me/export`) | Customer → Export |
| Correct | Account (`PATCH /me`) | the account: ask the customer to do it, or erase and start again; the contact on a pitch booking: `PATCH /pitch-bookings/{id}/contact` |
| Erase | Account → Delete (`DELETE /me`) | Customer → Erase, with a reason; a pitch booking without an account: `POST /pitch-bookings/{id}/erase-contact`, with a reason |
| Withdraw marketing consent | Account, one switch | – |

Staff check who is asking before they export, correct or erase for someone: the request must
come from the e-mail or phone on the account or, without one, on the booking. There is no bulk
export of customers.
