using System.Security.Claims;

namespace Maq3ad.Platform.Api.Auth;

/// <summary>
/// Who sent the current request, read from the session and never from the input. The two surfaces
/// have separate sessions: on a customer path this is a customer, on a panel path a staff member.
/// </summary>
public interface ICurrentUser
{
    /// <summary>
    /// The signed-in customer or staff member; null for a visitor without a session and for staff who
    /// still owe the second factor. On an <c>[AllowAnonymous]</c> endpoint always check for null.
    /// </summary>
    Guid? Id { get; }

    /// <summary>The id where the endpoint's policy guarantees a session; throws when there is none.</summary>
    Guid RequiredId { get; }

    /// <summary>One of <see cref="UserKinds"/>, or null without a session.</summary>
    string? Kind { get; }

    /// <summary>One of <see cref="StaffRoles"/> on the panel, otherwise null.</summary>
    string? StaffRole { get; }

    bool IsGuest { get; }

    bool IsMember { get; }

    bool IsStaff { get; }

    bool IsAdmin { get; }

    /// <summary>The row of the current session, complete or not.</summary>
    Guid? SessionId { get; }

    /// <summary>The staff member whose password was accepted and whose second factor is still missing.</summary>
    Guid? PendingStaffId { get; }
}

internal static class SessionClaims
{
    public const string UserId = "sub";
    public const string SessionId = "sid";
    public const string Kind = "kind";
    public const string StaffRole = "role";
    public const string Pending = "pending";

    public static ClaimsPrincipal Principal(AppUser user, UserSession session)
    {
        var identity = new ClaimsIdentity(authenticationType: session.Realm, nameType: UserId, roleType: StaffRole);
        identity.AddClaim(new Claim(UserId, user.Id.ToString()));
        identity.AddClaim(new Claim(SessionId, session.Id.ToString()));
        identity.AddClaim(new Claim(Kind, user.Kind));
        if (user.StaffRole is not null)
        {
            identity.AddClaim(new Claim(StaffRole, user.StaffRole));
        }

        if (!session.Complete)
        {
            identity.AddClaim(new Claim(Pending, "true"));
        }

        return new ClaimsPrincipal(identity);
    }
}

internal sealed class CurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private ClaimsPrincipal? Principal => accessor.HttpContext?.User;

    private bool IsPending => Principal?.HasClaim(SessionClaims.Pending, "true") ?? false;

    public Guid? Id => IsPending ? null : Read(SessionClaims.UserId);

    public Guid RequiredId => Id ?? throw new InvalidOperationException(
        "There is no signed-in user. Is the endpoint missing its policy?");

    public string? Kind => IsPending ? null : Principal?.FindFirst(SessionClaims.Kind)?.Value;

    public string? StaffRole => IsPending ? null : Principal?.FindFirst(SessionClaims.StaffRole)?.Value;

    public bool IsGuest => Kind == UserKinds.Guest;

    public bool IsMember => Kind == UserKinds.Member;

    public bool IsStaff => Kind == UserKinds.Staff;

    public bool IsAdmin => IsStaff && StaffRole == StaffRoles.Admin;

    public Guid? SessionId => Read(SessionClaims.SessionId);

    public Guid? PendingStaffId => IsPending ? Read(SessionClaims.UserId) : null;

    private Guid? Read(string claim) =>
        Guid.TryParse(Principal?.FindFirst(claim)?.Value, out var id) ? id : null;
}
