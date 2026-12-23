using System.Collections.Concurrent;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class PasswordCheckTests(TestApp app) : IClassFixture<TestApp>
{
    [Fact]
    public async Task The_right_password_opens_the_right_kind_of_account_only()
    {
        var member = await app.MemberAsync();

        Assert.Equal(member.UserId, (await SignInAsync($" {member.Email.ToUpperInvariant()} ", TestClient.Password)).Value.Id);
        Assert.Equal("invalid_credentials", (await SignInAsync(member.Email, "wrong-1")).Error!.Code);
        Assert.Equal("invalid_credentials", (await SignInAsync("nobody@maq3ad.test", TestClient.Password)).Error!.Code);
        Assert.Equal("invalid_credentials", (await SignInAsync(member.Email, TestClient.Password, UserKinds.Staff)).Error!.Code);
        Assert.Equal("invalid_credentials", (await SignInAsync(null, null)).Error!.Code);
        Assert.Equal("invalid_credentials", (await SignInAsync(member.Email, new string('a', 100_000))).Error!.Code);
    }

    [Fact]
    public async Task Five_wrong_passwords_pause_the_account_even_when_guessed_in_parallel()
    {
        var member = await app.MemberAsync();

        await TestApp.RaceAsync(PasswordCheck.MaxFailures, _ => SignInAsync(member.Email, "wrong-1"));

        Assert.Equal("invalid_credentials", (await SignInAsync(member.Email, TestClient.Password)).Error!.Code);
        app.Clock.Advance(PasswordCheck.Pause + TimeSpan.FromSeconds(1));
        Assert.False((await SignInAsync(member.Email, TestClient.Password)).Failed);
    }

    [Fact]
    public async Task Of_twenty_parallel_guesses_only_five_are_compared_with_the_password()
    {
        var hasher = new CountingHasher();
        await using var own = await TestApp.StartAsync(settings =>
            settings.Services = services => services.AddSingleton<IPasswordHasher<AppUser>>(hasher));
        var member = await own.MemberAsync();
        var hash = await own.DbAsync(db => db.Users.Where(user => user.Id == member.UserId).Select(user => user.PasswordHash!).SingleAsync());

        await TestApp.RaceAsync(20, index => own.UseAsync(services => services.GetRequiredService<PasswordCheck>()
            .SignInAsync(member.Email, $"wrong-{index}", UserKinds.Member, CancellationToken.None)));

        Assert.Equal(PasswordCheck.MaxFailures, hasher.Compared.Count(compared => compared == hash));
        // The others took as long as any refusal.
        Assert.Equal(20, hasher.Compared.Count);
    }

    [Fact]
    public async Task The_fifth_attempt_may_still_be_the_right_one()
    {
        var member = await app.MemberAsync();
        for (var failure = 1; failure < PasswordCheck.MaxFailures; failure++)
        {
            await SignInAsync(member.Email, "wrong-1");
        }

        Assert.False((await SignInAsync(member.Email, TestClient.Password)).Failed);
        Assert.False((await SignInAsync(member.Email, TestClient.Password)).Failed);
    }

    [Fact]
    public async Task A_password_is_never_checked_inside_a_transaction_that_could_forget_the_attempt() =>
        await app.UseAsync(async services =>
        {
            var (db, passwords) = (services.GetRequiredService<PlatformDbContext>(), services.GetRequiredService<PasswordCheck>());
            await Assert.ThrowsAsync<InvalidOperationException>(() => db.InTransactionAsync<bool>(
                async token => await passwords.ConfirmAsync(Guid.NewGuid(), "wrong-1", token), CancellationToken.None));
        });

    [Fact]
    public async Task A_success_forgets_earlier_failures()
    {
        var member = await app.MemberAsync();
        for (var round = 0; round < 3; round++)
        {
            await SignInAsync(member.Email, "wrong-1");
            await SignInAsync(member.Email, "wrong-2");
            await SignInAsync(member.Email, "wrong-3");
            Assert.False((await SignInAsync(member.Email, TestClient.Password)).Failed);
        }
    }

    [Fact]
    public async Task Refusals_can_be_found_in_the_log_by_account_and_without_the_address()
    {
        var log = new LogCollector();
        await using var own = await TestApp.StartAsync(settings =>
            settings.Services = services => services.AddSingleton<ILoggerProvider>(log));
        var member = await own.MemberAsync("traceable@maq3ad.test");
        Task<ApiResponse> TryAsync(string email) => own.Visitor().PostAsync("auth/login", new { email, password = "wrong-1" });

        (await TryAsync("nobody@maq3ad.test")).Expect(401);
        for (var attempt = 0; attempt < PasswordCheck.MaxFailures + 1; attempt++)
        {
            (await TryAsync(member.Email)).Expect(401);
        }

        string[] Found(string text) => [.. log.Lines.Where(line => line.Contains(text))];
        Assert.Single(Found("PasswordRefused at sign-in: no such account, member"));
        Assert.Equal(5, Found($"PasswordRefused at sign-in: wrong password, member {member.UserId}").Length);
        Assert.Single(Found($"PasswordRefused at sign-in: account paused, member {member.UserId}"));
        Assert.Single(Found($"AccountPaused for 15 minutes after 5 wrong passwords: member {member.UserId}"));
        Assert.Empty(Found("traceable"));
        Assert.Empty(Found("nobody"));
    }

    [Theory]
    [InlineData("abcdefg1", true)]
    [InlineData("كلمةسر12", true)]
    [InlineData("abcdef1", false)]
    [InlineData("abcdefgh", false)]
    [InlineData("12345678", false)]
    [InlineData(null, false)]
    public void Passwords_need_a_letter_a_digit_and_eight_characters(string? password, bool accepted) =>
        Assert.Equal(accepted, PasswordCheck.IsAcceptable(password));

    private Task<Result<AppUser>> SignInAsync(string? email, string? password, string kind = UserKinds.Member) =>
        app.UseAsync(services => services.GetRequiredService<PasswordCheck>()
            .SignInAsync(email, password, kind, CancellationToken.None));

    /// <summary>Remembers which stored hash each password was compared with.</summary>
    private sealed class CountingHasher : IPasswordHasher<AppUser>
    {
        private readonly PasswordHasher<AppUser> real = new();

        public ConcurrentQueue<string> Compared { get; } = [];

        public string HashPassword(AppUser user, string password) => real.HashPassword(user, password);

        public PasswordVerificationResult VerifyHashedPassword(AppUser user, string hashedPassword, string providedPassword)
        {
            Compared.Enqueue(hashedPassword);
            return real.VerifyHashedPassword(user, hashedPassword, providedPassword);
        }
    }
}
