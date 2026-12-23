using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Auth;

public static class ConsentSources
{
    public const string Registration = "registration";
    public const string Tickets = "tickets";
    public const string Pitch = "pitch";
    public const string Account = "account";
}

/// <summary>Checks and records consents. Records are only ever added (AC-2).</summary>
public interface IConsentLog
{
    /// <summary>
    /// Whether this acceptance is enough to go on: <c>validation_failed</c> when nothing was ticked,
    /// <c>terms_outdated</c> or <c>transfer_consent_required</c>. Stores nothing.
    /// </summary>
    Result Check(Acceptance? acceptance);

    /// <summary>
    /// Checks the acceptance and stores one row per consent (terms, adult and, when given, data
    /// transfer). Call it in the transaction that creates the order or booking. Returns the version
    /// of the terms, which the order keeps.
    /// </summary>
    /// <param name="userId">The customer.</param>
    /// <param name="acceptance">As sent by the client.</param>
    /// <param name="source">One of <see cref="ConsentSources"/>.</param>
    /// <param name="subjectId">The order or booking, if there is one.</param>
    /// <param name="language">The language the texts were shown in.</param>
    /// <param name="cancellationToken">Cancels the call.</param>
    Task<Result<string>> AcceptAsync(
        Guid userId, Acceptance? acceptance, string source, Guid? subjectId, string language, CancellationToken cancellationToken);

    /// <summary>Stores that marketing messages were allowed or refused.</summary>
    Task RecordMarketingAsync(Guid userId, bool granted, string source, string language, CancellationToken cancellationToken);
}

internal sealed class ConsentLog(PlatformDbContext db, LegalTerms legal, TimeProvider time) : IConsentLog
{
    public Result Check(Acceptance? acceptance)
    {
        if (acceptance is null)
        {
            return InputChecks.Fail("acceptance", FieldErrors.Required);
        }

        if (!acceptance.Terms)
        {
            return InputChecks.Fail("acceptance.terms", FieldErrors.MustAccept);
        }

        if (acceptance.TermsVersion != legal.Info.TermsVersion)
        {
            return AuthErrors.TermsOutdated.With(("current", legal.Info.TermsVersion));
        }

        return legal.Info.TransferConsentRequired && acceptance.DataTransfer != true
            ? AuthErrors.TransferConsentRequired.With(("country", legal.Info.DataCountry))
            : Result.Ok;
    }

    public async Task<Result<string>> AcceptAsync(
        Guid userId, Acceptance? acceptance, string source, Guid? subjectId, string language, CancellationToken cancellationToken)
    {
        var check = Check(acceptance);
        if (check.Failed)
        {
            return check.Error;
        }

        // One tick covers the terms and being of age; they are two consents, so they are two rows.
        Add(userId, ConsentKinds.Terms, true, source, subjectId, language);
        Add(userId, ConsentKinds.Adult, true, source, subjectId, language);
        if (acceptance!.DataTransfer is { } transfer)
        {
            Add(userId, ConsentKinds.DataTransfer, transfer, source, subjectId, language);
        }

        await db.SaveChangesAsync(cancellationToken);
        return legal.Info.TermsVersion;
    }

    public Task RecordMarketingAsync(
        Guid userId, bool granted, string source, string language, CancellationToken cancellationToken)
    {
        Add(userId, ConsentKinds.Marketing, granted, source, null, language);
        return db.SaveChangesAsync(cancellationToken);
    }

    private void Add(Guid userId, string kind, bool granted, string source, Guid? subjectId, string language)
    {
        var now = time.Now();
        db.ConsentRecords.Add(new ConsentRecord
        {
            Id = Guid.CreateVersion7(now),
            UserId = userId,
            Kind = kind,
            Granted = granted,
            TextVersion = legal.Info.TermsVersion,
            Language = language,
            Source = source,
            SubjectId = subjectId,
            At = now,
        });
    }
}

/// <summary>The database itself refuses to rewrite the history of consents.</summary>
internal sealed class ConsentLogProtection : ISchemaExtras
{
    public IEnumerable<string> Statements =>
    [
        """
        CREATE OR REPLACE FUNCTION platform.refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION '% rows are never changed', TG_TABLE_NAME USING ERRCODE = 'integrity_constraint_violation';
        END $$
        """,
        """
        CREATE OR REPLACE TRIGGER consents_append_only BEFORE UPDATE OR DELETE ON platform."ConsentRecords"
        FOR EACH ROW EXECUTE FUNCTION platform.refuse_change()
        """,
    ];
}
