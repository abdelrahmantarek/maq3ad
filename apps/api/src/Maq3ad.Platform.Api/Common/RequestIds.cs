using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Maq3ad.Platform.Api.Common;

/// <summary>The client's id for one intent ("pay this order"), repeated on every retry of it.</summary>
public static partial class RequestIds
{
    public const int MaxLength = 64;

    public static bool IsValid(string? value) => value is not null && Pattern().IsMatch(value);

    /// <summary>
    /// A hash of everything that defines the request apart from its id. The same id with another
    /// fingerprint is a client bug and answers <c>request_mismatch</c>.
    /// </summary>
    public static string Fingerprint(params object?[] payload) =>
        Convert.ToHexStringLower(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(payload, Json.Options)));

    [GeneratedRegex("^[A-Za-z0-9_-]{8,64}\\z")]
    private static partial Regex Pattern();
}
