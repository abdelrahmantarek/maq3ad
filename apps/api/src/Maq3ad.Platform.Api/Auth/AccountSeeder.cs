using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.AspNetCore.Identity;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>One member to sign in with while developing.</summary>
internal sealed class AccountSeeder(UserManager<AppUser> users, TimeProvider time, IConfiguration configuration) : IDevelopmentSeeder
{
    public const string MemberEmail = "member@maq3ad.test";
    public const string MemberName = "عضو مقعد";

    public int Order => 10;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        if (await users.FindByEmailAsync(MemberEmail) is not null)
        {
            return;
        }

        var member = AccountsService.NewGuest(time.Now(), "ar");
        member.Kind = UserKinds.Member;
        member.Email = MemberEmail;
        member.EmailConfirmed = true;
        member.Name = MemberName;
        var password = SeedPasswords.Resolve(configuration, "Seed:CustomerPassword", MemberEmail);
        var created = await users.CreateAsync(member, password);
        if (!created.Succeeded)
        {
            throw new InvalidOperationException(
                $"Could not create {MemberEmail}: {string.Join(", ", created.Errors.Select(error => error.Code))}");
        }
    }
}
