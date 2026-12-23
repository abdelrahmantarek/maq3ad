using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Maq3ad.Platform.Api.Data;

public static class Transactions
{
    /// <summary>
    /// Runs the work in one transaction and commits only when it succeeds: a returned error or an
    /// exception rolls everything back and forgets the tracked changes. Inside an open transaction
    /// the work simply joins it, and the outermost caller decides. A stale
    /// <see cref="IVersioned.Version"/> comes back as <c>version_conflict</c>.
    /// </summary>
    public static async Task<Result<T>> InTransactionAsync<T>(
        this PlatformDbContext db,
        Func<CancellationToken, Task<Result<T>>> work,
        CancellationToken cancellationToken)
    {
        if (db.Database.CurrentTransaction is not null)
        {
            return await work(cancellationToken);
        }

        await using var transaction = await db.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var result = await work(cancellationToken);
            if (!result.Failed)
            {
                await transaction.CommitAsync(cancellationToken);
                db.RunAfterCommit();
                return result;
            }

            await UndoAsync();
            return result;
        }
        catch (DbUpdateConcurrencyException)
        {
            await UndoAsync();
            return CommonErrors.VersionConflict;
        }
        catch
        {
            await UndoAsync();
            throw;
        }

        async Task UndoAsync()
        {
            db.ChangeTracker.Clear();
            db.ForgetAfterCommit();
            await transaction.RollbackAsync(CancellationToken.None);
        }
    }

    /// <summary><see cref="InTransactionAsync{T}"/> for work without a value.</summary>
    public static async Task<Result> InTransactionAsync(
        this PlatformDbContext db,
        Func<CancellationToken, Task<Result>> work,
        CancellationToken cancellationToken)
    {
        var result = await db.InTransactionAsync<bool>(async token =>
        {
            var inner = await work(token);
            return inner.Failed ? inner.Error : true;
        }, cancellationToken);
        return result.Failed ? result.Error : Result.Ok;
    }

    /// <summary>True when a unique index refused the write (optionally: this one).</summary>
    public static bool IsUniqueViolation(this Exception exception, string? constraint = null) =>
        Violates(exception, PostgresErrorCodes.UniqueViolation, constraint);

    /// <summary>True when an exclusion constraint refused the write (optionally: this one).</summary>
    public static bool IsExclusionViolation(this Exception exception, string? constraint = null) =>
        Violates(exception, PostgresErrorCodes.ExclusionViolation, constraint);

    /// <summary>True when PostgreSQL gave up on a transaction that may simply be run again.</summary>
    public static bool IsTransient(this Exception exception) =>
        Find(exception)?.SqlState is PostgresErrorCodes.DeadlockDetected or PostgresErrorCodes.SerializationFailure;

    private static bool Violates(Exception exception, string state, string? constraint) =>
        Find(exception) is { } error
        && error.SqlState == state
        && (constraint is null || error.ConstraintName == constraint);

    private static PostgresException? Find(Exception? exception)
    {
        for (; exception is not null; exception = exception.InnerException)
        {
            if (exception is PostgresException error)
            {
                return error;
            }
        }

        return null;
    }
}
