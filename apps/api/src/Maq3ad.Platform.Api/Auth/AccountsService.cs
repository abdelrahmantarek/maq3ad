using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>The customer's own account.</summary>
public sealed partial class AccountsService(
    PlatformDbContext db,
    TimeProvider time,
    ICurrentUser current,
    ISignIn signIn,
    IDemoMode demo,
    LegalTerms legal)
{
    public async Task<SessionInfo> SessionAsync(CancellationToken cancellationToken)
    {
        var user = current.Id is { } id
            ? await db.Users.AsNoTracking().SingleAsync(row => row.Id == id, cancellationToken)
            : null;
        return new SessionInfo(user is null ? null : UserInfo.From(user), demo.Enabled, legal.Info, time.Now());
    }

    /// <summary>The current customer, or a new guest with a session of their own.</summary>
    public async Task<UserInfo> GuestAsync(string language, CancellationToken cancellationToken)
    {
        if (current.Id is { } id)
        {
            return UserInfo.From(await db.Users.AsNoTracking().SingleAsync(row => row.Id == id, cancellationToken));
        }

        var guest = NewGuest(time.Now(), language);
        db.Users.Add(guest);
        await db.SaveChangesAsync(cancellationToken);
        await signIn.StartAsync(guest, complete: true, cancellationToken);
        return UserInfo.From(guest);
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

    internal static AppUser NewMember(DateTimeOffset now, string email, string name, string language)
    {
        var member = NewGuest(now, language);
        member.Kind = UserKinds.Member;
        member.UserName = email;
        member.Email = email;
        member.Name = name;
        return member;
    }
}
