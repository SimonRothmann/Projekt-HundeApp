using Dogity.Application.Abstractions;

namespace Dogity.Application.Tests.TestSupport;

/// <summary>
/// Minimaler Fake für IUserLookupService in Tests, die nur ID-Lookups
/// brauchen (gibt Email/Name aus einem vorbefüllten Dictionary zurück).
/// Kein echtes Identity-System nötig.
/// </summary>
public class FakeUserLookupService : IUserLookupService
{
    private readonly Dictionary<Guid, (string Email, string FirstName, string LastName)> _users = [];

    private readonly Dictionary<Guid, DateTimeOffset> _createdAt = [];

    /// <summary>Die Gastzugänge unter den registrierten Konten (siehe docs/GASTZUGANG.md).</summary>
    public HashSet<Guid> Gaeste { get; } = [];

    public Task<bool> IsGuestAsync(Guid userId, CancellationToken ct = default) => Task.FromResult(Gaeste.Contains(userId));

    public Task<IReadOnlyList<Guid>> ListGuestUserIdsAsync(CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Guid>>(Gaeste.ToList());

    /// <param name="createdAt">Anlegedatum des Kontos; ohne Angabe: jetzt.</param>
    public void Register(Guid id, string email, string firstName = "", string lastName = "", DateTimeOffset? createdAt = null)
    {
        _users[id] = (email, firstName, lastName);
        _createdAt[id] = createdAt ?? DateTimeOffset.UtcNow;
    }

    public Task<IReadOnlyList<Guid>> ListUserIdsCreatedSinceAsync(DateTimeOffset since, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<Guid>>(_users.Keys.Where(id => !Gaeste.Contains(id) && _createdAt[id] >= since).ToList());

    public Task<IReadOnlyDictionary<Guid, DateTimeOffset>> ListUserCreatedAtSinceAsync(DateTimeOffset since, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyDictionary<Guid, DateTimeOffset>>(
            _users.Keys.Where(id => !Gaeste.Contains(id) && _createdAt[id] >= since).ToDictionary(id => id, id => _createdAt[id]));

    /// <summary>Setzen, um den Ausfall der Konto-Liste nachzustellen.</summary>
    public bool AuflistenSchlaegtFehl { get; set; }

    /// <summary>Wartezeit beim Auflisten der Konten - lässt zwei parallele Bereinigungen sich überholen.</summary>
    public TimeSpan AuflistenDauert { get; set; } = TimeSpan.Zero;

    public async Task<IReadOnlyList<Guid>> ListAllUserIdsAsync(CancellationToken ct = default)
    {
        if (AuflistenSchlaegtFehl) throw new InvalidOperationException("Konto-Liste nicht lesbar.");
        if (AuflistenDauert > TimeSpan.Zero) await Task.Delay(AuflistenDauert, ct);
        return _users.Keys.ToList();
    }

    public Task<UserLookupResult?> FindByEmailAsync(string email, Guid actorId, CancellationToken ct = default)
    {
        var hit = _users.FirstOrDefault(kvp => kvp.Value.Email == email);
        return Task.FromResult<UserLookupResult?>(
            hit.Key == default || Gaeste.Contains(hit.Key) != Gaeste.Contains(actorId) ? null : new UserLookupResult(hit.Key, hit.Value.Email, hit.Value.FirstName, hit.Value.LastName));
    }

    public virtual Task<IReadOnlyDictionary<Guid, UserLookupResult>> FindByIdsAsync(IReadOnlyCollection<Guid> userIds, CancellationToken ct = default)
    {
        var result = userIds
            .Where(_users.ContainsKey)
            .ToDictionary(id => id, id => new UserLookupResult(id, _users[id].Email, _users[id].FirstName, _users[id].LastName));
        return Task.FromResult<IReadOnlyDictionary<Guid, UserLookupResult>>(result);
    }

    public Task<int> CountAsync(CancellationToken ct = default) => Task.FromResult(_users.Keys.Count(id => !Gaeste.Contains(id)));

    public Task<(IReadOnlyList<UserDirectoryEntry> Users, int TotalCount)> ListPagedAsync(int page, int pageSize, string? suche, CancellationToken ct = default)
    {
        // Dieselbe Semantik wie NutzerSuche in Infrastructure (dort getestet).
        var begriff = suche?.Trim().ToLowerInvariant();
        var all = _users.Where(kvp => !Gaeste.Contains(kvp.Key)).Select(kvp =>
            new UserDirectoryEntry(kvp.Key, kvp.Value.Email, kvp.Value.FirstName, kvp.Value.LastName, [], false))
            .Where(u => string.IsNullOrEmpty(begriff)
                || (Guid.TryParse(begriff, out var gesucht)
                    ? u.UserId == gesucht
                    : u.Email.ToLowerInvariant().Contains(begriff)
                        || $"{u.FirstName} {u.LastName}".ToLowerInvariant().Contains(begriff)))
            .OrderBy(u => u.Email)
            .ToList();
        var paged = all.Skip((page - 1) * pageSize).Take(pageSize).ToList();
        return Task.FromResult<(IReadOnlyList<UserDirectoryEntry>, int)>((paged, all.Count));
    }

    public Task<bool> LockUserAsync(Guid userId, CancellationToken ct = default) => Task.FromResult(_users.ContainsKey(userId));
    public Task<bool> UnlockUserAsync(Guid userId, CancellationToken ct = default) => Task.FromResult(_users.ContainsKey(userId));
    public Task<bool> DeleteUserAsync(Guid userId, CancellationToken ct = default) => Task.FromResult(_users.Remove(userId));

    /// <summary>Wer in welcher Rolle ist - für Tests, die Admins benachrichtigen. Standard: niemand.</summary>
    public Dictionary<string, List<Guid>> Rollen { get; } = [];

    public Task<IReadOnlyList<Guid>> ListUserIdsInRoleAsync(string role, CancellationToken ct = default)
        => Task.FromResult<IReadOnlyList<Guid>>(Rollen.TryGetValue(role, out var ids) ? ids.ToList() : []);

    /// <summary>Wer aktuell das TRAINER-Kennzeichen trägt - damit Tests es prüfen können.</summary>
    public HashSet<Guid> TrainerRole { get; } = [];

    public Task SetTrainerRoleAsync(Guid userId, bool isTrainer, CancellationToken ct = default)
    {
        if (isTrainer) TrainerRole.Add(userId);
        else TrainerRole.Remove(userId);
        return Task.CompletedTask;
    }

    public Task<(bool Success, string[] Errors)> SetPasswordAsync(Guid userId, string newPassword, CancellationToken ct = default)
        => Task.FromResult(_users.ContainsKey(userId) ? (true, Array.Empty<string>()) : (false, new[] { "Benutzer nicht gefunden." }));
    /// <summary>Weggeklickte Erststarts - für Tests im Arbeitsspeicher.</summary>
    public HashSet<Guid> DismissedOnboarding { get; } = [];

    public Task<bool> IsOnboardingDismissedAsync(Guid userId, CancellationToken ct = default) =>
        Task.FromResult(DismissedOnboarding.Contains(userId));

    public Task DismissOnboardingAsync(Guid userId, CancellationToken ct = default)
    {
        DismissedOnboarding.Add(userId);
        return Task.CompletedTask;
    }

}
