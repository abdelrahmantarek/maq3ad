using System.Security.Cryptography;
using Maq3ad.Platform.Api.Auth;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>Passwords that are handed over once and replaced by their owner.</summary>
public static class StaffPasswords
{
    private const int TemporaryLength = 16;
    private const string Letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Digits = "23456789";

    /// <summary>About 90 random bits, without characters that look alike.</summary>
    public static string Temporary()
    {
        while (true)
        {
            var password = RandomNumberGenerator.GetString(Letters + Digits, TemporaryLength);
            if (PasswordCheck.IsAcceptable(password))
            {
                return password;
            }
        }
    }
}
