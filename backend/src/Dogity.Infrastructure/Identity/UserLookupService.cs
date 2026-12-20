using Dogity.Application.Abstractions;
using Dogity.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Infrastructure.Identity;

public class UserLookupService(UserManager<ApplicationUser> userManager, ApplicationDbContext db, TimeProvider timeProvider, KontoStatus kontoStatus) : IUserLookupService
{
    public async Task<UserLookupResult?> FindByEmailAsync(string email, Guid actorId, CancellationToken ct = default)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user is null || (user.GuestUntil is not null) != await IsGuestAsync(actorId, ct)) return null;
        return new UserLookupResult(user.Id, user.Email!, user.FirstName, user.LastName);
    }

    public Task<bool> IsGuestAsync(Guid userId, CancellationToken ct = default) =>
        userManager.Users.AnyAsync(u => u.Id == userId && u.GuestUntil != null, ct);

    public async Task<IReadOnlyList<Guid>> ListGuestUserIdsAsync(CancellationToken ct = default) =>
        await userManager.Users.Where(u => u.GuestUntil != null).Select(u => u.Id).ToListAsync(ct);

    public async Task<IReadOnlyDictionary<Guid, UserLookupResult>> FindByIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken ct = default)
    {
        return await userManager.Users
            .Where(u => userIds.Contains(u.Id))
            .Select(u => new UserLookupResult(u.Id, u.Email!, u.FirstName, u.LastName))
            .ToDictionaryAsync(r => r.UserId, ct);
    }

    public Task<int> CountAsync(CancellationToken ct = default) => userManager.Users.CountAsync(u => u.GuestUntil == null, ct);

    public async Task<IReadOnlyList<Guid>> ListUserIdsCreatedSinceAsync(DateTimeOffset since, CancellationToken ct = default) =>
        await userManager.Users.Where(u => u.GuestUntil == null && u.CreatedAt >= since).Select(u => u.Id).ToListAsync(ct);

    public async Task<IReadOnlyDictionary<Guid, DateTimeOffset>> ListUserCreatedAtSinceAsync(DateTimeOffset since, CancellationToken ct = default) =>
        await userManager.Users.Where(u => u.GuestUntil == null && u.CreatedAt >= since).Select(u => new { u.Id, u.CreatedAt }).ToDictionaryAsync(u => u.Id, u => u.CreatedAt, ct);

    public async Task<IReadOnlyList<Guid>> ListAllUserIdsAsync(CancellationToken ct = default) =>
        await userManager.Users.Select(u => u.Id).ToListAsync(ct);

    public async Task<(IReadOnlyList<UserDirectoryEntry> Users, int TotalCount)> ListPagedAsync(int page, int pageSize, string? suche, CancellationToken ct = default)
    {
        var treffer = NutzerSuche.Filtern(userManager.Users.Where(u => u.GuestUntil == null), suche);
        var totalCount = await treffer.CountAsync(ct);
        var rawUsers = await treffer
            .OrderBy(u => u.Email)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        // Die Rollen der ganzen Seite in einer Abfrage statt je Nutzer:in eine.
        var userIds = rawUsers.Select(u => u.Id).ToList();
        var rollenJeNutzer = (await (
                from ur in db.UserRoles
                join r in db.Roles on ur.RoleId equals r.Id
                where userIds.Contains(ur.UserId)
                select new { ur.UserId, r.Name })
            .ToListAsync(ct))
            .ToLookup(x => x.UserId, x => x.Name!);

        var now = timeProvider.GetUtcNow();
        var entries = new List<UserDirectoryEntry>(rawUsers.Count);
        foreach (var user in rawUsers)
        {
            var isLockedOut = user.LockoutEnd is not null && user.LockoutEnd > now;
            entries.Add(new UserDirectoryEntry(user.Id, user.Email!, user.FirstName, user.LastName, rollenJeNutzer[user.Id].ToArray(), isLockedOut));
        }
        return (entries, totalCount);
    }

    public async Task<bool> LockUserAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return false;

        await userManager.SetLockoutEnabledAsync(user, true);
        var result = await userManager.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
        // Sofort wirksam, nicht erst nach Ablauf der gemerkten Antwort.
        kontoStatus.Vergessen(userId);
        return result.Succeeded;
    }

    public async Task<bool> UnlockUserAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return false;

        var result = await userManager.SetLockoutEndDateAsync(user, null);
        kontoStatus.Vergessen(userId);
        return result.Succeeded;
    }

    public async Task<bool> DeleteUserAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return false;

        var result = await userManager.DeleteAsync(user);
        kontoStatus.Vergessen(userId);
        return result.Succeeded;
    }

    public async Task<IReadOnlyList<Guid>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default)
    {
        var users = await userManager.GetUsersInRoleAsync(role);
        return users.Select(u => u.Id).ToList();
    }

    public async Task SetTrainerRoleAsync(Guid userId, bool isTrainer, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null) return;

        var hasRole = await userManager.IsInRoleAsync(user, Roles.Trainer);
        if (isTrainer == hasRole) return;

        if (isTrainer)
            await userManager.AddToRoleAsync(user, Roles.Trainer);
        else
            await userManager.RemoveFromRoleAsync(user, Roles.Trainer);
    }

    public async Task<(bool Success, string[] Errors)> SetPasswordAsync(Guid userId, string newPassword, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null)
            return (false, ["Benutzer nicht gefunden."]);

        // Token statt RemovePassword+AddPassword: ResetPasswordAsync erzeugt
        // einen gültigen Reset-Token und wendet ihn sofort an - so läuft die
        // Passwortrichtlinien-Prüfung genau wie beim Self-Service-Reset, und
        // ein etwaiger Lockout wird zurückgesetzt (SecurityStamp erneuert).
        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        var result = await userManager.ResetPasswordAsync(user, token, newPassword);
        return result.Succeeded
            ? (true, [])
            : (false, result.Errors.Select(e => e.Description).ToArray());
    }
    public async Task<bool> IsOnboardingDismissedAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        return user?.OnboardingDismissedAt is not null;
    }

    public async Task DismissOnboardingAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null || user.OnboardingDismissedAt is not null)
            return;

        user.OnboardingDismissedAt = timeProvider.GetUtcNow();
        await userManager.UpdateAsync(user);
    }

}
