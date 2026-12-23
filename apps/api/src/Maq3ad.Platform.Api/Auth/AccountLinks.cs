using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Mail;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>The links sent by e-mail: they work once, for a limited time, and only the latest one works.</summary>
public sealed class AccountLinks(PlatformDbContext db, TimeProvider time, IMailer mailer, IOptions<PlatformOptions> platform)
{
    public static readonly TimeSpan ResetLifetime = TimeSpan.FromHours(1);
    public static readonly TimeSpan VerifyLifetime = TimeSpan.FromHours(24);

    /// <summary>Asking again and again does not flood somebody's inbox.</summary>
    public static readonly TimeSpan ResendPause = TimeSpan.FromMinutes(1);

    public async Task SendAsync(AppUser user, string purpose, CancellationToken cancellationToken)
    {
        var now = time.Now();
        var recently = now - ResendPause;
        if (user.Email is null
            || await db.AccountTokens.AnyAsync(
                row => row.UserId == user.Id && row.Purpose == purpose && row.CreatedAt > recently, cancellationToken))
        {
            return;
        }

        var token = Tokens.New();
        await db.AccountTokens.Where(row => row.UserId == user.Id && row.Purpose == purpose).ExecuteDeleteAsync(cancellationToken);
        db.AccountTokens.Add(new AccountToken
        {
            Id = Guid.CreateVersion7(now),
            UserId = user.Id,
            Purpose = purpose,
            TokenHash = Tokens.Hash(token),
            CreatedAt = now,
            ExpiresAt = now + (purpose == AccountTokenPurposes.ResetPassword ? ResetLifetime : VerifyLifetime),
        });
        await db.SaveChangesAsync(cancellationToken);
        await mailer.SendAsync(Compose(user, purpose, token), cancellationToken);
    }

    /// <summary>Uses a link up. False when it is wrong, used, expired or for something else.</summary>
    public async Task<bool> RedeemAsync(Guid userId, string purpose, string? token, CancellationToken cancellationToken)
    {
        if (!Tokens.LooksValid(token))
        {
            return false;
        }

        var (hash, now) = (Tokens.Hash(token!), time.Now());
        return await db.AccountTokens
            .Where(row => row.TokenHash == hash && row.UserId == userId && row.Purpose == purpose && row.UsedAt == null && row.ExpiresAt > now)
            .ExecuteUpdateAsync(set => set.SetProperty(row => row.UsedAt, now), cancellationToken) == 1;
    }

    /// <summary>Whether this very link was used before, for people who open it twice.</summary>
    public async Task<bool> WasRedeemedAsync(Guid userId, string purpose, string? token, CancellationToken cancellationToken)
    {
        if (!Tokens.LooksValid(token))
        {
            return false;
        }

        var hash = Tokens.Hash(token!);
        return await db.AccountTokens.AnyAsync(
            row => row.TokenHash == hash && row.UserId == userId && row.Purpose == purpose && row.UsedAt != null, cancellationToken);
    }

    public Task ForgetAsync(Guid userId, string purpose, CancellationToken cancellationToken) =>
        db.AccountTokens.Where(row => row.UserId == userId && row.Purpose == purpose).ExecuteDeleteAsync(cancellationToken);

    private MailMessage Compose(AppUser user, string purpose, string token)
    {
        var english = user.Locale == Languages.English;
        var page = purpose == AccountTokenPurposes.ResetPassword ? "reset-password" : "verify-email";
        // Behind the '#' the secret never reaches a server log or a Referer header.
        var link = $"{platform.Value.SiteUrl}/{user.Locale}/{page}#userId={user.Id}&token={token}";
        var (subject, text) = (purpose, english) switch
        {
            (AccountTokenPurposes.ResetPassword, false) => (
                "استعادة كلمة المرور في مقعد",
                $"طلبت تغيير كلمة المرور. افتح الرابط خلال ساعة:\n{link}\n\nإن لم تطلب ذلك فتجاهل هذه الرسالة؛ كلمة المرور لم تتغير.\n\nمقعد موقع تجريبي ولا يبيع تذاكر حقيقية."),
            (AccountTokenPurposes.ResetPassword, true) => (
                "Reset your Maq3ad password",
                $"You asked to change your password. Open this link within an hour:\n{link}\n\nIf it was not you, ignore this message; nothing has changed.\n\nMaq3ad is a demo and sells no real tickets."),
            (_, false) => (
                "تأكيد بريدك في مقعد",
                $"أكّد بريدك بفتح الرابط خلال 24 ساعة:\n{link}\n\nمقعد موقع تجريبي ولا يبيع تذاكر حقيقية."),
            _ => (
                "Confirm your e-mail for Maq3ad",
                $"Confirm your e-mail by opening this link within 24 hours:\n{link}\n\nMaq3ad is a demo and sells no real tickets."),
        };
        return new MailMessage(user.Email!, purpose, subject, text);
    }
}
