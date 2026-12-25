using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

/// <summary>
/// Mitteilungen an den Verein oder eine Gruppe (Dogity 2.0 "Vereinsleben"): Einbahn, kein Bearbeiten.
///
/// Schreiben: an den ganzen Verein die Verwaltung (<see cref="ClubRollen.Mitteilungen"/>), an eine Gruppe wer deren Termine
/// planen darf (<see cref="ClubAccessQueries.GetManageableGroupAsync"/>: Leitung, Mit-Betreuung, Ausbildungswart:in, Verwaltung).
/// Lesen: eine vereinsweite Mitteilung alle Personen des Vereins, eine Gruppen-Mitteilung die aktiven Mitglieder der Gruppe und
/// alle, die an sie schreiben dürfen. Löschen: Verfasser:in oder Verwaltung. Wer etwas nicht darf, bekommt 404.
/// </summary>
public class ClubAnnouncementService(IApplicationDbContext db, IUserLookupService userLookup, INotificationService notifications) : IClubAnnouncementService
{
    /// <summary>So weit zurück sind Mitteilungen sichtbar (und so lange werden sie aufbewahrt, siehe Aufbewahrungsfristen).</summary>
    public const int SichtbarTage = Betrieb.Aufbewahrungsfristen.MitteilungenTage;

    public async Task<Result<IReadOnlyList<ClubAnnouncementDto>>> GetAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        // Kursteilnehmende ohne Vereinsmitgliedschaft lesen nur die Mitteilungen ihrer Gruppen, keine vereinsweiten.
        var imVerein = await db.GehoertZumVereinAsync(userId, clubId, ct);
        if (!imVerein && !await db.IstGruppenMitgliedImVereinAsync(userId, clubId, ct)
            && !await TrainerGruppen(userId, clubId).AnyAsync(ct))
            return Result<IReadOnlyList<ClubAnnouncementDto>>.NotFound("Verein nicht gefunden.");

        // Gruppen, deren Mitteilungen die Person liest: als aktives Mitglied oder weil sie dort schreiben darf.
        var gruppenIds = (await db.GroupMembers
                .Where(m => m.UserId == userId && m.Status == GroupMemberStatus.Active)
                .Select(m => m.GroupId)
                .ToListAsync(ct))
            .Concat(await db.GruppenIdsDerTrainerin(userId).ToListAsync(ct))
            .Distinct().ToList();

        var grenze = DateTimeOffset.UtcNow.AddDays(-SichtbarTage);
        var liste = await db.ClubAnnouncements
            .Where(a => a.ClubId == clubId && a.CreatedAt >= grenze
                && ((imVerein && a.GroupId == null) || (a.GroupId != null && gruppenIds.Contains(a.GroupId.Value))))
            .Include(a => a.Group)
            .OrderByDescending(a => a.CreatedAt)
            .AsNoTracking().ToListAsync(ct);
        // Die Gruppe einer aufgelösten Gruppe ist weg (Filter) - ihre Mitteilungen auch.
        liste = liste.Where(a => a.GroupId is null || a.Group is not null).ToList();

        var darfAlles = await db.CanManageClubAsync(userId, clubId, ct);
        return Result<IReadOnlyList<ClubAnnouncementDto>>.Success(await ZuDtosAsync(liste, userId, darfAlles, ct));
    }

    public async Task<Result<AnnouncementTargetsDto>> GetTargetsAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.GehoertZumVereinAsync(userId, clubId, ct) && !await TrainerGruppen(userId, clubId).AnyAsync(ct))
            return Result<AnnouncementTargetsDto>.NotFound("Verein nicht gefunden.");

        var gruppen = await TrainerGruppen(userId, clubId)
            .OrderBy(g => g.Name)
            .Select(g => new AnnouncementGroupDto(g.Id, g.Name))
            .AsNoTracking().ToListAsync(ct);
        return Result<AnnouncementTargetsDto>.Success(
            new AnnouncementTargetsDto(await db.CanWriteClubAnnouncementsAsync(userId, clubId, ct), gruppen));
    }

    public async Task<Result<ClubAnnouncementDto>> CreateAsync(Guid userId, Guid clubId, SaveClubAnnouncementRequest request, CancellationToken ct = default, bool hinweise = true)
    {
        // Die Rechte zuerst: Wer nicht schreiben darf, erfährt auch nichts über die Eingabe.
        Group? gruppe = null;
        if (request.GroupId is { } gruppenId)
        {
            gruppe = await db.GetManageableGroupAsync(userId, gruppenId, ct);
            if (gruppe is null || gruppe.ClubId != clubId) return Result<ClubAnnouncementDto>.NotFound("Gruppe nicht gefunden.");
        }
        else if (!await db.CanWriteClubAnnouncementsAsync(userId, clubId, ct))
            return Result<ClubAnnouncementDto>.NotFound("Verein nicht gefunden.");

        var titel = request.Title?.Trim() ?? "";
        var text = request.Body?.Trim() ?? "";
        if (titel.Length == 0) return Result<ClubAnnouncementDto>.Failure("Bitte einen Titel angeben.");
        if (text.Length == 0) return Result<ClubAnnouncementDto>.Failure("Bitte einen Text angeben.");
        var zuLang = Textlaengen.ZuLang(titel, Textlaengen.MitteilungTitel, "Der Titel")
            ?? Textlaengen.ZuLang(text, Textlaengen.MitteilungText, "Der Text");
        if (zuLang is not null) return Result<ClubAnnouncementDto>.Failure(zuLang);

        var mitteilung = new ClubAnnouncement
        {
            ClubId = clubId, GroupId = gruppe?.Id, Title = titel, Body = text,
            IsImportant = request.IsImportant, CreatedByUserId = userId,
        };
        db.ClubAnnouncements.Add(mitteilung);
        await db.SaveChangesAsync(ct);

        if (hinweise) await HinweisAsync(mitteilung, gruppe, userId, ct);

        mitteilung.Group = gruppe;
        return Result<ClubAnnouncementDto>.Success((await ZuDtosAsync([mitteilung], userId, await db.CanManageClubAsync(userId, clubId, ct), ct))[0]);
    }

    public async Task<Result> DeleteAsync(Guid userId, Guid clubId, Guid id, CancellationToken ct = default)
    {
        var mitteilung = await db.ClubAnnouncements.FirstOrDefaultAsync(a => a.Id == id && a.ClubId == clubId, ct);
        // Ohne Vereinszugehörigkeit nur die Mitteilungen der eigenen Gruppen.
        if (mitteilung is null
            || (!await db.GehoertZumVereinAsync(userId, clubId, ct) && !await TrainerGruppen(userId, clubId).AnyAsync(g => g.Id == mitteilung.GroupId, ct))
            || (mitteilung.CreatedByUserId != userId && !await db.CanManageClubAsync(userId, clubId, ct)))
            return Result.NotFound("Mitteilung nicht gefunden.");
        mitteilung.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    // ---- Helfer ----

    private IQueryable<Group> TrainerGruppen(Guid userId, Guid clubId) =>
        db.Groups.Where(g => g.ClubId == clubId && db.GruppenIdsDerTrainerin(userId).Contains(g.Id));

    /// <summary>
    /// Sagt allen Lesenden Bescheid, nur nicht der schreibenden Person - mit Mail, wenn die Mitteilung wichtig ist.
    /// Die Meldung nennt Titel und Link, nicht den Text: weniger Inhalt in Glocke, Push und Mail.
    /// </summary>
    private async Task HinweisAsync(ClubAnnouncement mitteilung, Group? gruppe, Guid verfasserin, CancellationToken ct)
    {
        IQueryable<Guid> empfaenger;
        Meldung meldung;
        if (gruppe is null)
        {
            empfaenger = db.VereinsPersonenIds(mitteilung.ClubId);
            var verein = await db.Clubs.Where(c => c.Id == mitteilung.ClubId).Select(c => c.Name).FirstAsync(ct);
            meldung = Meldung.Von("Neue Mitteilung von {verein}: {titel}", ("verein", verein), ("titel", mitteilung.Title));
        }
        else
        {
            empfaenger = db.GroupMembers.Where(m => m.GroupId == gruppe.Id && m.Status == GroupMemberStatus.Active).Select(m => m.UserId)
                .Union(db.GruppenTrainerinnen().Where(p => p.GroupId == gruppe.Id).Select(p => p.UserId));
            meldung = Meldung.Von("Neue Mitteilung für {gruppe}: {titel}", ("gruppe", gruppe.Name), ("titel", mitteilung.Title));
        }
        foreach (var id in await empfaenger.Where(id => id != verfasserin).Distinct().ToListAsync(ct))
            await notifications.CreateAsync(id, meldung, $"/verein/mitteilungen?verein={mitteilung.ClubId}", ct, wichtig: mitteilung.IsImportant);
    }

    private async Task<IReadOnlyList<ClubAnnouncementDto>> ZuDtosAsync(IReadOnlyList<ClubAnnouncement> liste, Guid userId, bool darfAlles, CancellationToken ct)
    {
        var autorinnen = liste.Where(a => a.CreatedByUserId is not null).Select(a => a.CreatedByUserId!.Value).Distinct().ToList();
        IReadOnlyDictionary<Guid, UserLookupResult> namen = autorinnen.Count == 0 ? new Dictionary<Guid, UserLookupResult>() : await userLookup.FindByIdsAsync(autorinnen, ct);
        return liste.Select(a => new ClubAnnouncementDto(
            a.Id, a.Title, a.Body, a.IsImportant, a.CreatedAt, a.GroupId, a.Group?.Name,
            a.CreatedByUserId is { } v && namen.TryGetValue(v, out var n) ? $"{n.FirstName} {n.LastName}".Trim() : null,
            darfAlles || a.CreatedByUserId == userId)).ToList();
    }
}
