# Extending the API

How a domain plugs into `apps/api`. Read `architecture.md` first for the rules; this file has the
exact seams. Namespaces are `Maq3ad.Platform.Api.<Folder>`.

## Adding a domain

1. `<Domain>/<Domain>Setup.cs`: register everything in `Add<Domain>(services, configuration)`.
   `Program.cs` already calls it.
2. `Data/PlatformDbContext.<Domain>.cs`: the `DbSet`s and the mapping.
3. Services, controllers, errors and tests in the domain's folder.

```csharp
// Data/PlatformDbContext.Pitches.cs
public sealed partial class PlatformDbContext
{
    public DbSet<Pitch> Pitches => Set<Pitch>();

    partial void ConfigurePitches(ModelBuilder builder) => builder.Entity<Pitch>(pitch =>
    {
        pitch.Property(row => row.Slug).HasMaxLength(64);
        pitch.HasIndex(row => row.Slug).IsUnique();
        pitch.HasLocalized(row => row.Name, maxLength: 120);      // columns NameAr, NameEn
    });
}
```

An entity that implements `IVersioned` gets its `Version` checked and raised with every tracked
save. `ExecuteUpdate` bypasses that: set `Version + 1` yourself.

### Migrations

Every change of the model needs a migration. In `apps/api`, once `dotnet tool restore` has run:

```bash
dotnet ef migrations add AddPitchPhotos --project src/Maq3ad.Platform.Api --output-dir Data/Migrations
```

- Name it after the change and read what was generated: a renamed column comes out as a dropped and
  an added one, which loses its data. No database is needed for this step.
- `dotnet run --project src/Maq3ad.Platform.Api -- db migrate` applies it, `db reset` starts over.
- What the model cannot say (exclusion constraints, triggers) goes into the same migration with
  `migrationBuilder.Sql(…)`; `Data/Migrations/Protections.cs` has the existing ones. Add the name of a new one
  to the test `The_migrations_contain_the_protections`. Quote and qualify tables: `platform."PitchBookings"`.
- A migration that has reached another machine is never edited; correct it with the next one.
- During a rollout the old version still runs on the new tables: add a column first, use it, and
  drop the old one in a later release.

## Endpoints

Derive from the class of the surface. Route templates are relative to its base path, and the
policy is already applied:

| Base class | Path | Policy |
|---|---|---|
| `AppApiController` | `/api/app/v1` | `Policies.Customer` (guest or member) |
| `PanelApiController` | `/api/panel/v1` | `Policies.Staff` (second factor done) |
| `DevApiController` | `/api/dev` | none; exists in development only |

```csharp
[Route("pitch-bookings")]
public sealed class PitchBookingsController(PitchBookingsService bookings, ICurrentUser current) : AppApiController
{
    [HttpPost]
    public async Task<ActionResult<PitchBooking>> Create(CreatePitchBooking body, CancellationToken cancellationToken) =>
        RespondCreated(await bookings.HoldAsync(current.RequiredId, body, cancellationToken));
}
```

- `Respond(result)`, `RespondCreated(result)` and `Fail(error)` turn results into responses.
- Admin only: add `[Authorize(Policy = Policies.Admin)]`.
- Public: add `[AllowAnonymous]` **and** list the route for the test `No_endpoint_is_public_by_accident`,
  in a file of your own:

  ```csharp
  // tests/…/<Domain>/PublicEndpoints.cs
  namespace Maq3ad.Platform.Api.Tests.Core;

  public static partial class DomainPublicEndpoints
  {
      private static readonly string[] PitchesEndpoints = ["GET api/app/v1/pitches/{slug}"];
  }
  ```

- On a public endpoint `ICurrentUser.Id` is null for a visitor; elsewhere use `RequiredId`.
- Responses are `Cache-Control: no-store` unless the action sets its own header. For answers that
  are polled: `if (ClientHas($"{revision}")) return StatusCode(304);`.
- `HttpContext.Language()` is the caller's language (`ar` or `en`).
- Every write already needs the client header, must come from our own sites and counts against a
  limit per session. Add `[EnableRateLimiting(RateLimits.Sensitive)]` only where secrets are guessed.

### Input

Request types are records. A non-nullable reference is required; make optional properties nullable
**with a default** (`string? Note = null`). `[StringLength]` and `[Range]` on record parameters work and
answer with the contract's codes. For the rest use `InputChecks`, which reports all fields at once:

```csharp
var checks = new InputChecks()
    .That(body.Slots >= 1, "slots", FieldErrors.OutOfRange)
    .OptionalText(body.Note, "note", 200);
if (checks.Failed(out var error)) return error;
```

`Text` and `OptionalText` also refuse control characters, line breaks and characters that override the reading
direction. Add `lines: true` when the client shows a text area. What no field accepts, such as `\0`, is refused
before your code runs, in bodies, queries and paths.

`Contact.Clean(body.Contact)` validates a contact and puts the phone in E.164; `Emails.Clean` does the same
for an address. In a `PATCH` body declare a property as `Optional<string?> Note = default`: `IsSent` tells an
explicit `null`, which clears the value, from a property that was left out.

## Results, errors and transactions

```csharp
public static class PitchErrors
{
    public static readonly ErrorDef TooManySlots = new("too_many_slots", 422,
        "يمكنك حجز {max} ساعات متتالية بحد أقصى.", "You can book up to {max} hours in a row.");
}

return PitchErrors.TooManySlots.With(("max", 4));     // params.max, and {max} in the text
```

Do every change in `db.InTransactionAsync`. It commits when the result is a success, rolls back when
it is an error or an exception, joins a transaction that is already open, and answers
`version_conflict` for a stale `Version`:

```csharp
return await db.InTransactionAsync<PitchBooking>(async token =>
{
    …
    try { await db.SaveChangesAsync(token); }
    catch (DbUpdateException exception) when (exception.IsExclusionViolation("EX_PitchSlots_NoOverlap"))
    {
        return PitchErrors.SlotUnavailable;
    }

    return await ReadAsync(id, token);
}, cancellationToken);
```

`IsUniqueViolation(name)`, `IsExclusionViolation(name)` and `IsTransient()` look through EF's wrapper.

### Idempotency

Claim the `requestId` first, inside the transaction. For a create, choose the id beforehand:

```csharp
var id = Guid.CreateVersion7(time.Now());
var claim = await requests.ClaimAsync(                       // IRequestLedger
    customerId, "pitchBooking.create", body.RequestId,
    RequestIds.Fingerprint(body.PitchId, body.StartsAt, body.Slots), id, token);
if (claim.Failed) return claim.Error;                        // request_mismatch, validation_failed
if (claim.Value.Replayed) return await ReadAsync(claim.Value.SubjectId, token);
```

A double click waits for the first call and then replays it. When the work fails the claim is
rolled back with it, so the customer can try again with the same id. Put everything except the
`requestId` in the fingerprint; leave `acceptance` out.

## Time, money, references

- Inject `TimeProvider` and call `time.Now()` (UTC, cut to what PostgreSQL stores). Never use
  `DateTimeOffset.UtcNow` or SQL `now()`: development and tests move the clock.
- `ZonedTime.ToUtc(date, time, zone)`, `StartOfDay`, `EndOfDay`, `ToLocal`, `IsSkipped`, `IsRepeated`.
- `Money.Fee(priceMinor, ratePercent)`, `Pricing.Of(subtotal, fees)`, `Money.Currency`;
  `Money.Text(minor)` writes an amount into an audit summary (`3150.00 SAR`).
- `ReferenceCodes.New(ReferenceCodes.PitchBooking)`; `ReferenceCodes.Normalize(input, prefix)` reads
  what people type. Column length: `ReferenceCodes.Length`.
- `query.ToPagedAsync(new PageRequest(page, pageSize), token)`.
- Shared contract types: `Localized`, `Contact`, `Pricing`, `ChangeNotice` (+ `ChangeNoticeKinds`),
  `PanelCustomerRef` (masks the phone), `PaymentInfo`, `Actors`.

## Seams

Register implementations as **scoped** in your `Add<Domain>`.

### `IDevelopmentSeeder`: sample data

```csharp
int Order { get; }                            // staff 15, catalogues 20-29, bookings 30-39
Task SeedAsync(CancellationToken cancellationToken);
```

Must do nothing when its data exists. Runs with `db seed` and `db reset`, on a server only for a public demo and with
the application's own database user, so it cannot change tables. All seeders share one transaction. Passwords come from
`SeedPasswords.Resolve(configuration, "Seed:StaffPassword", email)`.

### `ISiteCache`: the site's cached pages

```csharp
site.Invalidate(SiteCacheTags.Matches, SiteCacheTags.Match(match.Slug));
```

The public pages of the site are prerendered. Call this next to every write that changes what a visitor without a
session can read there, and only when something really changed. Holds, bookings and sales are not such writes: the
site reads availability in the browser.

- Inside `InTransactionAsync` the message waits for the outermost commit and is dropped with a rollback. The same is
  open to anything else through `db.AfterCommit(…)`, for quick work in memory that cannot fail.
- It is sent in the background: the request does not wait and does not fail. Three attempts, then one warning in the
  log; the page's own lifetime on the site is the fallback.
- A new tag has to be added on the site as well (`lib/revalidation.ts`), which refuses the ones it does not know.
- Tests: `SiteCacheApp` records what the site receives.

### `IPaymentSubject`: something that can be paid

```csharp
string Kind { get; }                          // PaymentSubjectKinds.Tickets | Pitch
Task<Result<PaymentSubjectState>> ConfirmPaidAsync(Payment payment, CancellationToken cancellationToken);
Task<PaymentSubjectState> DescribeAsync(Guid subjectId, CancellationToken cancellationToken);
```

`ConfirmPaidAsync` runs inside the payment's transaction. Lock your row (or update it conditionally)
before anything else, check your own status and deadline, and return `PaymentErrors.Expired` or
`PaymentErrors.NotPending` when it can no longer be paid.

The other direction is `PaymentsService`, called from inside your transaction **after** your own row
is locked (the order is always subject, then payment):

```csharp
await payments.OpenAsync(kind, subjectId, customerId, amountMinor, dueAt, token);     // pending
await payments.RecordOnSiteAsync(kind, subjectId, customerId, amountMinor, token);    // paid at the desk
long? refunded = await payments.CloseAsync(kind, subjectId, token);                   // cancel, expire
await payments.FindAsync(kind, subjectId, token);                                     // PaymentInfo?
await payments.FindAsync(kind, subjectIds, token);                                    // for lists
```

`CloseAsync` refunds a paid payment in full and returns the amount; it cancels a pending one and
returns null.

### `IExpiring`: deadlines

```csharp
Task<int> ExpireAsync(DateTimeOffset now, CancellationToken cancellationToken);
```

Called about every 15 seconds in a scope of its own; open your own transactions and use conditional
updates. It only tidies up: every read and write must compare deadlines with the clock itself.

### `IScheduleSource`: my schedule

```csharp
string Kind { get; }                          // ScheduleKinds.Match | Pitch
Task<IReadOnlyList<ScheduleItem>> ListAsync(Guid userId, ScheduleFilter filter, CancellationToken cancellationToken);
Task<ScheduleItem?> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken);
```

Apply `filter.Statuses`, `filter.EndsAfter` and `filter.StartsBefore` in the query. Sorting, paging and
scopes are done centrally. An item whose deadline has passed is already `expired`.

Fill `ConfirmedAt` with the time the booking was confirmed and keep it after a cancellation; it is null for
a hold and for whatever ended before it was confirmed. Fill `Notice`: a cancelled booking whose notice is `cancelledByStaff` or `matchCancelled` stays among the
upcoming ones until its time has passed, so that nobody travels for nothing. `FindAsync` also returns
cancelled and expired items; their calendar file says so.

### `IAccountDataSource`: export, erasure, merging, retention

```csharp
string Section { get; }                       // property of the export
IReadOnlyCollection<Type> Covers { get; }     // entities with [PersonalData] columns
Task<object?> ExportAsync(Guid userId, CancellationToken cancellationToken);
Task<IReadOnlyList<ErasurePreviewItem>> PreviewErasureAsync(Guid userId, CancellationToken cancellationToken);
Task EraseAsync(Erasure erasure, CancellationToken cancellationToken);
Task MergeAsync(Guid guestId, Guid memberId, CancellationToken cancellationToken);
Task<int> EraseStaleAsync(StaleCutoffs cutoffs, CancellationToken cancellationToken);
```

- Mark every column with a name, phone, e-mail, note or reason with `[PersonalData]`
  (`Microsoft.AspNetCore.Identity`); `Contact` is marked already. A test fails when a marked entity has no source.
- `EraseAsync` first cancels the upcoming bookings the preview listed (with their refunds), then
  empties those columns in every row, history included. The bookings stay; `Users` keeps an empty row,
  so foreign keys hold.
- `MergeAsync` moves the guest's rows to the member at sign-in.
- `EraseStaleAsync` does the same emptying for bookings older than the cut-offs, whoever they belong to.
- Prove it: `Assert.Empty(await app.FindTextAsync("the name"))`.

Callers use `AccountLifecycle` (`ExportAsync`, `PreviewErasureAsync`, `EraseAsync`, `EraseStaleAsync`),
never the sources. The panel passes `DataRequestChannels.Staff`, the retention job `Retention`.

### `ICustomerFileSource`: the customer file in the panel

```csharp
string Section { get; }                       // "ticketOrders" | "pitchBookings"
Task<IReadOnlyList<object>> ListAsync(Guid userId, CancellationToken cancellationToken);
Task<IReadOnlyDictionary<Guid, CustomerActivity>> SummarizeAsync(IReadOnlyCollection<Guid> userIds, CancellationToken cancellationToken);
```

### `IConsoleCommand`: `dotnet run -- <name> <arguments>`

```csharp
string Name { get; }
string Usage { get; }
Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken);   // 0, 1 or 2
```

For work on a timer derive from `PeriodicWorker` (`Workers:Enabled` switches all of them off in tests).

## Services to call

| Service | Use |
|---|---|
| `ICurrentUser` | who is signed in: `Id`, `RequiredId`, `IsStaff`, `IsAdmin`, `PendingStaffId` |
| `IDemoMode` | before storing: `Contact(contact, language)`, `Name`, `Phone`, `FreeText`, `AcceptsEmail` |
| `IConsentLog` | `AcceptAsync(userId, acceptance, ConsentSources.Pitch, bookingId, language, token)` in the checkout's transaction; returns the terms version to keep on the order |
| `IAuditLog` | `RecordAsync("pitchBooking.move", "pitchBooking", id, code, summary)` in the same transaction as the change, or before returning personal data. Ids and references only, never a name |
| `IMailer` | `SendAsync(new MailMessage(to, kind, subject, text), token)`; never rely on delivery |

A link in an e-mail that carries a secret puts it behind the `#`, where neither a server log nor a
`Referer` header sees it: `{SiteUrl}/{locale}/reset-password#userId={id}&token={token}`, and the same for
`verify-email`. The page reads the secret and posts it.

Text that staff write (a reason, a note) is stored as written, also in demo mode; text from
customers goes through `FreeText`.

### Signing staff in

- `PasswordCheck.SignInAsync(email, password, UserKinds.Staff, token)` counts failures, pauses the account
  and always answers `invalid_credentials`. Every attempt is counted before the password is compared, so call it
  (and `ConfirmAsync`) outside a transaction, whose rollback would forget the attempt; inside one it throws.
  `PasswordCheck.SetAsync` stores a new password.
- `ISignIn.StartAsync(user, complete: false, token)` after the password: a ten-minute session that opens
  nothing. The sign-in endpoints are `[AllowAnonymous]` and read `ICurrentUser.PendingStaffId`.
- `ISignIn.StartAsync(user, complete: true, token)` after the second factor replaces it with the real one.
- `ISignIn.EndAsync(token)` signs out.
- A changed `SecurityStamp` or `Active = false` ends a user's sessions with the next request.
- Everyone at once: `SessionStore.RevokeEveryoneAsync`, `CalendarFeeds.RevokeEveryoneAsync`.

## Settings

```csharp
services.AddCheckedOptions<TicketingOptions>(configuration, "Ticketing", (options, environment) =>
    CheckedOptions.SecretProblem("Ticketing:SigningKey", options.SigningKey, environment) is { } problem ? [problem] : []);
```

The checks run when the application starts and list everything that is wrong. Development may fall
back to a default; elsewhere a missing secret or a placeholder stops the start. Defaults that are not
secret belong in the options class, not in `appsettings.json`.

## Tests

The tests need PostgreSQL. They use the server of `ConnectionStrings:Platform` (environment variable
`ConnectionStrings__Platform`, or the ignored file `src/Maq3ad.Platform.Api/appsettings.Local.json`), create
databases named `maq3ad_test_…` there and drop them.

```csharp
public sealed class HoldTests(SeededTestApp app) : IClassFixture<SeededTestApp>   // or TestApp: empty tables
{
    [Fact]
    public async Task Two_customers_cannot_hold_the_same_seat()
    {
        TestClient[] guests = [await app.GuestAsync(), await app.GuestAsync()];

        var answers = await TestApp.RaceAsync(2, index =>
            guests[index].PutAsync($"matches/{matchId}/hold", new { seats = new[] { 12 } }));

        Assert.Single(answers, answer => answer.Status == 200);
        Assert.Single(answers, answer => answer.Status == 409).ExpectProblem(409, "seats_unavailable");
    }
}
```

- Clients: `app.Visitor()`, `GuestAsync()`, `MemberAsync()`, `StaffAsync(StaffRoles.Staff)`. Paths are relative to
  the surface; messages come in English.
- Responses: `Read<T>(status)`, `Json`, `ExpectProblem(status, code)`, `ExpectInvalid(field)`.
- Clock: `app.Clock.Advance(…)`, `app.Clock.SetUtcNow(…)`, `app.Now`; then `app.ExpireAsync()` runs the expiry work.
- Services and rows: `app.UseAsync(services => …)`, `app.DbAsync(db => …)`.
- Other settings: `await using var app = await TestApp.StartAsync(s => s.Values["Demo:Enabled"] = "true")`.
- A class fixture shares its database and clock between the tests of the class.
