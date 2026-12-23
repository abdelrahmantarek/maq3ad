using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.Extensions.DependencyInjection;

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
}
