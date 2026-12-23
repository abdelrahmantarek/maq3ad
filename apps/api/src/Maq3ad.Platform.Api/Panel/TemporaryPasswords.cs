using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Errors;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApplicationModels;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>
/// Remembers which staff still have the password somebody else handed them. Such a password works
/// for a limited time, and opens nothing until its owner has replaced it.
/// </summary>
public sealed class TemporaryPasswords(PlatformDbContext db, TimeProvider time, IOptions<PanelOptions> options)
{
    public Task<bool> IsInUseAsync(Guid staffId, CancellationToken cancellationToken) =>
        db.StaffTemporaryPasswords.AnyAsync(row => row.UserId == staffId, cancellationToken);

    public Task<bool> HasExpiredAsync(Guid staffId, CancellationToken cancellationToken)
    {
        var now = time.Now();
        return db.StaffTemporaryPasswords.AnyAsync(row => row.UserId == staffId && row.ExpiresAt <= now, cancellationToken);
    }

    /// <summary>Call in the transaction that stores the password, so that neither exists without the other.</summary>
    public async Task MarkAsync(Guid staffId, CancellationToken cancellationToken)
    {
        await ClearAsync(staffId, cancellationToken);
        db.StaffTemporaryPasswords.Add(new StaffTemporaryPassword
        {
            UserId = staffId,
            ExpiresAt = time.Now() + TimeSpan.FromHours(options.Value.TemporaryPasswordHours),
        });
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>The owner chose a password.</summary>
    public Task ClearAsync(Guid staffId, CancellationToken cancellationToken) =>
        db.StaffTemporaryPasswords.Where(row => row.UserId == staffId).ExecuteDeleteAsync(cancellationToken);
}

/// <summary>Answers <c>password_change_required</c> while the caller still has a temporary password.</summary>
internal sealed class PasswordChangeGate(TemporaryPasswords passwords, Auth.ICurrentUser current) : IAsyncAuthorizationFilter
{
    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (current.Id is { } staffId && await passwords.IsInUseAsync(staffId, context.HttpContext.RequestAborted))
        {
            context.Result = ProblemWriter.Result(context.HttpContext, PanelErrors.PasswordChangeRequired);
        }
    }

    /// <summary>
    /// Puts the gate in front of every panel controller, also those other domains add later. Only the
    /// front door stays open, because that is where the password is replaced.
    /// </summary>
    internal sealed class Everywhere : IControllerModelConvention
    {
        public void Apply(ControllerModel controller)
        {
            if (controller.ControllerType.IsAssignableTo(typeof(PanelApiController)) && controller.ControllerType != typeof(PanelAuthController))
            {
                controller.Filters.Add(new TypeFilterAttribute(typeof(PasswordChangeGate)));
            }
        }
    }
}
