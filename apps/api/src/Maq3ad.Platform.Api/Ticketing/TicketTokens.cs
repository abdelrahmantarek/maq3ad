using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace Maq3ad.Platform.Api.Ticketing;

/// <summary>
/// The content of a ticket's QR code: <c>MQT1.&lt;id&gt;.&lt;signature&gt;</c>. It carries the
/// ticket's id and nothing about the seat or its owner; the signature only proves that this server
/// issued it. Whether the ticket is good is decided from the database.
/// </summary>
public sealed class TicketTokens
{
    public const int MinimumKeyBytes = 32;
    private const string Prefix = "MQT1";

    /// <summary>128 bits: far beyond guessing, and short enough for a code that scans easily.</summary>
    private const int SignatureBytes = 16;
    private readonly byte[] _key;

    public TicketTokens(byte[] key)
    {
        if (key.Length < MinimumKeyBytes)
        {
            throw new ArgumentException($"The ticket signing key needs at least {MinimumKeyBytes} bytes.", nameof(key));
        }

        _key = (byte[])key.Clone();
    }

    public static bool LooksLikeToken(string value) => value.StartsWith(Prefix + ".", StringComparison.Ordinal);

    public string Create(Guid ticketId)
    {
        var body = $"{Prefix}.{Base64Url.EncodeToString(ticketId.ToByteArray(bigEndian: true))}";
        return $"{body}.{Base64Url.EncodeToString(Sign(body))}";
    }

    public bool TryRead(string token, out Guid ticketId)
    {
        ticketId = Guid.Empty;
        var parts = token.Split('.');
        if (parts.Length != 3 || parts[0] != Prefix
            || !TryDecode(parts[1], 16, out var id) || !TryDecode(parts[2], SignatureBytes, out var signature)
            || !CryptographicOperations.FixedTimeEquals(signature, Sign($"{Prefix}.{parts[1]}")))
        {
            return false;
        }

        ticketId = new Guid(id, bigEndian: true);
        return true;
    }

    /// <summary>
    /// A keyed hash of what a person typed, to recognise it when it is sent again without keeping
    /// anything that could be guessed back from the database alone.
    /// </summary>
    public string Blind(params string?[] texts) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(_key, Encoding.UTF8.GetBytes(string.Join('\n', texts))));

    private static bool TryDecode(string text, int length, out byte[] bytes)
    {
        bytes = new byte[length];
        return Base64Url.IsValid(text, out var decoded) && decoded == length
            && Base64Url.TryDecodeFromChars(text, bytes, out var written) && written == length;
    }

    private byte[] Sign(string body) => HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(body))[..SignatureBytes];
}
