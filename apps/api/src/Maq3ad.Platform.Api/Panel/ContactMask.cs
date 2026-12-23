using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>How contact details look in lists: enough to recognise a caller, not enough to call.</summary>
public static class ContactMask
{
    private const string Hidden = "•••";

    public static string? Phone(string? phone) => string.IsNullOrWhiteSpace(phone) ? null : Phones.Mask(phone);

    /// <summary><c>nour@example.com</c> becomes <c>n•••@example.com</c>.</summary>
    public static string? Email(string? email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            return null;
        }

        var at = email.LastIndexOf('@');
        if (at <= 0 || at == email.Length - 1)
        {
            return Hidden;
        }

        // A one-letter name would be shown whole, so it shows nothing instead.
        var first = at == 1 ? string.Empty : email[..1];
        return $"{first}{Hidden}{email[at..]}";
    }
}
