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
- The audit log and the retention log hold identifiers, never names, phones or e-mails.
- A booking is a business record and stays; the person on it does not. Erasing keeps the
  reference, the amounts and the dates, and removes the link to a person.
- Nothing is sent to a third party: no analytics, fonts, maps or mail provider.

## Customers

| Data | Where | Why | Who sees it | Kept | Erased by |
|---|---|---|---|---|---|
| Name, e-mail, phone, language | account (`Auth`) | to sign in, and to know whose booking it is | the customer; `admin` staff, masked in lists, in full one at a time (audited) | until the account is erased; inactive accounts below | erasure |
| Password | account, as a slow salted hash | to sign in | nobody | same as the account | erasure |
| Sessions, last activity | account, session cookie `mq_session` | to stay signed in, to find idle accounts | nobody (last activity: `admin`) | until sign-out, expiry or a password change | sign-out, erasure, `access revoke-all` |
| Consents: kind, version of the text, language, time | consent log (`Auth`) | proof of what was accepted | the customer, in the export | as long as the account | erasure removes the link to the person |
| Contact on a ticket order: name, phone | order (`Ticketing`) | to reach the buyer about this match | the customer; staff, phone masked and revealed one at a time (audited) | unpaid: 24 hours after it ended; paid: 30 days after the match or the cancellation | retention job, erasure |
| Contact, player count, note on a pitch booking | booking (`Pitches`) | to run the booking | same as above | same as above | retention job, erasure |
| Reasons written when cancelling or moving | booking and order history | to explain the change | the customer; staff | same as the contact | retention job, erasure |
| What was booked, when, and for how much | orders, tickets, bookings, payments | the booking itself, reports | the customer; staff | stays, without a person after erasure | – |
| Calendar subscription link | calendar feeds (`Schedule`), as a hash | to serve the customer's calendar app | whoever has the link: times and places, no contact details | until it is rotated or stopped | the customer, erasure, `access revoke-all` |
| E-mail verification and password reset tokens | derived from the account, not stored | to prove the address | nobody | they expire | – |

There are no card fields and no card data anywhere. The demo payment stores an amount, a
status and a time.

## Staff

| Data | Where | Why | Who sees it | Kept | Erased by |
|---|---|---|---|---|---|
| Name, work e-mail, role, active or not | account (`Auth`) | to sign in and to know who did what | `admin`; the name appears next to actions in the panel | while the person works here | deactivation keeps the row so that the audit log still makes sense; replace the name and e-mail on request |
| Password | account, as a slow salted hash | to sign in | nobody | same | – |
| Two-factor secret, last accepted step | `StaffTwoFactors` (`Panel`), encrypted with the server's key ring | the second factor | the staff member, once, during set-up | until two-factor is reset | reset by an `admin` |
| Recovery codes | `StaffRecoveryCodes` (`Panel`), as slow salted hashes | to sign in without the phone | the staff member, once | until used or replaced | reset by an `admin` |
| Last sign-in time | `StaffTwoFactors` (`Panel`) | to notice unused accounts | `admin` | same as the account | – |
| Actions, and views of customers' details | audit log (`Audit`) | to answer who did or saw what | `admin`, read-only | 12 months | retention job |

## Technical

| Data | Where | Why | Kept |
|---|---|---|---|
| IP address, path, status | proxy and server logs | security, faults | 14 days, set on the log store by whoever deploys the server |
| IP address for rate limits | memory only | to slow down guessing | minutes |
| Retention log: what kind, when, how many | `RetentionRuns` (`Panel`) | proof that the job ran | stays; it identifies nobody |
| Backups | the backup store | recovery | an erased person disappears from backups when the last one that contains them expires: keep backups 30 days at most, and run `retention run` after any restore |

## The retention job

Runs once a day (`Retention:RunAtHour`, UTC) and on demand:

```
dotnet Maq3ad.Platform.Api.dll -- retention run
```

| Rule | Setting | Default |
|---|---|---|
| Contact details of orders and bookings that ended unpaid | `UnpaidContactHours` | 24 hours |
| Contact details of paid ones, after the match, the slot or the cancellation | `FinishedContactDays` | 30 days |
| Guests who never booked, after their last activity | `IdleGuestDays` | 30 days |
| Guests with old bookings; members, **in demo mode only** | `InactiveAccountDays` | 90 days |
| Audit entries | `AuditMonths` | 12 months |

Accounts with something still ahead are never touched. Accounts are erased through the same
`AccountLifecycle` a customer's own "delete my account" uses, so both leave the same trace:
none. Outside demo mode members are not erased for inactivity, because they would have to be
warned first and the platform sends no such message yet.

## What a customer can do, and where

| Right | Site | Panel, for someone who asks another way |
|---|---|---|
| See and download everything | Account → Download my data (`GET /me/export`) | Customer → Export |
| Correct | Account (`PATCH /me`) | ask the customer to do it, or erase and start again |
| Erase | Account → Delete (`DELETE /me`) | Customer → Erase, with a reason |
| Withdraw marketing consent | Account, one switch | – |

Staff check who is asking before they export or erase for someone: the request must come from
the e-mail or phone on the account. There is no bulk export of customers.
