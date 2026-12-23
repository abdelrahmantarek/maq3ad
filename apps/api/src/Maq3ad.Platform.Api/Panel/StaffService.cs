using System.ComponentModel.DataAnnotations;
using Maq3ad.Platform.Api.Audit;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Data;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Maq3ad.Platform.Api.Panel;

/// <summary>Staff accounts. Creating one is the only way in: nobody registers for the panel.</summary>
public sealed class StaffService(
    PlatformDbContext db,
    TimeProvider time,
    SessionStore sessions,
    TemporaryPasswords temporary,
    IPasswordHasher<AppUser> hasher,
    ILookupNormalizer normalizer,
    IDemoMode demo,
    IAuditLog audit)
{
    private const string EmailIndex = "IX_Users_NormalizedEmail";

    public async Task<IReadOnlyList<PanelStaff>> ListAsync(CancellationToken cancellationToken)
    {
        var staff = await db.Users.AsNoTracking()
            .Where(user => user.Kind == UserKinds.Staff)
            .OrderBy(user => user.CreatedAt).ThenBy(user => user.Id)
            .ToListAsync(cancellationToken);
        return [.. staff.Select(PanelStaff.From)];
    }

    /// <summary>Creates an account with a password that is shown once; two-factor is set up at the first sign-in.</summary>
    public Task<Result<StaffCreated>> CreateAsync(StaffCreateRequest request, CancellationToken cancellationToken) =>
        db.InTransactionAsync<StaffCreated>(async token =>
        {
            var created = await AddWithTemporaryPasswordAsync(request.Name, request.Email, request.Role, token);
            if (created.Failed)
            {
                return created.Error;
            }

            var (staff, password) = created.Value;
            await audit.RecordAsync("staff.create", "staff", staff.Id, summary: request.Role, cancellationToken: token);
            return new StaffCreated(PanelStaff.From(staff), password);
        }, cancellationToken);

    /// <summary>
    /// Changes the role, switches the account on or off, or makes the person set up two-factor again.
    /// Switching off and resetting end every session of the account at once.
    /// </summary>
    public Task<Result<PanelStaff>> UpdateAsync(Guid id, StaffUpdateRequest request, CancellationToken cancellationToken)
    {
        if (request.Role is not null && !StaffRoles.IsKnown(request.Role))
        {
            return Task.FromResult<Result<PanelStaff>>(InputChecks.Fail("role", FieldErrors.Invalid));
        }

        return db.InTransactionAsync<PanelStaff>(async token =>
        {
            // Locking every admin in one order lets two admins who switch each other off at the same
            // moment take turns, so that one of them always stays.
            var locked = await db.Users
                .FromSql(
                    $"""
                    SELECT * FROM platform."Users"
                    WHERE "Kind" = {UserKinds.Staff} AND ("StaffRole" = {StaffRoles.Admin} OR "Id" = {id})
                    ORDER BY "Id" FOR UPDATE
                    """)
                .ToListAsync(token);
            if (locked.SingleOrDefault(user => user.Id == id) is not { } staff)
            {
                return CommonErrors.NotFound;
            }

            var role = request.Role ?? staff.StaffRole!;
            var active = request.Active ?? staff.Active;
            var staysAdmin = role == StaffRoles.Admin && active;
            if (!staysAdmin && IsActiveAdmin(staff) && !locked.Any(user => user.Id != id && IsActiveAdmin(user)))
            {
                return PanelErrors.LastAdmin;
            }

            if (role != staff.StaffRole)
            {
                await audit.RecordAsync("staff.changeRole", "staff", id, summary: $"{staff.StaffRole} to {role}", cancellationToken: token);
                staff.StaffRole = role;
            }

            if (active != staff.Active)
            {
                staff.Active = active;
                await audit.RecordAsync(active ? "staff.activate" : "staff.deactivate", "staff", id, cancellationToken: token);
                if (!active)
                {
                    await SignOutEverywhereAsync(staff, token);
                }
            }

            if (request.ResetTwoFactor == true)
            {
                // Recorded first: an admin who resets their own ends their own session too.
                await audit.RecordAsync("staff.resetTwoFactor", "staff", id, cancellationToken: token);
                await ResetTwoFactorAsync(staff, token);
            }

            await db.SaveChangesAsync(token);
            return PanelStaff.From(staff);
        }, cancellationToken);
    }

    /// <summary>
    /// Adds the account with a password its owner has to replace, for the panel and the command line.
    /// The caller records who did it.
    /// </summary>
    internal Task<Result<(AppUser Staff, string Password)>> AddWithTemporaryPasswordAsync(
        string name, string email, string role, CancellationToken cancellationToken) =>
        db.InTransactionAsync<(AppUser, string)>(async token =>
        {
            var password = StaffPasswords.Temporary();
            var created = await AddAsync(name, email, role, password, token);
            if (created.Failed)
            {
                return created.Error;
            }

            await temporary.MarkAsync(created.Value.Id, token);
            return (created.Value, password);
        }, cancellationToken);

    /// <summary>Adds the account with a password that is its own from the start, as the sample accounts have.</summary>
    internal async Task<Result<AppUser>> AddAsync(
        string name, string email, string role, string password, CancellationToken cancellationToken)
    {
        var checks = new InputChecks()
            .Text(name, "name", AppUser.NameLength)
            // The command line comes here without a checked request.
            .That(new EmailAddressAttribute().IsValid(email.Trim()), "email", FieldErrors.InvalidEmail)
            .That(StaffRoles.IsKnown(role), "role", FieldErrors.Invalid);
        if (checks.Failed(out var invalid))
        {
            return invalid;
        }

        var address = email.Trim().ToLowerInvariant();
        if (!demo.AcceptsEmail(address))
        {
            return AuthErrors.DemoEmailOnly;
        }

        // The transaction would be lost with a failed insert, so look first; the index still decides.
        var normalized = normalizer.NormalizeEmail(address);
        if (await db.Users.AnyAsync(user => user.NormalizedEmail == normalized, cancellationToken))
        {
            return AuthErrors.EmailTaken;
        }

        var now = time.Now();
        var id = Guid.CreateVersion7(now);
        var staff = new AppUser
        {
            Id = id,
            Kind = UserKinds.Staff,
            StaffRole = role,
            Name = name.Trim(),
            Email = address,
            NormalizedEmail = normalized,
            EmailConfirmed = true,
            UserName = id.ToString(),
            NormalizedUserName = id.ToString().ToUpperInvariant(),
            SecurityStamp = Tokens.New(),
            LockoutEnabled = true,
            CreatedAt = now,
            LastSeenAt = now,
        };
        staff.PasswordHash = hasher.HashPassword(staff, password);
        db.Users.Add(staff);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (exception.IsUniqueViolation(EmailIndex))
        {
            return AuthErrors.EmailTaken;
        }

        return staff;
    }

    /// <summary>Forgets the authenticator and the recovery codes and signs the account out everywhere.</summary>
    internal async Task ResetTwoFactorAsync(AppUser staff, CancellationToken cancellationToken)
    {
        await db.StaffTwoFactors.Where(row => row.UserId == staff.Id).ExecuteDeleteAsync(cancellationToken);
        await db.StaffRecoveryCodes.Where(row => row.UserId == staff.Id).ExecuteDeleteAsync(cancellationToken);
        staff.TwoFactorEnabled = false;
        await SignOutEverywhereAsync(staff, cancellationToken);
    }

    private async Task SignOutEverywhereAsync(AppUser staff, CancellationToken cancellationToken)
    {
        staff.SecurityStamp = Tokens.New();
        await sessions.RevokeUserAsync(staff.Id, null, cancellationToken);
    }

    private static bool IsActiveAdmin(AppUser user) => user is { Active: true, StaffRole: StaffRoles.Admin };
}
