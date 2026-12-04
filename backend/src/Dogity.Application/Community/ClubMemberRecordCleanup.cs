using Dogity.Application.Abstractions;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

/// <summary>
/// Entfernt Stammdaten der Vereinsliste (<see cref="ClubMemberRecord"/>) endgültig: wenn die Dogity-Mitgliedschaft
/// endet (Austritt, Entfernen durch die Verwaltung), wenn das Konto gelöscht wird und wenn eine Person ohne Konto
/// länger als die Aufbewahrungsfrist ausgetreten ist. Angehörige, deren Hauptmitglied wegfällt, verlieren den
/// Verweis und bleiben als Einzelmitglieder. Die Methoden speichern nicht - der Aufrufer tut es mit seinen
/// eigenen Änderungen. Die bezahlten Beitragsjahre (<see cref="ClubMemberFee"/>) gehen mit dem Datensatz.
///
/// Ohne Query-Filter: Auch weich markierte Zeilen sollen nicht stehen bleiben.
/// </summary>
public static class ClubMemberRecordCleanup
{
    /// <summary>Der Datensatz einer Person in EINEM Verein (Austritt).</summary>
    public static async Task MitgliedAusVereinAsync(IApplicationDbContext db, Guid clubId, Guid userId, CancellationToken ct = default) =>
        await EntfernenAsync(db, await db.ClubMemberRecords.IgnoreQueryFilters()
            .Where(r => r.ClubId == clubId && r.UserId == userId)
            .ToListAsync(ct), ct);

    /// <summary>Die Datensätze von Personen in ALLEN Vereinen (Konto gelöscht).</summary>
    public static async Task MitgliederEntfernenAsync(IApplicationDbContext db, IReadOnlyCollection<Guid> userIds, CancellationToken ct = default) =>
        await EntfernenAsync(db, await db.ClubMemberRecords.IgnoreQueryFilters()
            .Where(r => r.UserId != null && userIds.Contains(r.UserId.Value))
            .ToListAsync(ct), ct);

    /// <summary>Personen ohne Konto, deren Austritt vor <paramref name="grenze"/> liegt (siehe <see cref="ClubWorkRetention.Grenze"/>).</summary>
    public static async Task AbgelaufeneEntfernenAsync(IApplicationDbContext db, DateOnly grenze, CancellationToken ct = default) =>
        await EntfernenAsync(db, await db.ClubMemberRecords.IgnoreQueryFilters()
            .Where(r => r.UserId == null && r.LeftOn != null && r.LeftOn < grenze)
            .ToListAsync(ct), ct);

    /// <summary>
    /// Datensätze von Konten, die nicht mehr zu ihrem Verein gehören (<see cref="ClubAccessQueries.VereinsPersonenIds"/>):
    /// wer nur über eine Rolle dazugehörte und sie verloren hat. Der tägliche Lauf räumt das ab, statt jede Rollenstelle einzubinden.
    /// </summary>
    public static async Task AusgeschiedeneEntfernenAsync(IApplicationDbContext db, CancellationToken ct = default) =>
        await EntfernenAsync(db, await db.ClubMemberRecords.IgnoreQueryFilters()
            .Where(r => r.UserId != null
                // IgnoreQueryFilters gilt für die ganze Abfrage: "nicht gelöscht" steht deshalb ausdrücklich da.
                && !db.ClubTrainers.Any(t => t.ClubId == r.ClubId && t.UserId == r.UserId && t.DeletedAt == null)
                && !db.ClubMemberships.Any(m => m.ClubId == r.ClubId && m.UserId == r.UserId && m.Status == ClubMembershipStatus.Approved && m.DeletedAt == null))
            .ToListAsync(ct), ct);

    public static async Task EntfernenAsync(IApplicationDbContext db, IReadOnlyCollection<ClubMemberRecord> zeilen, CancellationToken ct = default)
    {
        if (zeilen.Count == 0) return;
        var ids = zeilen.Select(r => r.Id).ToList();
        // Die DB setzt den Verweis ebenfalls auf leer; hier explizit, damit es auch ohne sie stimmt und in einem Zug gespeichert wird.
        foreach (var angehoerige in await db.ClubMemberRecords.IgnoreQueryFilters()
                     .Where(r => r.FamilyHeadId != null && ids.Contains(r.FamilyHeadId.Value) && !ids.Contains(r.Id))
                     .ToListAsync(ct))
            angehoerige.FamilyHeadId = null;
        // Die Beiträge gehen mit dem Datensatz; nicht nur auf die Kaskade der DB verlassen (auch weich gelöschte Zeilen).
        db.ClubMemberFees.RemoveRange(await db.ClubMemberFees.IgnoreQueryFilters().Where(f => ids.Contains(f.RecordId)).ToListAsync(ct));
        db.ClubMemberRecords.RemoveRange(zeilen);
    }
}
