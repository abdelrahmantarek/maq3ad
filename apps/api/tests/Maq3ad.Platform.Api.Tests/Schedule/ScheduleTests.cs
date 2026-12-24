using System.Text;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Schedule;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Schedule;

/// <summary>Two sources of their own kinds, so that these tests hold whatever the domains contribute.</summary>
public sealed class ScheduleApp() : TestApp(new TestAppSettings
{
    Services = services => services
        .AddSingleton<FakeBookings>()
        .AddScoped<IScheduleSource>(provider => new FakeSource("probe-a", provider.GetRequiredService<FakeBookings>()))
        .AddScoped<IScheduleSource>(provider => new FakeSource("probe-b", provider.GetRequiredService<FakeBookings>())),
})
{
    public ScheduleItem Add(
        TestClient client, double startsInHours, string status = ScheduleStatuses.Confirmed, string kind = "probe-a",
        string? notice = null, double? deadlineInMinutes = null, double hours = 2, string title = "Falcons v Stars")
    {
        var id = Guid.NewGuid();
        var start = Now.AddHours(startsInHours);
        var item = new ScheduleItem(
            kind, id, $"MQ-{id.ToString("N")[..6].ToUpperInvariant()}", status, new Localized("الصقور ضد النجوم", title),
            new Localized("الدوري، الجولة 3", "League, round 3"),
            new SchedulePlace(new Localized("استاد الواحة", "Oasis Stadium"), new Localized("الرياض", "Riyadh")),
            start, start.AddHours(hours), "Asia/Riyadh", 2, 25_000, "SAR",
            deadlineInMinutes is { } minutes ? Now.AddMinutes(minutes) : null,
            status is ScheduleStatuses.Confirmed or ScheduleStatuses.Completed ? start.AddDays(-1) : null, notice, $"/bookings/tickets/{id}");
        Services.GetRequiredService<FakeBookings>().Items.Add((client.UserId, item));
        return item;
    }
}

public sealed class FakeBookings
{
    public List<(Guid Owner, ScheduleItem Item)> Items { get; } = [];
}

/// <summary>Honours the filter exactly as a query would.</summary>
internal sealed class FakeSource(string kind, FakeBookings bookings) : IScheduleSource
{
    public string Kind => kind;

    public Task<IReadOnlyList<ScheduleItem>> ListAsync(Guid userId, ScheduleFilter filter, CancellationToken cancellationToken) =>
        Task.FromResult<IReadOnlyList<ScheduleItem>>([.. bookings.Items
            .Where(row => row.Owner == userId && row.Item.Kind == kind)
            .Select(row => row.Item)
            .Where(item => (filter.Statuses is null || filter.Statuses.Contains(item.Status))
                && (filter.EndsAfter is null || item.EndsAt > filter.EndsAfter)
                && (filter.StartsBefore is null || item.StartsAt < filter.StartsBefore))]);

    public Task<ScheduleItem?> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken) =>
        Task.FromResult(bookings.Items.Where(row => row.Owner == userId && row.Item.Id == id && row.Item.Kind == kind)
            .Select(row => row.Item).SingleOrDefault());
}

public sealed class ScheduleTests(ScheduleApp app) : IClassFixture<ScheduleApp>
{
    [Fact]
    public async Task Bookings_of_every_kind_are_one_list_split_into_upcoming_and_past()
    {
        var guest = await app.GuestAsync();
        var later = app.Add(guest, 48);
        var sooner = app.Add(guest, 24, kind: "probe-b");
        var running = app.Add(guest, -1);
        var held = app.Add(guest, 72, ScheduleStatuses.Held, deadlineInMinutes: 5);
        var calledOff = app.Add(guest, 30, ScheduleStatuses.Cancelled, notice: ChangeNoticeKinds.CancelledByStaff);
        var given = app.Add(guest, 31, ScheduleStatuses.Cancelled);
        var expired = app.Add(guest, 32, ScheduleStatuses.Expired);
        var done = app.Add(guest, -50, ScheduleStatuses.Completed);
        app.Add(await app.GuestAsync(), 24);

        var upcoming = await ListAsync(guest, "");
        var past = await ListAsync(guest, "?scope=past");
        var all = await ListAsync(guest, "?scope=all");

        // What staff called off stays in sight until its time has passed: nobody should travel for nothing.
        Assert.Equal([running.Id, sooner.Id, calledOff.Id, later.Id, held.Id], upcoming.Items.Select(item => item.Id));
        Assert.Equal([expired.Id, given.Id, done.Id], past.Items.Select(item => item.Id));
        Assert.Equal(8, all.Total);
        Assert.Equal(all.Items.OrderBy(item => item.StartsAt), all.Items);
        Assert.InRange(upcoming.ServerTime, app.Now.AddMinutes(-1), app.Now);
    }

    [Fact]
    public async Task Pages_and_days_narrow_the_list()
    {
        var guest = await app.GuestAsync();
        var zone = ZonedTime.Zone("Asia/Riyadh");
        var day = ZonedTime.LocalDate(app.Now, zone).AddDays(10);
        double HoursUntil(DateOnly date, int hour) => (ZonedTime.ToUtc(date, new TimeOnly(hour, 0), zone) - app.Now).TotalHours;
        app.Add(guest, HoursUntil(day.AddDays(-1), 20));
        var early = app.Add(guest, HoursUntil(day, 1));
        var late = app.Add(guest, HoursUntil(day, 21));
        app.Add(guest, HoursUntil(day.AddDays(1), 1));

        Assert.Equal([early.Id, late.Id], (await ListAsync(guest, $"?from={day:yyyy-MM-dd}&to={day:yyyy-MM-dd}")).Items.Select(item => item.Id));
        var second = await ListAsync(guest, "?page=2&pageSize=3");
        Assert.Equal((4, 2, 3, 1), (second.Total, second.Page, second.PageSize, second.Items.Count));
        Assert.Empty((await ListAsync(guest, "?page=9")).Items);
    }

    [Fact]
    public async Task Wrong_questions_are_refused()
    {
        var guest = await app.GuestAsync();

        (await guest.GetAsync("me/schedule?scope=tomorrow")).ExpectInvalid("scope");
        (await guest.GetAsync("me/schedule?from=2027-02-30")).ExpectInvalid("from");
        (await guest.GetAsync("me/schedule?from=2027-02-02&to=2027-02-01")).ExpectInvalid("to");
        (await guest.GetAsync("me/schedule?to=9999-12-31")).ExpectInvalid("to");
        foreach (var path in new[] { "me/schedule", "me/schedule/next", "me/schedule/pending", "me/schedule.ics", "me/calendar-feed" })
        {
            (await app.Visitor().GetAsync(path)).ExpectProblem(401, "unauthenticated");
        }
    }

    [Fact]
    public async Task The_countdown_runs_to_the_next_confirmed_start()
    {
        var guest = await app.GuestAsync();
        Assert.Null((await guest.GetAsync("me/schedule/next")).Read<NextScheduleItem>().Item);
        app.Add(guest, -1);
        app.Add(guest, 1, ScheduleStatuses.Held, deadlineInMinutes: 5);
        app.Add(guest, 9);
        var next = app.Add(guest, 5, kind: "probe-b");

        Assert.Equal(next.Id, (await guest.GetAsync("me/schedule/next")).Read<NextScheduleItem>().Item!.Id);
    }

    [Fact]
    public async Task Unpaid_bookings_are_listed_by_urgency_until_their_deadline()
    {
        var guest = await app.GuestAsync();
        var relaxed = app.Add(guest, 10, ScheduleStatuses.PendingPayment, deadlineInMinutes: 20);
        var urgent = app.Add(guest, 40, ScheduleStatuses.Held, deadlineInMinutes: 3);
        app.Add(guest, 20, ScheduleStatuses.Held, deadlineInMinutes: -1);
        app.Add(guest, 20);

        Assert.Equal([urgent.Id, relaxed.Id],
            (await guest.GetAsync("me/schedule/pending")).Read<PendingScheduleItems>().Items.Select(item => item.Id));
    }

    [Fact]
    public async Task G2_a_calendar_file_is_valid_and_says_that_it_is_a_demo()
    {
        var guest = await app.GuestAsync();
        var tricky = "Falcons, \"the\" Stars; and \\ friends\r\nBEGIN:VALARM " + new string('x', 90);
        var item = app.Add(guest, 24, title: tricky);
        app.Add(guest, 25, ScheduleStatuses.Held, deadlineInMinutes: 5);

        var response = await guest.GetAsync("me/schedule.ics");

        response.Expect(200);
        Assert.Equal("text/calendar; charset=utf-8", response.Message.Content.Headers.ContentType!.ToString());
        Assert.Equal("maq3ad-schedule.ics", response.Message.Content.Headers.ContentDisposition!.FileName);
        var lines = Unfold(response.Bytes);
        Assert.Equal(("BEGIN:VCALENDAR", "VERSION:2.0", "END:VCALENDAR"), (lines[0], lines[1], lines[^1]));
        Assert.Single(lines, line => line == "BEGIN:VEVENT");
        Assert.DoesNotContain(lines, line => line.StartsWith("BEGIN:VALARM", StringComparison.Ordinal));
        Assert.Contains($"UID:probe-a-{item.Id}@maq3ad", lines);
        Assert.Contains($"DTSTART:{item.StartsAt.UtcDateTime:yyyyMMdd'T'HHmmss'Z'}", lines);
        Assert.Contains($"DTEND:{item.EndsAt.UtcDateTime:yyyyMMdd'T'HHmmss'Z'}", lines);
        Assert.Contains(lines, line => line.StartsWith("SUMMARY:Falcons\\, \"the\" Stars\\; and \\\\ friends\\nBEGIN:VALARM xxx", StringComparison.Ordinal));
        Assert.Contains(lines, line => line.StartsWith("DESCRIPTION:", StringComparison.Ordinal) && line.Contains("Reference: ", StringComparison.Ordinal));
        Assert.Contains($"URL:http://localhost:5300/en{item.Path}", lines);
    }

    [Fact]
    public async Task One_booking_can_be_downloaded_in_either_language()
    {
        var guest = await app.GuestAsync();
        var item = app.Add(guest, 24, kind: "probe-b");
        var cancelled = app.Add(guest, 24, ScheduleStatuses.Cancelled);

        var arabic = await guest.GetAsync($"me/schedule/probe-b/{item.Id}.ics?lang=ar");
        var lines = Unfold(arabic.Bytes);
        Assert.Contains("SUMMARY:الصقور ضد النجوم", lines);
        Assert.Contains(lines, line => line.StartsWith("DESCRIPTION:", StringComparison.Ordinal) && line.Contains("رقم الحجز: ", StringComparison.Ordinal));
        // The same entry in both languages, so that importing twice updates it.
        Assert.Contains($"UID:probe-b-{item.Id}@maq3ad", lines);
        Assert.Contains($"UID:probe-b-{item.Id}@maq3ad", Unfold((await guest.GetAsync($"me/schedule/probe-b/{item.Id}.ics?lang=en")).Bytes));
        Assert.Contains("STATUS:CANCELLED", Unfold((await guest.GetAsync($"me/schedule/probe-a/{cancelled.Id}.ics")).Bytes));

        (await guest.GetAsync($"me/schedule/probe-a/{item.Id}.ics")).ExpectProblem(404, "not_found");
        (await guest.GetAsync($"me/schedule/nothing/{item.Id}.ics")).ExpectProblem(404, "not_found");
        (await (await app.GuestAsync()).GetAsync($"me/schedule/probe-b/{item.Id}.ics")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task A_subscription_works_without_a_session_until_it_is_rotated_or_revoked()
    {
        var member = await app.MemberAsync("subscriber@maq3ad.test", name: "Subscriber Name", phone: "+201005550001");
        var coming = app.Add(member, 24);
        var recent = app.Add(member, -48, ScheduleStatuses.Completed);
        app.Add(member, -24 * 40, ScheduleStatuses.Completed);
        app.Add(member, 24, ScheduleStatuses.Cancelled);
        Assert.False((await member.GetAsync("me/calendar-feed")).Read<CalendarFeedInfo>().Active);

        var first = await SubscribeAsync(member);
        var file = await app.Visitor().GetAsync(first);

        file.Expect(200);
        var text = Encoding.UTF8.GetString(file.Bytes);
        var lines = Unfold(file.Bytes);
        Assert.Equal(new[] { $"UID:probe-a-{coming.Id}@maq3ad", $"UID:probe-a-{recent.Id}@maq3ad" }.Order(),
            lines.Where(line => line.StartsWith("UID:", StringComparison.Ordinal)).Order());
        Assert.Contains("SUMMARY:الصقور ضد النجوم", lines);
        Assert.DoesNotContain("Subscriber", text, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("5550001", text, StringComparison.Ordinal);
        // Only a hash is stored.
        Assert.Empty(await app.FindTextAsync(TokenOf(first)));
        var info = (await member.GetAsync("me/calendar-feed")).Read<CalendarFeedInfo>();
        Assert.True(info is { Active: true, CreatedAt: not null });

        var second = await SubscribeAsync(member);
        (await app.Visitor().GetAsync(first)).ExpectProblem(404, "not_found");
        (await app.Visitor().GetAsync(second)).Expect(200);

        (await member.DeleteAsync("me/calendar-feed")).Expect(204);
        (await app.Visitor().GetAsync(second)).ExpectProblem(404, "not_found");
        (await app.Visitor().GetAsync("calendar/guess.ics")).ExpectProblem(404, "not_found");
    }

    [Fact]
    public async Task AC4_deleting_the_account_ends_the_subscription()
    {
        var guest = await app.GuestAsync();
        var link = await SubscribeAsync(guest);

        (await guest.DeleteAsync("me", new { confirm = "DELETE" })).Expect(204);

        (await app.Visitor().GetAsync(link)).ExpectProblem(404, "not_found");
    }

    private static async Task<SchedulePage> ListAsync(TestClient client, string query) =>
        (await client.GetAsync($"me/schedule{query}")).Read<SchedulePage>();

    private static async Task<string> SubscribeAsync(TestClient client)
    {
        var url = (await client.PostAsync("me/calendar-feed")).Read<CalendarFeedLink>().Url;
        Assert.Matches("^http://localhost:5300/api/app/v1/calendar/[A-Za-z0-9_-]{43}\\.ics$", url);
        return new Uri(url).AbsolutePath;
    }

    private static string TokenOf(string path) => Path.GetFileNameWithoutExtension(path);

    /// <summary>Checks the line rules of RFC 5545 and undoes the folding.</summary>
    private static List<string> Unfold(byte[] file)
    {
        var text = new UTF8Encoding(false, throwOnInvalidBytes: true).GetString(file);
        Assert.EndsWith("\r\n", text, StringComparison.Ordinal);
        Assert.DoesNotContain('\n', text.Replace("\r\n", "", StringComparison.Ordinal));
        Assert.All(text.Split("\r\n"), line => Assert.InRange(Encoding.UTF8.GetByteCount(line), 0, 75));
        return [.. text.Replace("\r\n ", "", StringComparison.Ordinal).Split("\r\n", StringSplitOptions.RemoveEmptyEntries)];
    }
}
