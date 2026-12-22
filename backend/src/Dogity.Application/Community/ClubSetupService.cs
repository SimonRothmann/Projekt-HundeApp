using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

/// <summary>
/// Stand der Einrichtung eines Vereins (Paket VE1, Vorschau Vereinsleben): Jeder Haken wird aus vorhandenen Daten
/// abgeleitet, nichts wird gespeichert. Nur für die Verwaltung des Vereins; sonst "nicht gefunden".
/// </summary>
public record ClubSetupDto(
    bool Beschreibung,
    bool Gruppe,
    bool Trainerin,
    bool Mitglieder,
    bool Mitgliederliste,
    bool Termin,
    bool ArbeitsstundenSoll,
    bool OeffentlicheSeite);

public interface IClubSetupService
{
    Task<Result<ClubSetupDto>> GetAsync(Guid callerId, Guid clubId, CancellationToken ct = default);
}

public class ClubSetupService(IApplicationDbContext db, TimeProvider timeProvider) : IClubSetupService
{
    /// <summary>Mitgliedschaften außer der eigenen, ab denen "Mitglieder eingeladen" gilt.</summary>
    public const int MindestMitglieder = 2;

    public async Task<Result<ClubSetupDto>> GetAsync(Guid callerId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct))
            return Result<ClubSetupDto>.NotFound("Verein nicht gefunden.");

        var verein = await db.Clubs.Where(c => c.Id == clubId)
            .Select(c => new { c.Description, c.WorkHoursTargetPerYear, c.OeffentlichAktiv })
            .FirstOrDefaultAsync(ct);
        if (verein is null)
            return Result<ClubSetupDto>.NotFound("Verein nicht gefunden.");

        var jetzt = timeProvider.GetUtcNow();
        var gruppen = db.Groups.Where(g => g.ClubId == clubId);

        // Die Hauptverantwortung liegt bei dem, der die Gruppe angelegt hat - oft die Verwaltung selbst. Erst eine
        // weitere Person (Mit-Trainer:in oder Hauptverantwortliche ohne Verwaltungsrolle) zählt als "zugeordnet".
        var mitTrainerin = await gruppen.AnyAsync(g => g.Trainers.Any(t => t.Status == GroupTrainerStatus.Active && t.UserId != g.TrainerId), ct);
        var verwaltungen = db.ClubTrainers.Where(t => t.ClubId == clubId && (t.Role & ClubRole.Verwaltung) != 0).Select(t => t.UserId);
        var andereHauptTrainerin = await gruppen.AnyAsync(g => !verwaltungen.Contains(g.TrainerId), ct);

        var mitglieder = await db.ClubMemberships
            .CountAsync(m => m.ClubId == clubId && m.Status == ClubMembershipStatus.Approved && m.UserId != callerId, ct);

        var termin = await db.ClubEvents.AnyAsync(e => e.ClubId == clubId && e.Status == GroupTrainingSessionStatus.Planned && e.StartsAt >= jetzt, ct)
            || await db.GroupTrainingSessions.AnyAsync(s => s.ClubId == clubId && s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt >= jetzt
                && db.Groups.Any(g => g.Id == s.GroupId), ct);

        return Result<ClubSetupDto>.Success(new ClubSetupDto(
            Beschreibung: !string.IsNullOrWhiteSpace(verein.Description),
            Gruppe: await gruppen.AnyAsync(ct),
            Trainerin: mitTrainerin || andereHauptTrainerin,
            Mitglieder: mitglieder >= MindestMitglieder,
            Mitgliederliste: await db.ClubMemberRecords.AnyAsync(r => r.ClubId == clubId, ct),
            Termin: termin,
            ArbeitsstundenSoll: verein.WorkHoursTargetPerYear is not null,
            OeffentlicheSeite: verein.OeffentlichAktiv));
    }
}
