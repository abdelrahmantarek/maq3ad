namespace Maq3ad.Platform.Api.Panel;

/// <summary>How long personal data stays (configuration section <c>Retention</c>). See docs/data-map.md.</summary>
public sealed class RetentionOptions
{
    public const string Section = "Retention";

    /// <summary>Turns the daily job off; the command line still works.</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>The UTC hour the daily job runs at.</summary>
    public int RunAtHour { get; set; } = 1;

    /// <summary>Contact details of a booking or an order that was never paid.</summary>
    public int UnpaidContactHours { get; set; } = 24;

    /// <summary>Contact details of a paid booking, counted from the end of the match or slot.</summary>
    public int FinishedContactDays { get; set; } = 30;

    /// <summary>A guest who never booked anything, counted from the last activity.</summary>
    public int IdleGuestDays { get; set; } = 30;

    /// <summary>Guests with old bookings always, and members in demo mode only.</summary>
    public int InactiveAccountDays { get; set; } = 90;

    public int AuditMonths { get; set; } = 12;

    internal static IEnumerable<string> Check(RetentionOptions options, IHostEnvironment environment)
    {
        if (options.RunAtHour is < 0 or > 23)
        {
            yield return $"{Section}:{nameof(RunAtHour)} must be between 0 and 23.";
        }

        // Zero would erase live data on the first run, so every period is at least one unit.
        (string Name, int Value)[] periods =
        [
            (nameof(UnpaidContactHours), options.UnpaidContactHours),
            (nameof(FinishedContactDays), options.FinishedContactDays),
            (nameof(IdleGuestDays), options.IdleGuestDays),
            (nameof(InactiveAccountDays), options.InactiveAccountDays),
            (nameof(AuditMonths), options.AuditMonths),
        ];
        foreach (var (name, _) in periods.Where(period => period.Value < 1))
        {
            yield return $"{Section}:{name} must be at least 1.";
        }
    }
}

/// <summary>Everything older than these instants is due.</summary>
public sealed record RetentionCutoffs(
    DateTimeOffset UnpaidContact,
    DateTimeOffset FinishedContact,
    DateTimeOffset IdleGuest,
    DateTimeOffset InactiveGuest,
    DateTimeOffset? InactiveMember,
    DateTimeOffset Audit);

/// <summary>What the rules need to know about one customer account.</summary>
public sealed record AccountActivity(bool IsGuest, DateTimeOffset LastActivityAt, int Bookings, bool HasUpcoming);

public static class RetentionRules
{
    public static RetentionCutoffs CutoffsAt(DateTimeOffset now, RetentionOptions options, bool demo) => new(
        UnpaidContact: now.AddHours(-options.UnpaidContactHours),
        FinishedContact: now.AddDays(-options.FinishedContactDays),
        IdleGuest: now.AddDays(-options.IdleGuestDays),
        InactiveGuest: now.AddDays(-options.InactiveAccountDays),
        // Outside the demo a member must be warned by e-mail before the account goes, and there is
        // no such message yet, so members are left alone.
        InactiveMember: demo ? now.AddDays(-options.InactiveAccountDays) : null,
        Audit: now.AddMonths(-options.AuditMonths));

    public static bool IsAccountDue(AccountActivity account, RetentionCutoffs cutoffs)
    {
        if (account.HasUpcoming)
        {
            return false;
        }
        var cutoff = account switch
        {
            { IsGuest: true, Bookings: 0 } => cutoffs.IdleGuest,
            { IsGuest: true } => cutoffs.InactiveGuest,
            _ => cutoffs.InactiveMember,
        };
        return cutoff is { } limit && account.LastActivityAt < limit;
    }

    /// <summary>The scheduled moment the daily job should have run at by now.</summary>
    public static DateTimeOffset LatestSlot(DateTimeOffset now, int hour)
    {
        var utc = now.ToUniversalTime();
        var today = new DateTimeOffset(utc.Year, utc.Month, utc.Day, hour, 0, 0, TimeSpan.Zero);
        return today <= utc ? today : today.AddDays(-1);
    }
}
