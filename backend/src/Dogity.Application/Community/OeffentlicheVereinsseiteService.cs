using System.Text.RegularExpressions;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

// Öffentliche Vereinsseite (OV1, Vorschau Vereinsleben). Öffentlich sind nur Zeiten, Orte, Titel und der Anmeldelink
// der Kurse - nie Namen von Personen (Mitglieder, Trainer:innen, Richter:innen), nie Notizen, Zu-/Absagen oder Zahlen.

/// <summary>Einstellungen für die Verwaltung (alle Gruppen, kommende Termine und Prüfungen mit ihrem Schalter).</summary>
public record OeffentlicheSeiteEinstellungenDto(
    bool Aktiv,
    string? Slug,
    string? Kontakt,
    IReadOnlyList<OeffentlichGruppeDto> Gruppen,
    IReadOnlyList<OeffentlichTerminDto> Termine,
    IReadOnlyList<OeffentlichPruefungDto> Pruefungen);

public record OeffentlichGruppeDto(Guid Id, string Name, bool MitAnmeldung, bool Oeffentlich);
public record OeffentlichTerminDto(Guid Id, string Titel, DateTimeOffset StartsAt, bool Oeffentlich);
public record OeffentlichPruefungDto(Guid Id, DateOnly Datum, string Ort, bool Oeffentlich);

public record SetOeffentlicheSeiteRequest(bool Aktiv, string? Slug, string? Kontakt);
public record SetOeffentlichRequest(bool Oeffentlich);

/// <summary>Das schmale, öffentliche Abbild: bewusst eigene Typen, keine Entitäten.</summary>
public record OeffentlicheVereinsseiteDto(
    string Name,
    string? Beschreibung,
    string? Kontakt,
    IReadOnlyList<OeffentlichesTrainingDto> Training,
    IReadOnlyList<OeffentlicherKursDto> Kurse,
    IReadOnlyList<OeffentlicherVereinsterminDto> Termine,
    IReadOnlyList<OeffentlicheVereinspruefungDto> Pruefungen);

public record OeffentlichesTrainingDto(string Gruppe, DateTimeOffset StartsAt, int DauerMinuten, string? Ort, bool Abgesagt);
public record OeffentlicherKursDto(string Name, string? Beschreibung, int? MaxAlterWochen, string AnmeldeCode, DateTimeOffset? NaechsterTermin);
public record OeffentlicherVereinsterminDto(string Titel, DateTimeOffset StartsAt, int DauerMinuten, string? Ort, bool Abgesagt);
public record OeffentlicheVereinspruefungDto(DateOnly Datum, TimeOnly? Beginn, string Ort, IReadOnlyList<string> Ordnungen, DateOnly? Meldeschluss, bool Abgesagt);

public interface IOeffentlicheVereinsseiteService
{
    Task<Result<OeffentlicheSeiteEinstellungenDto>> GetEinstellungenAsync(Guid callerId, Guid clubId, CancellationToken ct = default);
    Task<Result<OeffentlicheSeiteEinstellungenDto>> SetEinstellungenAsync(Guid callerId, Guid clubId, SetOeffentlicheSeiteRequest request, CancellationToken ct = default);
    Task<Result> SetGruppeAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default);
    Task<Result> SetTerminAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default);
    Task<Result> SetPruefungAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default);
    Task<Result<OeffentlicheVereinsseiteDto>> GetOeffentlichAsync(string slug, CancellationToken ct = default);
}

public partial class OeffentlicheVereinsseiteService(IApplicationDbContext db, TimeProvider time) : IOeffentlicheVereinsseiteService
{
    /// <summary>Wie weit die Trainingszeiten vorausgezeigt werden.</summary>
    public const int TrainingWochen = 4;

    /// <summary>Adressen, die für die App selbst gebraucht werden oder verwechselbar wären.</summary>
    private static readonly HashSet<string> Reserviert = new(StringComparer.Ordinal)
    {
        "admin", "api", "app", "dogity", "einbetten", "vereine", "verein", "www", "test", "demo", "login", "anmeldung",
        "impressum", "datenschutz", "hilfe", "support", "neu", "new",
    };

    [GeneratedRegex("^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$")]
    private static partial Regex SlugMuster();

    /// <summary>Meldung, wenn die Adresse nicht gültig ist (a-z, 0-9, Bindestrich, 3-60 Zeichen, nicht reserviert) - sonst null.</summary>
    public static string? SlugFehler(string slug) =>
        !SlugMuster().IsMatch(slug) || slug.Contains("--")
            ? "Die Adresse darf nur aus Kleinbuchstaben, Ziffern und einzelnen Bindestrichen bestehen (3 bis 60 Zeichen)."
            : Reserviert.Contains(slug) ? "Diese Adresse ist nicht erlaubt." : null;

    public async Task<Result<OeffentlicheSeiteEinstellungenDto>> GetEinstellungenAsync(Guid callerId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct))
            return Result<OeffentlicheSeiteEinstellungenDto>.NotFound("Verein nicht gefunden.");
        var verein = await db.Clubs.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clubId, ct);
        if (verein is null) return Result<OeffentlicheSeiteEinstellungenDto>.NotFound("Verein nicht gefunden.");

        var jetzt = time.GetUtcNow();
        var heute = Vereinszeit.Tag(jetzt);
        var gruppen = await db.Groups.AsNoTracking().Where(g => g.ClubId == clubId).OrderBy(g => g.Name)
            .Select(g => new OeffentlichGruppeDto(g.Id, g.Name, g.RegistrationCode != null && g.RegistrationCode != "", g.Oeffentlich)).ToListAsync(ct);
        var termine = await db.ClubEvents.AsNoTracking().Where(e => e.ClubId == clubId && e.StartsAt >= jetzt).OrderBy(e => e.StartsAt)
            .Select(e => new OeffentlichTerminDto(e.Id, e.Title, e.StartsAt, e.Oeffentlich)).ToListAsync(ct);
        var pruefungen = await db.ClubExams.AsNoTracking().Where(e => e.ClubId == clubId && e.Date >= heute).OrderBy(e => e.Date)
            .Select(e => new OeffentlichPruefungDto(e.Id, e.Date, e.Location, e.Oeffentlich)).ToListAsync(ct);

        return Result<OeffentlicheSeiteEinstellungenDto>.Success(
            new OeffentlicheSeiteEinstellungenDto(verein.OeffentlichAktiv, verein.OeffentlichSlug, verein.OeffentlichKontakt, gruppen, termine, pruefungen));
    }

    public async Task<Result<OeffentlicheSeiteEinstellungenDto>> SetEinstellungenAsync(
        Guid callerId, Guid clubId, SetOeffentlicheSeiteRequest request, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct))
            return Result<OeffentlicheSeiteEinstellungenDto>.NotFound("Verein nicht gefunden.");
        var verein = await db.Clubs.FirstOrDefaultAsync(c => c.Id == clubId, ct);
        if (verein is null) return Result<OeffentlicheSeiteEinstellungenDto>.NotFound("Verein nicht gefunden.");

        var fehler = Textlaengen.ZuLang(request.Kontakt, Textlaengen.OeffentlichKontakt, "Der Kontakt");
        if (fehler is not null) return Result<OeffentlicheSeiteEinstellungenDto>.Failure(fehler);

        var slug = Texte.NullIfBlank(request.Slug)?.ToLowerInvariant();
        if (slug is not null)
        {
            var slugFehler = SlugFehler(slug);
            if (slugFehler is not null) return Result<OeffentlicheSeiteEinstellungenDto>.Failure(slugFehler);
            // Auch gelöschte Vereine halten ihre Adresse (der Index gilt für alle Zeilen).
            if (await db.Clubs.IgnoreQueryFilters().AnyAsync(c => c.OeffentlichSlug == slug && c.Id != clubId, ct))
                return Result<OeffentlicheSeiteEinstellungenDto>.Failure("Diese Adresse ist schon vergeben.");
        }
        if (request.Aktiv && slug is null)
            return Result<OeffentlicheSeiteEinstellungenDto>.Failure("Bitte zuerst eine Adresse für die Seite festlegen.");

        verein.OeffentlichAktiv = request.Aktiv;
        verein.OeffentlichSlug = slug;
        verein.OeffentlichKontakt = Texte.NullIfBlank(request.Kontakt);
        await db.SaveChangesAsync(ct);
        return await GetEinstellungenAsync(callerId, clubId, ct);
    }

    public async Task<Result> SetGruppeAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct)) return Result.NotFound("Verein nicht gefunden.");
        var x = await db.Groups.FirstOrDefaultAsync(g => g.Id == id && g.ClubId == clubId, ct);
        if (x is null) return Result.NotFound("Gruppe nicht gefunden.");
        x.Oeffentlich = oeffentlich;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> SetTerminAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct)) return Result.NotFound("Verein nicht gefunden.");
        var x = await db.ClubEvents.FirstOrDefaultAsync(e => e.Id == id && e.ClubId == clubId, ct);
        if (x is null) return Result.NotFound("Termin nicht gefunden.");
        x.Oeffentlich = oeffentlich;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> SetPruefungAsync(Guid callerId, Guid clubId, Guid id, bool oeffentlich, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(callerId, clubId, ct)) return Result.NotFound("Verein nicht gefunden.");
        var x = await db.ClubExams.FirstOrDefaultAsync(e => e.Id == id && e.ClubId == clubId, ct);
        if (x is null) return Result.NotFound("Prüfung nicht gefunden.");
        x.Oeffentlich = oeffentlich;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<OeffentlicheVereinsseiteDto>> GetOeffentlichAsync(string slug, CancellationToken ct = default)
    {
        slug = slug.Trim().ToLowerInvariant();
        var verein = await db.Clubs.AsNoTracking()
            .FirstOrDefaultAsync(c => c.OeffentlichSlug == slug && c.OeffentlichAktiv && c.GuestUntil == null, ct);
        if (verein is null) return Result<OeffentlicheVereinsseiteDto>.NotFound("Diese Seite ist nicht (mehr) öffentlich.");

        var jetzt = time.GetUtcNow();
        var heute = Vereinszeit.Tag(jetzt);
        var bis = jetzt.AddDays(7 * TrainingWochen);
        var gruppen = db.Groups.Where(g => g.ClubId == verein.Id && g.Oeffentlich);

        var training = await db.GroupTrainingSessions.AsNoTracking()
            .Where(s => s.ClubId == verein.Id && s.StartsAt >= jetzt && s.StartsAt <= bis && gruppen.Any(g => g.Id == s.GroupId))
            .OrderBy(s => s.StartsAt)
            .Select(s => new OeffentlichesTrainingDto(s.Group!.Name, s.StartsAt, s.DurationMinutes, s.Location, s.Status == GroupTrainingSessionStatus.Cancelled))
            .ToListAsync(ct);

        var kursGruppen = await gruppen.AsNoTracking()
            .Where(g => g.RegistrationCode != null && g.RegistrationCode != "")
            .OrderBy(g => g.Name)
            .Select(g => new { g.Id, g.Name, g.Description, g.MaxAgeWeeks, Code = g.RegistrationCode! })
            .ToListAsync(ct);
        var kurse = kursGruppen.Select(g => new OeffentlicherKursDto(g.Name, g.Description, g.MaxAgeWeeks, g.Code,
            training.Where(t => !t.Abgesagt && t.Gruppe == g.Name).Select(t => (DateTimeOffset?)t.StartsAt).FirstOrDefault())).ToList();

        var termine = await db.ClubEvents.AsNoTracking()
            .Where(e => e.ClubId == verein.Id && e.Oeffentlich && e.StartsAt >= jetzt)
            .OrderBy(e => e.StartsAt)
            .Select(e => new OeffentlicherVereinsterminDto(e.Title, e.StartsAt, e.DurationMinutes, e.Location, e.Status == GroupTrainingSessionStatus.Cancelled))
            .ToListAsync(ct);

        var pruefungen = await db.ClubExams.AsNoTracking()
            .Where(e => e.ClubId == verein.Id && e.Oeffentlich && e.Date >= heute)
            .OrderBy(e => e.Date).ThenBy(e => e.StartTime)
            .Select(e => new OeffentlicheVereinspruefungDto(e.Date, e.StartTime, e.Location,
                e.Regulations.Select(r => r.Regulation!.Name).OrderBy(n => n).ToList(),
                e.RegistrationDeadline, e.Status == ClubExamStatus.Cancelled))
            .ToListAsync(ct);

        return Result<OeffentlicheVereinsseiteDto>.Success(
            new OeffentlicheVereinsseiteDto(verein.Name, verein.Description, verein.OeffentlichKontakt, training, kurse, termine, pruefungen));
    }
}
