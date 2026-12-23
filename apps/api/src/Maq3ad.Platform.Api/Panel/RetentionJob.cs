using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <param name="StaleContacts">Bookings and orders that lost their contact details.</param>
/// <param name="Accounts">Accounts that were erased.</param>
/// <param name="AuditEntries">Audit entries that were deleted.</param>
/// <param name="EndedSessions">Rows of sessions that were over already.</param>
/// <param name="Failures">Steps or accounts that failed and will be tried again next time.</param>
public sealed record RetentionReport(int StaleContacts, int Accounts, int AuditEntries, int EndedSessions, int Failures);

/// <summary>
/// Removes personal data that has served its purpose (AC-5), through the same seams a customer's
/// own erasure uses. Safe to run at any time and as often as wanted: it only touches what is past
/// its period, and what failed simply stays due.
/// </summary>
public sealed class RetentionJob(
    IServiceScopeFactory scopes, TimeProvider time, IDemoMode demo, IOptions<RetentionOptions> options, ILogger<RetentionJob> logger)
{
    private const int BatchSize = 200;

    public async Task<RetentionReport> RunAsync(CancellationToken cancellationToken)
    {
        var cutoffs = RetentionRules.CutoffsAt(time.Now(), options.Value, demo.Enabled);
        var failures = 0;
        var contacts = await StepAsync(MaintenanceKinds.StaleContacts, services =>
            services.GetRequiredService<AccountLifecycle>().EraseStaleAsync(
                new StaleCutoffs(cutoffs.UnpaidContact, cutoffs.FinishedContact), cancellationToken));
        var accounts = await StepAsync(MaintenanceKinds.Accounts, _ => EraseAccountsAsync(cutoffs));
        var entries = await StepAsync(MaintenanceKinds.AuditEntries, services =>
            services.GetRequiredService<PlatformDbContext>().AuditEntries
                .Where(entry => entry.At < cutoffs.Audit)
                .ExecuteDeleteAsync(cancellationToken));
        var sessions = await StepAsync(MaintenanceKinds.EndedSessions, services =>
            services.GetRequiredService<SessionStore>().DeleteEndedAsync(cancellationToken));

        var report = new RetentionReport(contacts, accounts, entries, sessions, failures);
        logger.LogInformation(
            "Retention: {Contacts} contacts, {Accounts} accounts, {Entries} audit entries, {Sessions} ended sessions, {Failures} failures",
            report.StaleContacts, report.Accounts, report.AuditEntries, report.EndedSessions, report.Failures);
        return report;

        // One rule's trouble must not stop the others.
        async Task<int> StepAsync(string kind, Func<IServiceProvider, Task<int>> work)
        {
            await using var scope = scopes.CreateAsyncScope();
            try
            {
                var count = await work(scope.ServiceProvider);
                await MaintenanceLog.WriteAsync(scope.ServiceProvider.GetRequiredService<PlatformDbContext>(), time, kind, count, cancellationToken);
                return count;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                failures++;
                logger.LogError(exception, "The retention step {Kind} failed", kind);
                return 0;
            }
        }

        async Task<int> EraseAccountsAsync(RetentionCutoffs due)
        {
            var erased = 0;
            var after = (SeenAt: DateTimeOffset.MinValue, Id: Guid.Empty);
            while (await NextBatchAsync(due, after, cancellationToken) is { Count: > 0 } batch)
            {
                after = (batch[^1].LastSeenAt, batch[^1].Id);
                foreach (var candidate in batch)
                {
                    try
                    {
                        erased += await EraseIfDueAsync(candidate, due, cancellationToken) ? 1 : 0;
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        failures++;
                        logger.LogError(exception, "Erasing the inactive account {UserId} failed", candidate.Id);
                    }
                }
            }

            return erased;
        }
    }

    /// <summary>Accounts nobody used since the earliest cut-off, oldest first, with their bookings counted.</summary>
    private async Task<IReadOnlyList<Candidate>> NextBatchAsync(
        RetentionCutoffs cutoffs, (DateTimeOffset SeenAt, Guid Id) after, CancellationToken cancellationToken)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var accounts = await db.Users.AsNoTracking()
            .Where(user => user.ErasedAt == null && user.MergedIntoId == null
                && ((user.Kind == UserKinds.Guest && user.LastSeenAt < cutoffs.IdleGuest)
                    || (user.Kind == UserKinds.Member && cutoffs.InactiveMember != null && user.LastSeenAt < cutoffs.InactiveMember)))
            .Where(user => user.LastSeenAt > after.SeenAt || (user.LastSeenAt == after.SeenAt && user.Id.CompareTo(after.Id) > 0))
            .OrderBy(user => user.LastSeenAt).ThenBy(user => user.Id)
            .Take(BatchSize)
            .Select(user => new { user.Id, user.Kind, user.LastSeenAt })
            .ToListAsync(cancellationToken);

        var ids = accounts.Select(account => account.Id).ToList();
        var summaries = new List<IReadOnlyDictionary<Guid, CustomerActivity>>();
        foreach (var file in scope.ServiceProvider.GetServices<ICustomerFileSource>())
        {
            summaries.Add(await file.SummarizeAsync(ids, cancellationToken));
        }

        var activity = CustomerActivities.Combine(summaries);
        return
        [
            .. accounts.Select(account => new Candidate(
                account.Id, account.Kind == UserKinds.Guest, account.LastSeenAt, activity.GetValueOrDefault(account.Id))),
        ];
    }

    private async Task<bool> EraseIfDueAsync(Candidate candidate, RetentionCutoffs cutoffs, CancellationToken cancellationToken)
    {
        var account = new AccountActivity(
            candidate.IsGuest,
            CustomerActivities.Latest(candidate.LastSeenAt, candidate.Activity?.LastActivityAt)!.Value,
            candidate.Activity?.Bookings ?? 0,
            HasUpcoming: false);
        if (!RetentionRules.IsAccountDue(account, cutoffs))
        {
            return false;
        }

        // A scope per account: one that fails leaves nothing behind for the next.
        await using var scope = scopes.CreateAsyncScope();
        var lifecycle = scope.ServiceProvider.GetRequiredService<AccountLifecycle>();
        var upcoming = await lifecycle.PreviewErasureAsync(candidate.Id, cancellationToken);
        if (!RetentionRules.IsAccountDue(account with { HasUpcoming = upcoming.Items.Count > 0 }, cutoffs))
        {
            return false;
        }

        var db = scope.ServiceProvider.GetRequiredService<PlatformDbContext>();
        var erased = await db.InTransactionAsync<bool>(async token =>
        {
            // The person may have come back since the list was read.
            var unchanged = await db.Users
                .FromSql($"""SELECT * FROM platform."Users" WHERE "Id" = {candidate.Id} FOR UPDATE""")
                .AsNoTracking()
                .SingleAsync(token);
            if (unchanged.LastSeenAt != candidate.LastSeenAt || unchanged.ErasedAt is not null)
            {
                return false;
            }

            var result = await lifecycle.EraseAsync(candidate.Id, DataRequestChannels.Retention, token);
            return result.Failed ? result.Error : true;
        }, cancellationToken);
        return !erased.Failed && erased.Value;
    }

    private sealed record Candidate(Guid Id, bool IsGuest, DateTimeOffset LastSeenAt, CustomerActivity? Activity);
}

internal static class MaintenanceLog
{
    public static Task WriteAsync(
        PlatformDbContext db, TimeProvider time, string kind, int count, CancellationToken cancellationToken, DateTimeOffset? slot = null)
    {
        var now = time.Now();
        db.MaintenanceRuns.Add(new MaintenanceRun
        {
            Id = Guid.CreateVersion7(now),
            Kind = kind,
            RanAt = now,
            Count = count,
            Slot = slot,
        });
        return db.SaveChangesAsync(cancellationToken);
    }
}
