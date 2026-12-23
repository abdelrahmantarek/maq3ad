using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Maq3ad.Platform.Api.Schedule;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>What customers do with their own account once they are signed in.</summary>
public sealed class ProfileService(
    PlatformDbContext db,
    TimeProvider time,
    ICurrentUser current,
    ISignIn signIn,
    PasswordCheck passwords,
    SessionStore sessions,
    AccountLinks links,
    CalendarFeeds feeds,
    AccountLifecycle lifecycle,
    IConsentLog consents,
    IDemoMode demo)
{
    private const string DeleteWord = "DELETE";

    public async Task<Result<UserInfo>> UpdateAsync(UpdateProfileRequest request, CancellationToken cancellationToken)
    {
        var clearsPhone = string.IsNullOrWhiteSpace(request.Phone.Value);
        var phone = clearsPhone ? null : Phones.Normalize(request.Phone.Value);
        var checks = new InputChecks();
        if (request.Name.IsSent)
        {
            checks.Text(request.Name.Value, "name", AppUser.NameLength);
        }

        checks.That(!request.Phone.IsSent || clearsPhone || phone is not null, "phone", FieldErrors.InvalidPhone)
            .That(!request.Locale.IsSent || Languages.IsSupported(request.Locale.Value), "locale", FieldErrors.Invalid)
            .That(!request.MarketingConsent.IsSent || request.MarketingConsent.Value is not null, "marketingConsent", FieldErrors.Required);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        return await db.InTransactionAsync<UserInfo>(async token =>
        {
            var id = current.RequiredId;
            var user = await db.Users.FromSql($"""SELECT * FROM platform."Users" WHERE "Id" = {id} FOR UPDATE""").SingleAsync(token);
            user.Locale = request.Locale.Or(user.Locale)!;
            if (request.Name.IsSent)
            {
                user.Name = demo.Name(request.Name.Value!, user.Locale);
            }

            if (request.Phone.IsSent)
            {
                user.PhoneNumber = demo.Phone(phone);
            }

            if (request.MarketingConsent.Value is { } marketing && marketing != user.MarketingConsent)
            {
                user.MarketingConsent = marketing;
                await consents.RecordMarketingAsync(id, marketing, ConsentSources.Account, user.Locale, token);
            }

            if (request.Name.IsSent || request.Phone.IsSent)
            {
                lifecycle.Note(DataRequestKinds.Rectification, DataRequestChannels.Customer);
            }

            await db.SaveChangesAsync(token);
            return UserInfo.From(user);
        }, cancellationToken);
    }

    /// <summary>
    /// Changes the password. This browser stays signed in with a new cookie; every other one is signed out and the
    /// calendar link stops working, so that nobody who had access before keeps any.
    /// </summary>
    public async Task<Result> ChangePasswordAsync(ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        if (!current.IsMember)
        {
            return CommonErrors.Forbidden;
        }

        if (!PasswordCheck.IsAcceptable(request.NewPassword))
        {
            return InputChecks.Fail("newPassword", FieldErrors.WeakPassword);
        }

        var id = current.RequiredId;
        if (!await passwords.ConfirmAsync(id, request.CurrentPassword, cancellationToken))
        {
            return AuthErrors.InvalidCredentials;
        }

        return await db.InTransactionAsync(async token =>
        {
            var stamp = await passwords.SetAsync(id, request.NewPassword, token);
            await signIn.RenewAsync(stamp, token);
            await sessions.RevokeUserAsync(id, current.SessionId, token);
            await feeds.RevokeAsync(id, token);
            await links.ForgetAsync(id, AccountTokenPurposes.ResetPassword, token);
            return Result.Ok;
        }, cancellationToken);
    }

    public Task<Result<IReadOnlyDictionary<string, object?>>> ExportAsync(CancellationToken cancellationToken) =>
        lifecycle.ExportAsync(current.RequiredId, DataRequestChannels.Customer, cancellationToken);

    public string ExportFileName() => $"maq3ad-data-{time.Now():yyyy-MM-dd}.json";

    public Task<ErasurePreview> PreviewDeletionAsync(CancellationToken cancellationToken) =>
        lifecycle.PreviewErasureAsync(current.RequiredId, cancellationToken);

    /// <summary>Erases the account at once. Members confirm with their password, guests have none.</summary>
    public async Task<Result> DeleteAsync(DeleteAccountRequest request, CancellationToken cancellationToken)
    {
        if (request.Confirm != DeleteWord)
        {
            return InputChecks.Fail("confirm", FieldErrors.Invalid);
        }

        var id = current.RequiredId;
        if (current.IsMember)
        {
            if (string.IsNullOrEmpty(request.Password))
            {
                return AuthErrors.PasswordRequired;
            }

            if (!await passwords.ConfirmAsync(id, request.Password, cancellationToken))
            {
                return AuthErrors.InvalidCredentials;
            }
        }

        var erased = await lifecycle.EraseAsync(id, DataRequestChannels.Customer, cancellationToken);
        if (!erased.Failed)
        {
            await signIn.EndAsync(cancellationToken);
        }

        return erased;
    }
}
