using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// One admin and one staff member with two-factor already on, so that the panel can be tried and
/// tested. Their codes come from <c>/api/dev/totp</c>, which exists in development only: elsewhere nobody can sign in
/// with them until <c>staff reset</c> lets the owner set up a phone. The password is <c>Seed:StaffPassword</c>, or
/// a random one that is printed once.
/// </summary>
internal sealed class PanelSeeder(
    PlatformDbContext db, StaffService staff, SecretBox box, ILookupNormalizer normalizer, TimeProvider time, IConfiguration configuration)
    : IDevelopmentSeeder
{
    public const string AdminEmail = "admin@maq3ad.test";
    public const string StaffEmail = "staff@maq3ad.test";
    public const string PasswordSetting = "Seed:StaffPassword";

    public int Order => 15;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        (string Email, string Name, string Role)[] accounts =
        [
            (AdminEmail, "Panel Admin", StaffRoles.Admin),
            (StaffEmail, "Front Desk", StaffRoles.Staff),
        ];
        foreach (var (email, name, role) in accounts)
        {
            var normalized = normalizer.NormalizeEmail(email);
            if (await db.Users.AnyAsync(user => user.NormalizedEmail == normalized, cancellationToken))
            {
                continue;
            }

            var password = SeedPasswords.Resolve(configuration, PasswordSetting, email);
            var created = await staff.AddAsync(name, email, role, password, cancellationToken);
            if (created.Failed)
            {
                throw new InvalidOperationException($"The sample staff account {role} was refused: {created.Error.Code}.");
            }

            var user = created.Value;
            user.TwoFactorEnabled = true;
            var now = time.Now();
            db.StaffTwoFactors.Add(new StaffTwoFactor
            {
                UserId = user.Id,
                SealedSecret = box.Seal(Totp.NewSecret(), user.Id),
                SetupSessionId = Guid.Empty,
                CreatedAt = now,
                EnabledAt = now,
            });
            await db.SaveChangesAsync(cancellationToken);
        }
    }
}
