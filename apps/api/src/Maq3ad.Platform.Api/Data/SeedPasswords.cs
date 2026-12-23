using System.Security.Cryptography;

namespace Maq3ad.Platform.Api.Data;

/// <summary>Passwords of the seeded development accounts. They are never written in the repository.</summary>
public static class SeedPasswords
{
    /// <summary>
    /// The configured password (<c>Seed:StaffPassword</c>, <c>Seed:CustomerPassword</c>), or a random one
    /// that is printed once. Call it only when the account does not exist yet.
    /// </summary>
    public static string Resolve(IConfiguration configuration, string key, string account)
    {
        var configured = configuration[key];
        if (!string.IsNullOrWhiteSpace(configured))
        {
            return configured;
        }

        const string alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
        var generated = $"{RandomNumberGenerator.GetString(alphabet, 14)}a7";
        // Straight to the console: a password does not belong in a log.
        Console.WriteLine($"Password of {account} ({key} is not set): {generated}");
        return generated;
    }
}
