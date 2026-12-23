using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>Guest sessions, registration, sign-in and password recovery.</summary>
public sealed class AccountsService(
    PlatformDbContext db,
    TimeProvider time,
    ICurrentUser current,
    ISignIn signIn,
    PasswordCheck passwords,
    AccountLinks links,
    CalendarFeeds feeds,
    AccountLifecycle lifecycle,
    IConsentLog consents,
    ILookupNormalizer normalizer,
    IDemoMode demo,
    LegalTerms legal)
{
    /// <summary>
    /// Answers about an address take at least this long, so that the time does not tell whether it has
    /// an account.
    /// </summary>
    private static readonly TimeSpan RecoveryFloor = TimeSpan.FromMilliseconds(250);

    public async Task<SessionInfo> SessionAsync(CancellationToken cancellationToken) => new(
        current.Id is { } id ? await InfoAsync(id, cancellationToken) : null, demo.Enabled, legal.Info, time.Now());

    /// <summary>The current customer, or a new guest with a session of their own.</summary>
    public async Task<UserInfo> GuestAsync(string language, CancellationToken cancellationToken)
    {
        if (current.Id is { } id)
        {
            return await InfoAsync(id, cancellationToken);
        }

        var guest = NewGuest(time.Now(), language);
        db.Users.Add(guest);
        await db.SaveChangesAsync(cancellationToken);
        await signIn.StartAsync(guest, complete: true, cancellationToken);
        return UserInfo.From(guest);
    }

    /// <summary>Creates a member. A guest becomes that member in place and keeps the bookings.</summary>
    public async Task<Result<UserInfo>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        if (current.IsMember)
        {
            return AuthErrors.AlreadyMember;
        }

        var email = Emails.Clean(request.Email);
        var phone = string.IsNullOrWhiteSpace(request.Phone) ? null : Phones.Normalize(request.Phone);
        var checks = new InputChecks()
            .Text(request.Name, "name", AppUser.NameLength)
            .That(email is not null, "email", FieldErrors.InvalidEmail)
            .That(PasswordCheck.IsAcceptable(request.Password), "password", FieldErrors.WeakPassword)
            .That(phone is not null || string.IsNullOrWhiteSpace(request.Phone), "phone", FieldErrors.InvalidPhone)
            .That(Languages.IsSupported(request.Locale), "locale", FieldErrors.Invalid);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        if (!demo.AcceptsEmail(email!))
        {
            return AuthErrors.DemoEmailOnly;
        }

        var consent = consents.Check(request.Acceptance);
        if (consent.Failed)
        {
            return consent.Error;
        }

        // The index decides; asking first keeps an everyday answer from being logged as a failed statement.
        var normalized = normalizer.NormalizeEmail(email);
        if (await db.Users.AnyAsync(user => user.NormalizedEmail == normalized, cancellationToken))
        {
            return AuthErrors.EmailTaken;
        }

        var guestId = current.Id;
        var member = await db.InTransactionAsync<AppUser>(async token =>
        {
            AppUser user;
            if (guestId is { } id)
            {
                // Locked, so that a double click cannot register the same guest twice.
                user = await db.Users.FromSql($"""SELECT * FROM platform."Users" WHERE "Id" = {id} FOR UPDATE""").SingleAsync(token);
                if (user.Kind != UserKinds.Guest || user.MergedIntoId is not null || user.ErasedAt is not null)
                {
                    return AuthErrors.AlreadyMember;
                }
            }
            else
            {
                user = NewGuest(time.Now(), request.Locale);
                db.Users.Add(user);
            }

            user.Kind = UserKinds.Member;
            user.Email = email;
            user.NormalizedEmail = normalized;
            user.EmailConfirmed = false;
            user.Name = demo.Name(request.Name, request.Locale);
            user.PhoneNumber = demo.Phone(phone) ?? user.PhoneNumber;
            user.Locale = request.Locale;
            user.MarketingConsent = request.MarketingConsent;
            user.PasswordHash = passwords.Hash(request.Password);
            user.SecurityStamp = Tokens.New();
            user.ConcurrencyStamp = Tokens.New();
            try
            {
                await db.SaveChangesAsync(token);
            }
            catch (DbUpdateException exception) when (exception.IsUniqueViolation("IX_Users_NormalizedEmail"))
            {
                return AuthErrors.EmailTaken;
            }

            await consents.AcceptAsync(user.Id, request.Acceptance, ConsentSources.Registration, null, request.Locale, token);
            if (request.MarketingConsent)
            {
                await consents.RecordMarketingAsync(user.Id, true, ConsentSources.Registration, request.Locale, token);
            }

            return user;
        }, cancellationToken);
        if (member.Failed)
        {
            return member.Error;
        }

        await signIn.StartAsync(member.Value, complete: true, cancellationToken);
        await links.SendAsync(member.Value, AccountTokenPurposes.VerifyEmail, cancellationToken);
        return UserInfo.From(member.Value);
    }

    /// <summary>Signs a member in; what the guest of this browser had booked moves along.</summary>
    public async Task<Result<UserInfo>> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var member = await passwords.SignInAsync(request.Email, request.Password, UserKinds.Member, cancellationToken);
        if (member.Failed)
        {
            return member.Error;
        }

        if (current is { IsGuest: true, Id: { } guestId })
        {
            var merged = await lifecycle.MergeAsync(guestId, member.Value.Id, cancellationToken);
            if (merged.Failed)
            {
                return merged.Error;
            }
        }

        await signIn.StartAsync(member.Value, complete: true, cancellationToken);
        return await InfoAsync(member.Value.Id, cancellationToken);
    }

    /// <summary>Sends a reset link if the address belongs to a member. The caller learns nothing either way.</summary>
    public async Task ForgotPasswordAsync(string? email, CancellationToken cancellationToken)
    {
        var floor = Task.Delay(RecoveryFloor, cancellationToken);
        if (Emails.Clean(email) is { } address)
        {
            var normalized = normalizer.NormalizeEmail(address);
            var member = await db.Users.AsNoTracking().SingleOrDefaultAsync(user =>
                user.NormalizedEmail == normalized && user.Kind == UserKinds.Member && user.ErasedAt == null, cancellationToken);
            if (member is not null)
            {
                await links.SendAsync(member, AccountTokenPurposes.ResetPassword, cancellationToken);
            }
        }

        await floor;
    }

    /// <summary>Sets a new password from a link, signs the member out everywhere and ends the calendar link.</summary>
    public async Task<Result> ResetPasswordAsync(ResetPasswordRequest request, CancellationToken cancellationToken)
    {
        if (!PasswordCheck.IsAcceptable(request.NewPassword))
        {
            return InputChecks.Fail("newPassword", FieldErrors.WeakPassword);
        }

        return await db.InTransactionAsync(async token =>
        {
            if (!await links.RedeemAsync(request.UserId, AccountTokenPurposes.ResetPassword, request.Token, token))
            {
                return AuthErrors.InvalidToken;
            }

            await passwords.SetAsync(request.UserId, request.NewPassword, token);
            await feeds.RevokeAsync(request.UserId, token);
            // Whoever can open the link can read the inbox: that also confirms the address.
            await ConfirmEmailAsync(request.UserId, token);
            return Result.Ok;
        }, cancellationToken);
    }

    public async Task<Result> VerifyEmailAsync(VerifyEmailRequest request, CancellationToken cancellationToken)
    {
        if (await links.RedeemAsync(request.UserId, AccountTokenPurposes.VerifyEmail, request.Token, cancellationToken))
        {
            await ConfirmEmailAsync(request.UserId, cancellationToken);
            return Result.Ok;
        }

        // Opening the same link twice is not an error.
        return await links.WasRedeemedAsync(request.UserId, AccountTokenPurposes.VerifyEmail, request.Token, cancellationToken)
            ? Result.Ok
            : AuthErrors.InvalidToken;
    }

    public async Task ResendVerificationAsync(CancellationToken cancellationToken)
    {
        var id = current.RequiredId;
        var user = await db.Users.AsNoTracking().SingleAsync(row => row.Id == id, cancellationToken);
        if (user is { Kind: UserKinds.Member, EmailConfirmed: false })
        {
            await links.SendAsync(user, AccountTokenPurposes.VerifyEmail, cancellationToken);
        }
    }

    internal static AppUser NewGuest(DateTimeOffset now, string language)
    {
        var id = Guid.CreateVersion7(now);
        return new AppUser
        {
            Id = id,
            Kind = UserKinds.Guest,
            // Identity wants a unique user name; people sign in with their e-mail and never see this.
            UserName = id.ToString(),
            NormalizedUserName = id.ToString().ToUpperInvariant(),
            SecurityStamp = Tokens.New(),
            Locale = language,
            CreatedAt = now,
            LastSeenAt = now,
        };
    }

    private async Task<UserInfo> InfoAsync(Guid id, CancellationToken cancellationToken) =>
        UserInfo.From(await db.Users.AsNoTracking().SingleAsync(row => row.Id == id, cancellationToken));

    private Task<int> ConfirmEmailAsync(Guid id, CancellationToken cancellationToken) =>
        db.Users.Where(user => user.Id == id).ExecuteUpdateAsync(
            set => set.SetProperty(user => user.EmailConfirmed, true), cancellationToken);
}
