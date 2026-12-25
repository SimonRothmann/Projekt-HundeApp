using Dogity.Domain.Sports;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Abstractions;

public static class KatalogQueries
{
    /// <summary>
    /// Übungen auch dann, wenn sie inzwischen weich gelöscht sind - nur für die Anzeige von Namen: Was einmal
    /// trainiert wurde, behält seinen Namen, ist aber nicht mehr wählbar.
    /// </summary>
    public static Task<Dictionary<Guid, Exercise>> UebungenMitGeloeschtenAsync(
        this IApplicationDbContext db, IEnumerable<Guid> ids, CancellationToken ct = default)
    {
        var gesucht = ids.Distinct().ToList();
        return db.Exercises.IgnoreQueryFilters().AsNoTracking()
            .Where(e => gesucht.Contains(e.Id))
            .ToDictionaryAsync(e => e.Id, ct);
    }
}
