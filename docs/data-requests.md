# Requests about personal data

What staff do when somebody writes, calls or comes to the desk to see, get, correct or erase
personal data. Handing a file to the wrong person, or erasing or changing the wrong person's
data, is itself a leak. **Check who is asking first, then act.**

This is an operating procedure, not legal advice. **A lawyer reviews it before there are any real
customers**, and decides what has to be answered and how fast. Until then, every request reaches
an admin the day it arrives.

## Send them to the site first

Whoever can still open their bookings on the site needs nobody: Account → "Download my data" and
"Delete my account" (for guests "Delete my data") work at once, and members correct their details
there. A member who forgot the password resets it by e-mail. Go on only when that does not work
for them.

## Before the check, say nothing

The answer is the same whether we know the person or not:

> I can't say whether we hold anything until I have checked who is asking.

- Do not confirm that a booking, an order or an account exists.
- Do not read out or hint at a name, a number, a time or a place. The caller says them, staff
  compare in silence.
- Do not say which part was wrong. "I could not confirm it" is enough.

## Check who is asking

Only what was stored **before** the request counts. The number on the display, the sender's
name, a screenshot and a new address prove nothing.

**A member** (has an account). An admin does this check, because only admins can open a customer's file.

1. The request comes from the e-mail address on the account. If it came any other way, ask them to
   write from that address.
2. Answer to the address on the account, typed from the customer's file and not with "reply". Act
   once they have confirmed from there.

**A guest, or somebody booked in by staff**

1. They give the booking or order number **and** the last four digits of the phone on it. Both
   must match.
2. End the call and call back the number stored on that booking ("Show number", which is
   audited). Never the number they called from, and never a new one they offer.
3. Whoever answers says their name and what they asked for, without help. If it is somebody
   else, end the call without saying what it was about.

**Before exporting or erasing,** the admin also looks in the audit log for a recent
`pitchBooking.correctContact` or `ticketOrder.correctContact` on that booking. If there is one,
the call back went to a number that somebody gave us later. It proves nothing, so the answer is no
until there is better proof.

**Stop and pass it to an admin** when

- the number or the address does not match, or they no longer have that phone or mailbox;
- the customer's file also holds bookings under another name or phone;
- they ask for somebody else, whoever they say they are: family, an employer, a lawyer, an authority;
- they press for speed, or something feels wrong.

The admin may refuse. An authority's request goes to the lawyer before anything is said.

**The stored number is itself the mistake?** Then calling it reaches a stranger. The customer opens
the booking under "Bookings" on their own device, in front of staff. If that is not possible, an
admin decides.

## Do what was asked

| They want | An account, or a guest who booked on the site | Booked in by staff, without an account |
|---|---|---|
| To know or get their data | `admin`: Customers → the customer's file → "Download the customer's data" | there is no file: `admin` opens the booking and tells them, on the call back, what it holds |
| A correction | every member of staff: "Correct contact details" on the pitch booking (`PATCH /pitch-bookings/{id}/contact`) or the ticket order (`PATCH /ticket-orders/{id}/contact`). It changes that one booking; members change their account themselves | the same button on the booking |
| Erasure | `admin`: Customers → the customer's file → "Erase customer data…" | `admin`: "Erase contact details" on the booking (`POST /pitch-bookings/{id}/erase-contact`) |

- **Handing over a file.** To a member: the e-mail address on the account. To a guest: in person, or
  to an address they give during the call back. Nothing else goes with it, and the copy on the
  computer is deleted afterwards.
- **Before erasing,** say that it cannot be undone and that erasing a customer also cancels their
  upcoming bookings. Offer the file first. Erasing the contact of a booking made by staff leaves
  the booking in place, but nobody can call about it any more.
- **Nothing left.** Retention removes contact details some time after a booking (see
  [`data-map.md`](data-map.md)). Such a booking can no longer be matched to anybody, so the answer
  is that we hold nothing we can connect to them.

## What stays on record

The panel writes who did what to the audit log by itself. Where it asks for a reason, write why
and how it was checked, and **no personal data**: no name, phone, e-mail or booking number.

- Good: "Asked by the customer, confirmed by call back."
- Bad: "Mona from 0100… wants out, spoke to her brother."

Known names, numbers and addresses are stripped from the reason, a relative's name or a
misspelled one is not.

The panel has no entry for a refused request. Tell the admin that there was one, and why it was
refused, without personal data. If data did go to the wrong person, that is an incident: start
[`incident-response.md`](incident-response.md) at once.
