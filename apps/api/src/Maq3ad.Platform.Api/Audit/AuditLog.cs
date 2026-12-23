using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;

namespace Maq3ad.Platform.Api.Audit;

/// <summary>Something a staff member did or looked at. Holds ids and references, never names.</summary>
public sealed class AuditEntry
{
    public required Guid Id { get; init; }

    public required DateTimeOffset At { get; init; }

    public required Guid ActorId { get; init; }

    /// <summary>The actor's role at that time.</summary>
    public required string ActorRole { get; init; }

    /// <summary>E.g. <c>pitchBooking.move</c>, <c>customer.revealPhone</c>.</summary>
    public required string Action { get; init; }

    /// <summary>E.g. <c>customer</c>, <c>pitchBooking</c>, <c>match</c>.</summary>
    public required string SubjectKind { get; init; }

    public required string SubjectId { get; init; }

    public string? SubjectCode { get; init; }

    public string? Summary { get; init; }
}

/// <summary>
/// Records what staff do and what personal data they look at. Call it in the same transaction as
/// the change, or before returning the data that was viewed.
/// </summary>
public interface IAuditLog
{
    /// <param name="action"><c>&lt;subject&gt;.&lt;verb&gt;</c>, at most 64 characters.</param>
    /// <param name="subjectKind">What it was done to.</param>
    /// <param name="subjectId">Its id.</param>
    /// <param name="subjectCode">Its human reference (<c>ML-…</c>), if it has one.</param>
    /// <param name="summary">Short facts such as "10:00 to 12:00". Never a name, phone, e-mail or free text.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    Task RecordAsync(
        string action, string subjectKind, Guid subjectId, string? subjectCode = null, string? summary = null,
        CancellationToken cancellationToken = default);
}

internal sealed class AuditLog(PlatformDbContext db, ICurrentUser current, TimeProvider time) : IAuditLog
{
    public Task RecordAsync(
        string action, string subjectKind, Guid subjectId, string? subjectCode, string? summary, CancellationToken cancellationToken)
    {
        if (!current.IsStaff)
        {
            throw new InvalidOperationException("Only staff actions are audited; there is no staff member signed in.");
        }

        var now = time.Now();
        db.AuditEntries.Add(new AuditEntry
        {
            Id = Guid.CreateVersion7(now),
            At = now,
            ActorId = current.RequiredId,
            ActorRole = current.StaffRole!,
            Action = action,
            SubjectKind = subjectKind,
            SubjectId = subjectId.ToString(),
            SubjectCode = subjectCode,
            Summary = summary,
        });
        return db.SaveChangesAsync(cancellationToken);
    }
}

/// <summary>Entries cannot be edited; only the retention job may delete old ones.</summary>
internal sealed class AuditLogProtection : ISchemaExtras
{
    public IEnumerable<string> Statements =>
    [
        """
        CREATE OR REPLACE FUNCTION platform.refuse_edit() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION '% rows are never edited', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
        END $$
        """,
        """
        CREATE OR REPLACE TRIGGER audit_no_edit BEFORE UPDATE ON platform."AuditEntries"
        FOR EACH ROW EXECUTE FUNCTION platform.refuse_edit()
        """,
    ];
}

internal static class AuditSetup
{
    public static IServiceCollection AddAudit(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddScoped<IAuditLog, AuditLog>();
        services.AddSingleton<ISchemaExtras, AuditLogProtection>();
        return services;
    }
}
