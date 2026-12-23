using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <summary><c>retention run</c>: the daily job, now.</summary>
internal sealed class RetentionCommand(RetentionJob job) : IConsoleCommand
{
    public string Name => "retention";

    public string Usage => "retention run    erase personal data that is past its period";

    public async Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        if (arguments is not ["run"])
        {
            return 2;
        }

        var report = await job.RunAsync(cancellationToken);
        Console.WriteLine($"Contact details erased from bookings and orders: {report.StaleContacts}");
        Console.WriteLine($"Inactive accounts erased: {report.Accounts}");
        Console.WriteLine($"Audit entries deleted: {report.AuditEntries}");
        Console.WriteLine($"Ended sessions deleted: {report.EndedSessions}");
        if (report.Failures == 0)
        {
            return 0;
        }

        Console.Error.WriteLine($"Failed steps or accounts: {report.Failures}. See the log; they stay due.");
        return 1;
    }
}

/// <summary>
/// <c>access revoke-all confirm</c>: ends every session and calendar link at once. For incidents,
/// see docs/incident-response.md (AC-10).
/// </summary>
internal sealed class AccessCommand(PlatformDbContext db, SessionStore sessions, CalendarFeeds feeds, TimeProvider time) : IConsoleCommand
{
    public string Name => "access";

    public string Usage => "access revoke-all confirm    sign everyone out and stop every calendar link";

    public async Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken)
    {
        if (arguments is not ["revoke-all", "confirm"])
        {
            return 2;
        }

        var ended = await sessions.RevokeEveryoneAsync(cancellationToken);
        await MaintenanceLog.WriteAsync(db, time, MaintenanceKinds.SessionsRevoked, ended, cancellationToken);
        var links = await feeds.RevokeEveryoneAsync(cancellationToken);
        await MaintenanceLog.WriteAsync(db, time, MaintenanceKinds.CalendarLinksRevoked, links, cancellationToken);
        Console.WriteLine($"Sessions ended: {ended}");
        Console.WriteLine($"Calendar links stopped: {links}");
        return 0;
    }
}

/// <summary>
/// The way in when the panel cannot help: the first admin of a new installation, and an admin who
/// lost both the phone and the recovery codes.
/// </summary>
internal sealed class StaffCommand(
    PlatformDbContext db,
    StaffService staff,
    PasswordCheck passwords,
    TemporaryPasswords temporary,
    ILookupNormalizer normalizer,
    IOptions<PanelOptions> options) : IConsoleCommand
{
    public string Name => "staff";

    public string Usage =>
        """
        staff create-admin <email> <name>    create an admin and print a temporary password
        staff reset <email>                  new temporary password, two-factor set up again, all sessions ended
        """;

    public Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken) => arguments switch
    {
        ["create-admin", var email, _, ..] => CreateAsync(email, string.Join(' ', arguments.Skip(2)), cancellationToken),
        ["reset", var email] => ResetAsync(email, cancellationToken),
        _ => Task.FromResult(2),
    };

    private async Task<int> CreateAsync(string email, string name, CancellationToken cancellationToken)
    {
        var created = await staff.AddWithTemporaryPasswordAsync(name, email, StaffRoles.Admin, cancellationToken);
        if (created.Failed)
        {
            Console.Error.WriteLine(created.Error.Def.En);
            return 1;
        }

        Print(created.Value.Password);
        return 0;
    }

    private async Task<int> ResetAsync(string email, CancellationToken cancellationToken)
    {
        var normalized = normalizer.NormalizeEmail(email.Trim());
        var password = StaffPasswords.Temporary();
        var found = await db.InTransactionAsync<bool>(async token =>
        {
            // Locked, so that a password change that is under way ends before the reset or is refused after it.
            var user = await db.Users
                .FromSql(
                    $"""
                    SELECT * FROM platform."Users"
                    WHERE "NormalizedEmail" = {normalized} AND "Kind" = {UserKinds.Staff} FOR UPDATE
                    """)
                .SingleOrDefaultAsync(token);
            if (user is null)
            {
                return false;
            }

            await staff.ResetTwoFactorAsync(user, token);
            await db.SaveChangesAsync(token);
            await passwords.SetAsync(user.Id, password, token);
            await temporary.MarkAsync(user.Id, token);
            return true;
        }, cancellationToken);
        if (found.Failed || !found.Value)
        {
            Console.Error.WriteLine(found.Failed ? found.Error.Def.En : "There is no staff account with this address.");
            return 1;
        }

        Print(password);
        return 0;
    }

    private void Print(string password)
    {
        Console.WriteLine($"Temporary password (shown once): {password}");
        Console.WriteLine($"It works for {options.Value.TemporaryPasswordHours} hours and has to be replaced at the first sign-in.");
    }
}
