namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>Reads a ticket code the way people type it: any case, with or without its dashes.</summary>
public static class TicketCodes
{
    private const string Alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private const string Prefix = "TK";
    private const int Length = 8;

    public static string? Normalize(string text)
    {
        var compact = new string([.. text.Where(c => !char.IsWhiteSpace(c) && c != '-')]).ToUpperInvariant();
        if (compact.Length != Prefix.Length + Length || !compact.StartsWith(Prefix, StringComparison.Ordinal))
        {
            return null;
        }

        var body = compact[Prefix.Length..];
        return body.All(Alphabet.Contains) ? $"{Prefix}-{body[..4]}-{body[4..]}" : null;
    }
}
