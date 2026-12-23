using System.Security.Cryptography;
using System.Text;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Encrypts the shared two-factor secrets at rest (AES-256-GCM), so that a copy of the database
/// alone does not give anyone a second factor. A sealed value is bound to its owner and cannot be
/// moved to another account.
/// </summary>
public sealed class SecretBox
{
    private const byte Version = 1;
    private const int KeyBytes = 32;
    private const int HeaderBytes = 1;

    private static readonly int NonceBytes = AesGcm.NonceByteSizes.MaxSize;
    private static readonly int TagBytes = AesGcm.TagByteSizes.MaxSize;

    private readonly byte[] key;

    public SecretBox(IOptions<PanelOptions> options)
    {
        // Outside development the start-up check guarantees a real key.
        var source = string.IsNullOrWhiteSpace(options.Value.TwoFactorKey) ? "development only" : options.Value.TwoFactorKey;
        key = HKDF.DeriveKey(
            HashAlgorithmName.SHA256, Encoding.UTF8.GetBytes(source), KeyBytes, info: "maq3ad.panel.two-factor"u8.ToArray());
    }

    public byte[] Seal(byte[] secret, Guid owner)
    {
        var box = new byte[HeaderBytes + NonceBytes + TagBytes + secret.Length];
        box[0] = Version;
        var nonce = box.AsSpan(HeaderBytes, NonceBytes);
        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(key, TagBytes);
        aes.Encrypt(
            nonce, secret, box.AsSpan(HeaderBytes + NonceBytes + TagBytes), box.AsSpan(HeaderBytes + NonceBytes, TagBytes),
            owner.ToByteArray());
        return box;
    }

    /// <summary>The secret, or null when the key changed or the value was tampered with.</summary>
    public byte[]? Open(byte[] box, Guid owner)
    {
        if (box.Length <= HeaderBytes + NonceBytes + TagBytes || box[0] != Version)
        {
            return null;
        }

        var secret = new byte[box.Length - HeaderBytes - NonceBytes - TagBytes];
        using var aes = new AesGcm(key, TagBytes);
        try
        {
            aes.Decrypt(
                box.AsSpan(HeaderBytes, NonceBytes), box.AsSpan(HeaderBytes + NonceBytes + TagBytes),
                box.AsSpan(HeaderBytes + NonceBytes, TagBytes), secret, owner.ToByteArray());
            return secret;
        }
        catch (AuthenticationTagMismatchException)
        {
            return null;
        }
    }
}
