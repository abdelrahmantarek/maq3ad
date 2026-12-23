using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using QRCoder;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Staff sign-in: the password opens a short session that can do nothing but finish the second
/// factor; the second factor replaces it with a real one. There is no way around the second step.
/// </summary>
public sealed class StaffSignInService(
    PlatformDbContext db,
    TimeProvider time,
    ICurrentUser current,
    ISignIn signIn,
    SessionStore sessions,
    PasswordCheck passwords,
    SecretBox box,
    IAuditLog audit,
    IDemoMode demo,
    IOptions<PanelOptions> options,
    ILogger<StaffSignInService> logger)
{
    /// <summary>Checks the password; the session it opens can only finish the second factor.</summary>
    public async Task<Result<PanelLoginResponse>> LoginAsync(PanelLoginRequest request, CancellationToken cancellationToken)
    {
        var checkedPassword = await passwords.SignInAsync(request.Email, request.Password, UserKinds.Staff, cancellationToken);
        if (checkedPassword.Failed)
        {
            // Without the address: a mistyped one may be a customer's, and people type passwords there.
            logger.LogWarning("Panel sign-in refused");
            return checkedPassword.Error;
        }

        var staff = checkedPassword.Value;
        await signIn.StartAsync(staff, complete: false, cancellationToken);
        return new PanelLoginResponse(staff.TwoFactorEnabled ? LoginSteps.TwoFactor : LoginSteps.TwoFactorSetup);
    }

    /// <summary>The secret for the authenticator. Asking again in the same sign-in gives the same one.</summary>
    public async Task<Result<TwoFactorSetup>> SetupAsync(CancellationToken cancellationToken)
    {
        if (current is not { PendingStaffId: { } staffId, SessionId: { } sessionId })
        {
            return NotPending();
        }

        return await db.InTransactionAsync<TwoFactorSetup>(async token =>
        {
            var staff = await LockAsync(staffId, token);
            if (!await IsLiveAsync(sessionId, token))
            {
                return CommonErrors.Unauthenticated;
            }

            if (staff.TwoFactorEnabled)
            {
                return CommonErrors.Forbidden;
            }

            var factor = await db.StaffTwoFactors.SingleOrDefaultAsync(row => row.UserId == staffId, token);
            var secret = factor?.SetupSessionId == sessionId ? box.Open(factor.SealedSecret, staffId) : null;
            if (secret is null)
            {
                secret = Totp.NewSecret();
                factor ??= db.StaffTwoFactors.Add(new StaffTwoFactor
                {
                    UserId = staffId,
                    SealedSecret = [],
                    SetupSessionId = sessionId,
                    CreatedAt = time.Now(),
                }).Entity;
                factor.SealedSecret = box.Seal(secret, staffId);
                factor.SetupSessionId = sessionId;
                factor.LastAcceptedStep = null;
                factor.FailedAttempts = 0;
                factor.PausedUntil = null;
                await db.SaveChangesAsync(token);
            }

            var uri = Totp.Uri(options.Value.Issuer, staff.Email!, secret);
            return new TwoFactorSetup(Totp.FormatKey(secret), uri, QrSvg(uri));
        }, cancellationToken);
    }

    /// <summary>
    /// Finishes the sign-in with an authenticator code or a recovery code, and the set-up with its
    /// first authenticator code.
    /// </summary>
    public async Task<Result<TwoFactorVerified>> VerifyAsync(string typed, CancellationToken cancellationToken)
    {
        if (current is not { PendingStaffId: { } staffId, SessionId: { } sessionId })
        {
            return NotPending();
        }

        // Refusals travel as values so that the failed attempt is committed, not rolled back.
        var attempt = await db.InTransactionAsync<Attempt>(async token =>
        {
            var staff = await LockAsync(staffId, token);
            if (!await IsLiveAsync(sessionId, token))
            {
                return CommonErrors.Unauthenticated;
            }

            var factor = await db.StaffTwoFactors.SingleOrDefaultAsync(row => row.UserId == staffId, token);
            if (factor is null || (!staff.TwoFactorEnabled && factor.SetupSessionId != sessionId))
            {
                return Attempt.Refused;
            }

            var now = time.Now();
            if (factor.PausedUntil > now)
            {
                return new Attempt(null, factor.PausedUntil - now);
            }

            if (!await AcceptAsync(factor, staff.TwoFactorEnabled, SignInCode.Normalize(typed), now, token))
            {
                factor.FailedAttempts++;
                if (factor.FailedAttempts >= PasswordCheck.MaxFailures)
                {
                    factor.FailedAttempts = 0;
                    factor.PausedUntil = now + PasswordCheck.Pause;
                }

                await db.SaveChangesAsync(token);
                logger.LogWarning("Panel sign-in refused: wrong second factor for {StaffId}", staffId);
                return Attempt.Refused;
            }

            factor.FailedAttempts = 0;
            factor.PausedUntil = null;
            var justSetUp = !staff.TwoFactorEnabled;
            IReadOnlyList<string>? codes = null;
            if (justSetUp)
            {
                factor.EnabledAt = now;
                staff.TwoFactorEnabled = true;
                codes = await NewRecoveryCodesAsync(staffId, now, token);
            }

            await db.SaveChangesAsync(token);
            await signIn.StartAsync(staff, complete: true, token);
            if (justSetUp)
            {
                await audit.RecordAsync("staff.enableTwoFactor", "staff", staffId, cancellationToken: token);
            }

            await audit.RecordAsync("staff.signIn", "staff", staffId, cancellationToken: token);
            return new Attempt(new TwoFactorVerified(PanelUser.From(staff), codes), null);
        }, cancellationToken);

        return attempt.Failed ? attempt.Error
            : attempt.Value.Paused is { } wait ? CommonErrors.RateLimited.With(("retryAfterSeconds", (int)Math.Ceiling(wait.TotalSeconds)))
            : attempt.Value.Verified is { } verified ? verified
            : PanelErrors.InvalidCode;
    }

    public async Task<PanelSession> SessionAsync(CancellationToken cancellationToken)
    {
        var staff = current.Id is { } id
            ? await db.Users.AsNoTracking().SingleAsync(user => user.Id == id, cancellationToken)
            : null;
        return new PanelSession(staff is null ? null : PanelUser.From(staff), demo.Enabled, time.Now());
    }

    public Task LogoutAsync(CancellationToken cancellationToken) => signIn.EndAsync(cancellationToken);

    /// <summary>Replaces the staff member's own password; every other session of theirs ends.</summary>
    public async Task<Result> ChangePasswordAsync(PanelPasswordRequest request, CancellationToken cancellationToken)
    {
        if (!PasswordCheck.IsAcceptable(request.NewPassword))
        {
            return InputChecks.Fail("newPassword", FieldErrors.WeakPassword);
        }

        var staffId = current.RequiredId;
        if (!await passwords.ConfirmAsync(staffId, request.CurrentPassword, cancellationToken))
        {
            return AuthErrors.InvalidCredentials;
        }

        return await db.InTransactionAsync(async token =>
        {
            var stamp = await passwords.SetAsync(staffId, request.NewPassword, token);
            await sessions.AdoptStampAsync(current.SessionId!.Value, stamp, token);
            await sessions.RevokeUserAsync(staffId, current.SessionId, token);
            await audit.RecordAsync("staff.changePassword", "staff", staffId, cancellationToken: token);
            return Result.Ok;
        }, cancellationToken);
    }

    private async Task<bool> AcceptAsync(
        StaffTwoFactor factor, bool enabled, string? code, DateTimeOffset now, CancellationToken cancellationToken)
    {
        if (code is null)
        {
            return false;
        }

        if (SignInCode.LooksLikeTotp(code))
        {
            if (box.Open(factor.SealedSecret, factor.UserId) is not { } secret)
            {
                logger.LogError("The two-factor secret of {StaffId} cannot be read; was Panel:TwoFactorKey changed?", factor.UserId);
                return false;
            }

            if (Totp.Match(secret, code, now, factor.LastAcceptedStep) is not { } step)
            {
                return false;
            }

            factor.LastAcceptedStep = step;
            return true;
        }

        // The set-up has to prove that the authenticator works.
        if (!enabled || !RecoveryCodes.LooksLikeOne(code))
        {
            return false;
        }

        var unused = await db.StaffRecoveryCodes
            .Where(row => row.UserId == factor.UserId && row.UsedAt == null)
            .OrderBy(row => row.Id)
            .ToListAsync(cancellationToken);
        if (unused.Count == 0
            || RecoveryCodes.Find(RecoveryCodes.Hash(code, unused[0].Salt), [.. unused.Select(row => row.Hash)]) is not { } index)
        {
            return false;
        }

        unused[index].UsedAt = now;
        logger.LogWarning("Staff {StaffId} signed in with a recovery code; {Left} left", factor.UserId, unused.Count - 1);
        return true;
    }

    private async Task<IReadOnlyList<string>> NewRecoveryCodesAsync(Guid staffId, DateTimeOffset now, CancellationToken cancellationToken)
    {
        await db.StaffRecoveryCodes.Where(row => row.UserId == staffId).ExecuteDeleteAsync(cancellationToken);
        var codes = RecoveryCodes.Generate();
        var salt = RecoveryCodes.NewSalt();
        db.StaffRecoveryCodes.AddRange(codes.Select(code => new StaffRecoveryCode
        {
            Id = Guid.CreateVersion7(now),
            UserId = staffId,
            Salt = salt,
            Hash = RecoveryCodes.Hash(code, salt),
            CreatedAt = now,
        }));
        return codes;
    }

    /// <summary>One sign-in step per staff member at a time: this is what makes a code single-use.</summary>
    private Task<AppUser> LockAsync(Guid staffId, CancellationToken cancellationToken) => db.Users
        .FromSql($"""SELECT * FROM platform."Users" WHERE "Id" = {staffId} FOR UPDATE""")
        .SingleAsync(cancellationToken);

    /// <summary>
    /// Asked again behind the lock: an account that was switched off, or a sign-in that was used or
    /// revoked, while this request waited must not end in a new session.
    /// </summary>
    private Task<bool> IsLiveAsync(Guid sessionId, CancellationToken cancellationToken) =>
        db.UserSessions.AnyAsync(row => row.Id == sessionId && row.RevokedAt == null, cancellationToken);

    private Error NotPending() => current.Id is null ? CommonErrors.Unauthenticated : CommonErrors.Forbidden;

    private static string QrSvg(string text)
    {
        using var generator = new QRCodeGenerator();
        using var data = generator.CreateQrCode(text, QRCodeGenerator.ECCLevel.M);
        using var code = new SvgQRCode(data);
        return code.GetGraphic(4, "#000000", "#ffffff", drawQuietZones: true, SvgQRCode.SizingMode.ViewBoxAttribute);
    }

    /// <param name="Verified">Set when the code was accepted.</param>
    /// <param name="Paused">Set while too many wrong codes keep the account waiting.</param>
    private sealed record Attempt(TwoFactorVerified? Verified, TimeSpan? Paused)
    {
        public static readonly Attempt Refused = new(null, null);
    }
}
