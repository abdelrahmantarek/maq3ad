using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class RequestLedgerTests(TestApp app) : IClassFixture<TestApp>
{
    private static readonly ErrorDef Refused = new("probe_refused", 409, "رُفض", "Refused");

    [Fact]
    public async Task The_same_request_is_replayed_and_another_payload_is_a_mismatch()
    {
        var (actor, request, first) = (Guid.NewGuid(), TestClient.NewRequestId(), Guid.NewGuid());

        Assert.Equal(new RequestClaim(false, first), (await ClaimAsync(actor, request, "a", first)).Value);
        Assert.Equal(new RequestClaim(true, first), (await ClaimAsync(actor, request, "a", Guid.NewGuid())).Value);
        Assert.Equal("request_mismatch", (await ClaimAsync(actor, request, "b", Guid.NewGuid())).Error!.Code);

        // Another person, and another operation, may use the same id.
        Assert.False((await ClaimAsync(Guid.NewGuid(), request, "b", Guid.NewGuid())).Value.Replayed);
        Assert.False((await ClaimAsync(actor, request, "b", Guid.NewGuid(), scope: "probe.other")).Value.Replayed);
    }

    [Fact]
    public async Task A_failed_operation_gives_its_request_id_back()
    {
        var (actor, request) = (Guid.NewGuid(), TestClient.NewRequestId());

        Assert.Equal("probe_refused", (await ClaimAsync(actor, request, "a", Guid.NewGuid(), then: Refused)).Error!.Code);
        Assert.False((await ClaimAsync(actor, request, "a", Guid.NewGuid())).Value.Replayed);
    }

    [Fact]
    public async Task An_invalid_id_is_a_validation_error()
    {
        var result = await ClaimAsync(Guid.NewGuid(), "x", "a", Guid.NewGuid());

        Assert.Equal("validation_failed", result.Error!.Code);
        Assert.Equal("requestId", Assert.Single(result.Error.Fields!).Field);
    }

    [Fact]
    public async Task Claims_outside_a_transaction_are_a_bug() =>
        await Assert.ThrowsAsync<InvalidOperationException>(() => app.UseAsync(services =>
            services.GetRequiredService<IRequestLedger>().ClaimAsync(
                Guid.NewGuid(), "probe", TestClient.NewRequestId(), "f", Guid.NewGuid(), CancellationToken.None)));

    /// <summary>The pattern for every concurrency test: start together, then count the winners.</summary>
    [Fact]
    public async Task Of_many_simultaneous_clicks_exactly_one_does_the_work()
    {
        var (actor, request) = (Guid.NewGuid(), TestClient.NewRequestId());

        var claims = await TestApp.RaceAsync(10, _ => ClaimAsync(actor, request, "a", Guid.NewGuid(), work: TimeSpan.FromMilliseconds(50)));

        var winner = Assert.Single(claims, claim => !claim.Value.Replayed).Value.SubjectId;
        Assert.All(claims, claim => Assert.Equal(winner, claim.Value.SubjectId));
    }

    [Fact]
    public async Task A_stale_version_is_a_conflict_and_nothing_is_saved()
    {
        var payment = await app.DbAsync(async db =>
        {
            var row = PaymentsTests.NewPayment(app.Now);
            db.Payments.Add(row);
            await db.SaveChangesAsync();
            return row;
        });

        var results = await TestApp.RaceAsync(2, _ => app.DbAsync(db => db.InTransactionAsync<int>(async token =>
        {
            var row = await db.Payments.SingleAsync(candidate => candidate.Id == payment.Id, token);
            await Task.Delay(100, token);
            row.Attempts++;
            await db.SaveChangesAsync(token);
            return row.Version;
        }, CancellationToken.None)));

        Assert.Equal(1, Assert.Single(results, result => !result.Failed).Value);
        Assert.Equal("version_conflict", Assert.Single(results, result => result.Failed).Error!.Code);
        Assert.Equal(1, await app.DbAsync(db => db.Payments.Where(row => row.Id == payment.Id).Select(row => row.Attempts).SingleAsync()));
    }

    private Task<Result<RequestClaim>> ClaimAsync(
        Guid actor, string request, string payload, Guid subject,
        string scope = "probe.create", ErrorDef? then = null, TimeSpan work = default) =>
        app.UseAsync(services => services.GetRequiredService<PlatformDbContext>().InTransactionAsync<RequestClaim>(async token =>
        {
            var claim = await services.GetRequiredService<IRequestLedger>().ClaimAsync(
                actor, scope, request, RequestIds.Fingerprint(payload), subject, token);
            if (claim.Failed)
            {
                return claim;
            }

            await Task.Delay(work, token);
            return then is null ? claim : then;
        }, CancellationToken.None));
}
