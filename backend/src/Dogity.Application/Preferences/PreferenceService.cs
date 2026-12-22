using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Reminders;
using Dogity.Domain.Preferences;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Preferences;

/// <inheritdoc />
public class PreferenceService(IApplicationDbContext db) : IPreferenceService
{
    /// <summary>Erlaubter Bereich der Schrittlänge in Zentimetern (Spiegel: frontend/src/lib/schritte.ts).</summary>
    public const int SchrittlaengeMinCm = 40;
    public const int SchrittlaengeMaxCm = 120;

    public async Task<Result<UserPreferenceDto>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var eintrag = await db.UserPreferences
            .AsNoTracking()
            .Include(p => p.DisabledModules)
            .Include(p => p.Sports)
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);

        // Ohne Zeile gilt die Vorgabe: alles an, keine Einschränkung. Es wird
        // bewusst NICHTS angelegt - wer nie etwas eingestellt hat, braucht
        // auch keine Zeile in der Datenbank.
        return Result<UserPreferenceDto>.Success(eintrag is null
            ? new UserPreferenceDto(null, null, [], [], null)
            : new UserPreferenceDto(
                eintrag.Locale,
                eintrag.Country,
                eintrag.DisabledModules.Select(m => m.ModuleKey).ToList(),
                eintrag.Sports.Select(s => s.SportId).ToList(),
                eintrag.FontScale,
                eintrag.EmailNotifications,
                eintrag.ReminderSessions,
                eintrag.ReminderTracks,
                eintrag.ReminderTrainerSummary,
                eintrag.TrainerSummaryDays,
                eintrag.TrainerSummaryHour,
                eintrag.ReminderHealth,
                eintrag.StepLengthCm,
                eintrag.ReminderTrainingNotes,
                eintrag.ColorSafe,
                eintrag.TimeZone,
                Leiste.Lesen(eintrag.BottomNavItems),
                eintrag.ReminderTrainingDays,
                eintrag.ReminderWeeklyReview));
    }

    public async Task<Result> UpdateBottomNavAsync(Guid userId, UpdateBottomNavRequest request, CancellationToken ct = default)
    {
        IReadOnlyList<string>? gewaehlt = null;
        if (request.Items is not null)
        {
            // Anders als bei den Modulen wird Unbekanntes abgelehnt: Die Liste ist fest und gehört zu dieser Fassung.
            if (request.Items.Any(k => !Leiste.Waehlbar.Contains(k)))
                return Result.Failure("Unbekannter Eintrag der Leiste.");
            gewaehlt = Leiste.Waehlbar.Where(request.Items.Contains).ToList();
            if (gewaehlt.Count > Leiste.MaxWaehlbar)
                return Result.Failure("Die Leiste hat höchstens sechs Einträge.");
        }

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.BottomNavItems = Leiste.Speichern(gewaehlt);
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateModulesAsync(Guid userId, UpdateModulesRequest request, CancellationToken ct = default)
    {
        var eintrag = await LadenOderAnlegenAsync(userId, ct);

        // Unbekannte Schlüssel still verwerfen statt den ganzen Aufruf
        // abzulehnen: Ein älterer Client, der ein inzwischen entferntes Modul
        // mitschickt, soll nicht scheitern.
        var gewuenscht = request.DisabledModules
            .Where(k => Modules.Bekannt.Contains(k))
            .Distinct()
            .ToHashSet();

        db.UserDisabledModules.RemoveRange(
            eintrag.DisabledModules.Where(m => !gewuenscht.Contains(m.ModuleKey)));

        // Ausdrücklich über das DbSet anlegen, nicht nur an die Navigationsliste
        // hängen: Die Id wird im Client vergeben (siehe Entity), und an einem
        // bereits gespeicherten Elternobjekt hält EF ein Kind mit gesetzter Id
        // für vorhanden - es erzeugte ein UPDATE statt eines INSERT, das dann
        // null Zeilen traf und mit einem Nebenläufigkeitsfehler abbrach.
        foreach (var schluessel in gewuenscht.Where(k => eintrag.DisabledModules.All(m => m.ModuleKey != k)))
            db.UserDisabledModules.Add(new UserDisabledModule { UserPreferenceId = eintrag.Id, ModuleKey = schluessel });

        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateSportsAsync(Guid userId, UpdateSportsRequest request, CancellationToken ct = default)
    {
        var gueltig = await GueltigeSportartenAsync(userId, request.SportIds, ct);
        var eintrag = await LadenOderAnlegenAsync(userId, ct);

        db.UserSportSelections.RemoveRange(eintrag.Sports.Where(s => !gueltig.Contains(s.SportId)));
        // Ausdrücklich über das DbSet - siehe UpdateModulesAsync.
        foreach (var id in gueltig.Where(id => eintrag.Sports.All(s => s.SportId != id)))
            db.UserSportSelections.Add(new UserSportSelection { UserPreferenceId = eintrag.Id, SportId = id });

        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateLocaleAsync(Guid userId, UpdateLocaleRequest request, CancellationToken ct = default)
    {
        var sprache = request.Locale?.Trim();
        if (sprache is { Length: > 10 }) return Result.Failure("Sprachkürzel ist zu lang.");

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.Locale = string.IsNullOrWhiteSpace(sprache) ? null : sprache;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<string?> SetRegistrationLocaleAsync(Guid userId, string? locale, CancellationToken ct = default)
    {
        var sprache = Sprachen.Normalisiere(locale);
        if (sprache is null) return null;

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.Locale = sprache;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return sprache;
    }

    public async Task<Result> UpdateCountryAsync(Guid userId, UpdateCountryRequest request, CancellationToken ct = default)
    {
        var land = request.Country?.Trim().ToUpperInvariant();

        // Leer = zurück auf die Vorgabe. Ein unbekanntes Kürzel dagegen wird
        // abgelehnt und nicht stillschweigend verworfen: Wer ein Land wählt,
        // das es in der Liste nicht gibt, bekäme sonst einen leeren Katalog
        // und keine Erklärung dafür.
        if (!string.IsNullOrEmpty(land))
        {
            if (land.Length != 2)
                return Result.Failure("Länderkürzel muss zwei Buchstaben haben (ISO 3166-1 alpha-2).");
            if (!await db.Countries.AnyAsync(c => c.Code == land, ct))
                return Result.Failure("Dieses Land steht nicht zur Auswahl.");
        }

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.Country = string.IsNullOrEmpty(land) ? null : land;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateFontScaleAsync(Guid userId, UpdateFontScaleRequest request, CancellationToken ct = default)
    {
        var stufe = request.FontScale?.Trim();

        // Leer = zurück auf die Vorgabe. Eine unbekannte Stufe wird abgelehnt
        // und nicht still verworfen: Sie käme sonst als "gespeichert" zurück,
        // die Oberfläche bliebe aber unverändert - und niemand wüsste warum.
        if (!string.IsNullOrEmpty(stufe) && !FontScales.Alle.Contains(stufe))
            return Result.Failure("Diese Schriftgröße steht nicht zur Auswahl.");

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.FontScale = string.IsNullOrEmpty(stufe) ? null : stufe;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateEmailNotificationsAsync(Guid userId, UpdateEmailNotificationsRequest request, CancellationToken ct = default)
    {
        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.EmailNotifications = request.Enabled;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateColorSafeAsync(Guid userId, UpdateColorSafeRequest request, CancellationToken ct = default)
    {
        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.ColorSafe = request.Enabled;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateTimeZoneAsync(Guid userId, UpdateTimeZoneRequest request, CancellationToken ct = default)
    {
        var zone = request.TimeZone?.Trim();

        // Abgelehnt statt still verworfen: Eine unbekannte Kennung ließe "heute" und die Ruhezeiten
        // unbemerkt in der Vereinszeit rechnen. Auch keine Sonderzeichen: Die Kennung landet in der Datenbank.
        if (!string.IsNullOrEmpty(zone))
        {
            if (zone.Length > Ortszeit.ZoneMaxLaenge) return Result.Failure("Die Zeitzone ist zu lang.");
            if (!Ortszeit.Bekannt(zone)) return Result.Failure("Diese Zeitzone ist unbekannt.");
        }

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.TimeZone = string.IsNullOrEmpty(zone) ? null : zone;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateStepLengthAsync(Guid userId, UpdateStepLengthRequest request, CancellationToken ct = default)
    {
        // Abgelehnt statt zurechtgebogen: Eine Schrittlänge außerhalb des Bereichs wäre ein Tippfehler,
        // und die umgerechnete Fährtenlänge stimmte still nicht.
        if (request.StepLengthCm is { } cm && (cm < SchrittlaengeMinCm || cm > SchrittlaengeMaxCm))
            return Result.Failure("Die Schrittlänge muss zwischen 40 und 120 cm liegen.");

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.StepLengthCm = request.StepLengthCm;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> UpdateRemindersAsync(Guid userId, UpdateRemindersRequest request, CancellationToken ct = default)
    {
        // Abgelehnt statt zurechtgebogen: Eine Maske ohne Tag hieße "nie", und das ist der Schalter.
        // Die Stunde außerhalb von 8 bis 21 läge in der Ruhezeit - dort wird nichts versendet.
        if (!Reminders.Erinnerungsregeln.GueltigeTage(request.TrainerSummaryDays))
            return Result.Failure("Wähle mindestens einen Wochentag.");
        if (!Reminders.Erinnerungsregeln.GueltigeStunde(request.TrainerSummaryHour))
            return Result.Failure("Die Uhrzeit muss zwischen 8 und 21 Uhr liegen.");

        var eintrag = await LadenOderAnlegenAsync(userId, ct);
        eintrag.ReminderSessions = request.Sessions;
        eintrag.ReminderTracks = request.Tracks;
        eintrag.ReminderTrainerSummary = request.TrainerSummary;
        if (request.Health is { } gesundheit) eintrag.ReminderHealth = gesundheit;
        if (request.TrainingNotes is { } merkzettel) eintrag.ReminderTrainingNotes = merkzettel;
        if (request.TrainingDays is { } trainingstage) eintrag.ReminderTrainingDays = trainingstage;
        if (request.WeeklyReview is { } rueckblick) eintrag.ReminderWeeklyReview = rueckblick;
        eintrag.TrainerSummaryDays = request.TrainerSummaryDays;
        eintrag.TrainerSummaryHour = request.TrainerSummaryHour;
        eintrag.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<Guid>>> GetEffectiveDogSportsAsync(Guid userId, Guid dogId, CancellationToken ct = default)
    {
        if (!await db.HasDogAccessAsync(userId, dogId, ct))
            return Result<IReadOnlyList<Guid>>.NotFound("Hund nicht gefunden.");

        var hund = await db.Dogs
            .AsNoTracking()
            .Where(d => d.Id == dogId)
            .Select(d => new { d.UsesOwnSports })
            .FirstOrDefaultAsync(ct);

        if (hund is null) return Result<IReadOnlyList<Guid>>.NotFound("Hund nicht gefunden.");

        // Die Vererbungsregel steht in Sportwahl (auch der Erinnerungsdienst nutzt sie);
        // das Frontend baut sie nicht nach, es bekommt das Ergebnis.
        var wirksame = await Sportwahl.LadenAsync(db, [userId], hund.UsesOwnSports ? [dogId] : [], ct);
        return Result<IReadOnlyList<Guid>>.Success(wirksame(userId, dogId, hund.UsesOwnSports));
    }

    public async Task<Result<IReadOnlyDictionary<Guid, IReadOnlyList<Guid>>>> GetEffectiveSportsForDogsAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, CancellationToken ct = default)
    {
        var hunde = await db.Dogs
            .AsNoTracking()
            .Where(d => dogIds.Contains(d.Id) && db.ZugaenglicheHundeIds(userId).Contains(d.Id))
            .Select(d => new { d.Id, d.UsesOwnSports })
            .ToListAsync(ct);

        var wirksame = await Sportwahl.LadenAsync(db, [userId], hunde.Where(h => h.UsesOwnSports).Select(h => h.Id).ToList(), ct);
        return Result<IReadOnlyDictionary<Guid, IReadOnlyList<Guid>>>.Success(
            hunde.ToDictionary(h => h.Id, h => wirksame(userId, h.Id, h.UsesOwnSports)));
    }

    public async Task<Result> UpdateDogSportsAsync(Guid userId, Guid dogId, UpdateDogSportsRequest request, CancellationToken ct = default)
    {
        // Ändern darf nur, wer den Hund besitzt - ein zugewiesener Trainer
        // sieht ihn zwar, verwaltet ihn aber nicht (wie bei DogService).
        var istBesitzer = await db.IstBesitzerAsync(userId, dogId, ct);
        if (!istBesitzer) return Result.NotFound("Hund nicht gefunden.");

        var hund = await db.Dogs.FirstOrDefaultAsync(d => d.Id == dogId, ct);
        if (hund is null) return Result.NotFound("Hund nicht gefunden.");

        var gueltig = await GueltigeSportartenAsync(userId, request.SportIds, ct);
        var vorhanden = await db.DogSportSelections.Where(s => s.DogId == dogId).ToListAsync(ct);

        db.DogSportSelections.RemoveRange(vorhanden.Where(s => !gueltig.Contains(s.SportId)));
        foreach (var id in gueltig.Where(id => vorhanden.All(s => s.SportId != id)))
            db.DogSportSelections.Add(new DogSportSelection { DogId = dogId, SportId = id });

        hund.UsesOwnSports = request.UsesOwnSports;
        hund.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    private async Task<UserPreference> LadenOderAnlegenAsync(Guid userId, CancellationToken ct)
    {
        var eintrag = await db.UserPreferences
            .Include(p => p.DisabledModules)
            .Include(p => p.Sports)
            .FirstOrDefaultAsync(p => p.UserId == userId, ct);

        if (eintrag is not null) return eintrag;

        eintrag = new UserPreference { UserId = userId };
        db.UserPreferences.Add(eintrag);
        return eintrag;
    }

    /// <summary>
    /// Filtert auf Sportarten, die es gibt und die der Nutzer sehen darf.
    ///
    /// Ohne diese Prüfung ließe sich über die Einstellung ermitteln, welche
    /// vereinseigenen Sportarten fremde Vereine führen: Wer eine geratene Id
    /// speichert und sie zurückbekommt, weiß, dass es sie gibt.
    /// </summary>
    private async Task<HashSet<Guid>> GueltigeSportartenAsync(Guid userId, IReadOnlyList<Guid> gewuenscht, CancellationToken ct)
    {
        if (gewuenscht.Count == 0) return [];

        var sichtbareVereine = await db.GetVisibleClubIdsAsync(userId, ct);
        var ids = gewuenscht.Distinct().ToList();

        return (await db.Sports
            .Where(s => ids.Contains(s.Id))
            .Where(s => s.ClubId == null || sichtbareVereine.Contains(s.ClubId.Value))
            .Select(s => s.Id)
            .ToListAsync(ct))
            .ToHashSet();
    }
}
