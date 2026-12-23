namespace Maq3ad.Platform.Api.Panel;

/// <summary>How contact details look in lists: enough to recognise a caller, not enough to call.</summary>
public static class ContactMask
{
    private const string Hidden = "•••";
    private const int VisibleDigits = 4;
    private const int ShortestNumberShowingDigits = 8;

    /// <summary><c>+201000004321</c> becomes <c>••• ••• 4321</c>.</summary>
    public static string? Phone(string? phone)
    {
        if (string.IsNullOrWhiteSpace(phone))
        {
            return null;
        }
        var digits = string.Concat(phone.Where(char.IsAsciiDigit));
        return digits.Length < ShortestNumberShowingDigits
            ? $"{Hidden} {Hidden}"
            : $"{Hidden} {Hidden} {digits[^VisibleDigits..]}";
    }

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
