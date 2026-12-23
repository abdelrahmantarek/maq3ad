using System.Collections.Concurrent;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Payments;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>A payable thing without a domain: its state lives in memory.</summary>
public sealed class ProbeSubject : IPaymentSubject
{
    public const string ProbeKind = "probe";

    public ConcurrentDictionary<Guid, string> States { get; } = new();

    public ErrorDef? Refuse { get; set; }

    public string Kind => ProbeKind;

    public Task<Result<PaymentSubjectState>> ConfirmPaidAsync(Payment payment, CancellationToken cancellationToken)
    {
        if (Refuse is { } error)
        {
            return Task.FromResult<Result<PaymentSubjectState>>(error);
        }

        States[payment.SubjectId] = "confirmed";
        return Task.FromResult<Result<PaymentSubjectState>>(State(payment.SubjectId));
    }

    public Task<PaymentSubjectState> DescribeAsync(Guid subjectId, CancellationToken cancellationToken) =>
        Task.FromResult(State(subjectId));

    private PaymentSubjectState State(Guid id) => new(Kind, id, States.GetValueOrDefault(id, "pendingPayment"));
}

public sealed class PaymentsApp() : TestApp(Settings())
{
    public ProbeSubject Subject => Services.GetRequiredService<ProbeSubject>();

    private static TestAppSettings Settings() => new()
    {
        Services = services => services.AddSingleton<ProbeSubject>()
            .AddScoped<IPaymentSubject>(provider => provider.GetRequiredService<ProbeSubject>()),
    };
}

public sealed class PaymentsTests(PaymentsApp app) : IClassFixture<PaymentsApp>
{
    [Fact]
    public async Task Success_confirms_the_subject_and_is_counted_once()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);
        var request = new { outcome = "succeed", requestId = TestClient.NewRequestId() };

        var first = (await guest.PostAsync($"payments/{payment.Id}/demo", request)).Read<DemoPaymentResponse>();
        var again = (await guest.PostAsync($"payments/{payment.Id}/demo", request)).Read<DemoPaymentResponse>();

        Assert.Equal(("succeeded", 1, false), (first.Payment.Status, first.Payment.Attempts, first.Declined));
        Assert.Equal(new PaymentSubjectState("probe", payment.SubjectId, "confirmed"), first.Subject);
        Assert.Equal(first, again);
        (await guest.PostAsync($"payments/{payment.Id}/demo", new { outcome = "succeed", requestId = TestClient.NewRequestId() }))
            .ExpectProblem(409, "payment_not_pending");
        (await guest.PostAsync($"payments/{payment.Id}/demo", new { outcome = "decline", request.requestId }))
            .ExpectProblem(409, "request_mismatch");
    }

    [Fact]
    public async Task A_decline_only_counts_and_the_customer_may_try_again()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);

        var declined = await PayAsync(guest, payment.Id, "decline");
        var response = declined.Read<DemoPaymentResponse>();

        Assert.Equal(("pending", 1, true, "pendingPayment"),
            (response.Payment.Status, response.Payment.Attempts, response.Declined, response.Subject.Status));
        Assert.Equal(2, (await PayAsync(guest, payment.Id, "succeed")).Read<DemoPaymentResponse>().Payment.Attempts);
    }

    [Fact]
    public async Task Parallel_attempts_confirm_once()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);

        var responses = await TestApp.RaceAsync(6, _ => PayAsync(guest, payment.Id, "succeed"));

        Assert.Single(responses, response => response.Status == 200);
        Assert.All(responses.Where(response => response.Status != 200), response => response.ExpectProblem(409, "payment_not_pending"));
        Assert.Equal(1, (await ReadAsync(payment.Id)).Attempts);
    }

    [Fact]
    public async Task After_the_deadline_nothing_can_be_paid()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);
        app.Clock.Advance(TimeSpan.FromMinutes(6));

        (await PayAsync(guest, payment.Id, "succeed")).ExpectProblem(409, "payment_expired");
        await CloseAsync(payment);
        (await PayAsync(guest, payment.Id, "succeed")).ExpectProblem(409, "payment_expired");
        Assert.False(app.Subject.States.ContainsKey(payment.SubjectId));
    }

    [Fact]
    public async Task When_the_subject_refuses_the_payment_stays_pending()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);

        app.Subject.Refuse = PaymentErrors.Expired;
        try
        {
            (await PayAsync(guest, payment.Id, "succeed")).ExpectProblem(409, "payment_expired");
        }
        finally
        {
            app.Subject.Refuse = null;
        }

        var row = await ReadAsync(payment.Id);
        Assert.Equal(("pending", 0), (row.Status, row.Attempts));
    }

    [Fact]
    public async Task Another_customers_payment_does_not_exist()
    {
        var payment = await OpenAsync((await app.GuestAsync()).UserId);

        (await PayAsync(await app.GuestAsync(), payment.Id, "succeed")).ExpectProblem(404, "not_found");
        (await PayAsync(app.Visitor(), payment.Id, "succeed")).ExpectProblem(401, "unauthenticated");
    }

    [Theory]
    [InlineData("refund")]
    [InlineData(null)]
    public async Task Unknown_outcomes_are_refused(string? outcome)
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);

        (await PayAsync(guest, payment.Id, outcome)).ExpectInvalid("outcome");
    }

    [Fact]
    public async Task AC8_closing_refunds_the_whole_amount_or_cancels()
    {
        var guest = await app.GuestAsync();
        var paid = await OpenAsync(guest.UserId);
        (await PayAsync(guest, paid.Id, "succeed")).Expect(200);
        var unpaid = await OpenAsync(guest.UserId);

        Assert.Equal(paid.AmountMinor, await CloseAsync(paid));
        Assert.Null(await CloseAsync(paid));
        Assert.Null(await CloseAsync(unpaid));

        Assert.Equal("refunded", (await ReadAsync(paid.Id)).Status);
        Assert.Equal("cancelled", (await ReadAsync(unpaid.Id)).Status);
        (await PayAsync(guest, unpaid.Id, "succeed")).ExpectProblem(409, "payment_not_pending");
    }

    [Fact]
    public async Task A_subject_never_has_two_live_payments()
    {
        var guest = await app.GuestAsync();
        var payment = await OpenAsync(guest.UserId);

        var second = await Assert.ThrowsAnyAsync<DbUpdateException>(() => OpenAsync(guest.UserId, payment.SubjectId));

        Assert.True(second.IsUniqueViolation("UX_Payments_OneLivePerSubject"));
    }

    [Fact]
    public async Task AC8_payments_have_no_room_for_card_details()
    {
        var columns = await app.DbAsync(db => db.Database.SqlQuery<string>(
            $"SELECT column_name AS \"Value\" FROM information_schema.columns WHERE table_schema = 'platform' AND table_name = 'Payments'").ToListAsync());

        Assert.DoesNotContain(columns, column => new[] { "card", "pan", "cvv", "iban" }.Any(word => column.Contains(word, StringComparison.OrdinalIgnoreCase)));
    }

    internal static Payment NewPayment(DateTimeOffset now) => new()
    {
        Id = Guid.CreateVersion7(),
        Provider = PaymentProviders.Demo,
        SubjectKind = ProbeSubject.ProbeKind,
        SubjectId = Guid.CreateVersion7(),
        Status = PaymentStatuses.Pending,
        AmountMinor = 26_250,
        DueAt = now.AddMinutes(5),
        CreatedAt = now,
    };

    private static Task<ApiResponse> PayAsync(TestClient client, Guid payment, string? outcome) =>
        client.PostAsync($"payments/{payment}/demo", new { outcome, requestId = TestClient.NewRequestId() });

    private Task<Payment> OpenAsync(Guid customer, Guid? subject = null) => app.UseAsync(async services =>
        (await services.GetRequiredService<PlatformDbContext>().InTransactionAsync<Payment>(async token =>
            await services.GetRequiredService<PaymentsService>().OpenAsync(
                ProbeSubject.ProbeKind, subject ?? Guid.CreateVersion7(), customer, 26_250, app.Now.AddMinutes(5), token),
            CancellationToken.None)).Value);

    private Task<long?> CloseAsync(Payment payment) => app.UseAsync(async services =>
        (await services.GetRequiredService<PlatformDbContext>().InTransactionAsync<long?>(async token =>
            await services.GetRequiredService<PaymentsService>().CloseAsync(payment.SubjectKind, payment.SubjectId, token),
            CancellationToken.None)).Value);

    private Task<Payment> ReadAsync(Guid id) => app.DbAsync(db => db.Payments.AsNoTracking().SingleAsync(row => row.Id == id));
}
