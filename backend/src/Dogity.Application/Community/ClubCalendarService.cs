using System.Data.Common;
using System.Globalization;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Community;

/// <summary>
/// Der Vereinskalender (Dogity 2.0 "Vereinsleben"): Gruppentermine, Vereinstermine, Prüfungstage und
/// Arbeitseinsätze in einer Liste - und die Pflege der vereinsweiten Termine.
///
/// Sichtbarkeit: Jede Person des Vereins sieht Eckdaten von Prüfungstagen und Arbeitseinsätzen und die
/// Vereinstermine; Gruppentermine nur die eigener Gruppen (dieselbe Abfrage wie die Startseite bzw. die
/// Trainer-Terminliste). Wer nicht zum Verein gehört, bekommt 404. Vereinstermine pflegt nur die Verwaltung,
/// zu- oder absagen kann jedes Mitglied; die Zahlen dazu sieht nur die Verwaltung.
/// </summary>
public class ClubCalendarService(IApplicationDbContext db, IGroupTrainingScheduleService gruppentermine, INotificationService notifications, Vorschau vorschau) : IClubCalendarService
{
    /// <summary>Längster abfragbarer Zeitraum in Tagen (gut ein halbes Jahr).</summary>
    public const int MaxTage = 190;

    /// <summary>Vorgabe, wenn kein Ende angegeben ist.</summary>
    public const int VorgabeTage = 183;

    /// <summary>So weit im Voraus darf ein Vereinstermin liegen.</summary>
    public const int MaxTageVoraus = 730;

    public async Task<Result<IReadOnlyList<ClubCalendarEntryDto>>> GetAsync(Guid userId, Guid clubId, DateOnly? from, DateOnly? to, CancellationToken ct = default)
    {
        if (!await db.GehoertZumVereinAsync(userId, clubId, ct))
            return Result<IReadOnlyList<ClubCalendarEntryDto>>.NotFound("Verein nicht gefunden.");

        var von = from ?? Vereinszeit.Heute();
        var bis = to ?? von.AddDays(VorgabeTage);
        if (bis < von || bis.DayNumber - von.DayNumber > MaxTage)
            return Result<IReadOnlyList<ClubCalendarEntryDto>>.Failure($"Der Zeitraum darf höchstens {MaxTage} Tage umfassen.");

        var vonTs = Vereinszeit.TagesBeginn(von);
        var bisTs = Vereinszeit.TagesBeginn(bis.AddDays(1));
        var eintraege = new List<ClubCalendarEntryDto>();

        // Gruppentermine: die eigenen Gruppen als Mitglied und - wer Trainer:in ist - die der Terminliste.
        // Zu- oder absagen kann nur, wer in der Gruppe Mitglied ist; wer sie nur leitet, sieht den Termin ohne Knöpfe.
        var gruppen = new Dictionary<Guid, GroupTrainingSessionDto>();
        var alsMitglied = new HashSet<Guid>();
        foreach (var s in (await gruppentermine.GetMemberScheduleAsync(userId, von, ct)).Value ?? [])
        {
            gruppen[s.Id] = s;
            alsMitglied.Add(s.Id);
        }
        var alsTrainerin = await gruppentermine.GetClubScheduleAsync(userId, clubId, von, bis, null, null, false, ct);
        foreach (var s in alsTrainerin.Value ?? [])
            gruppen[s.Id] = s;
        eintraege.AddRange(gruppen.Values
            .Where(s => s.ClubId == clubId && s.StartsAt >= vonTs && s.StartsAt < bisTs)
            .Select(s => new ClubCalendarEntryDto(
                KalenderArt.Gruppentermin, s.Id, s.GroupName, Vereinszeit.Tag(s.StartsAt), s.StartsAt, s.DurationMinutes, false,
                s.Location, s.Notes, s.Status == GroupTrainingSessionStatus.Cancelled,
                GroupId: s.GroupId, GroupName: s.GroupName, MyResponse: s.MyResponse, KannAntworten: alsMitglied.Contains(s.Id))));

        // Vereinstermine; die Zahlen nur für die Verwaltung.
        var verwaltung = await db.CanManageClubEventsAsync(userId, clubId, ct);
        var termine = await db.ClubEvents
            .Where(e => e.ClubId == clubId && e.StartsAt >= vonTs && e.StartsAt < bisTs)
            .AsNoTracking().ToListAsync(ct);
        var terminIds = termine.Select(e => e.Id).ToList();
        var antworten = terminIds.Count == 0
            ? []
            : await db.ClubEventResponses
                .Where(r => terminIds.Contains(r.ClubEventId))
                .Select(r => new { r.ClubEventId, r.UserId, r.IsAttending })
                .AsNoTracking().ToListAsync(ct);
        eintraege.AddRange(termine.Select(e => ZuEintrag(e, userId,
            antworten.Where(r => r.ClubEventId == e.Id).Select(r => (r.UserId, r.IsAttending)).ToList(), verwaltung)));

        // Prüfungstage und Arbeitseinsätze: nur Eckdaten (Datum ist ein Kalendertag in Vereinszeit).
        var pruefungen = await db.ClubExams
            .Where(e => e.ClubId == clubId && e.Date >= von && e.Date <= bis)
            .AsNoTracking().ToListAsync(ct);
        var ordnungen = await db.OrdnungenJePruefungAsync(pruefungen.Select(p => p.Id).ToList(), ct);
        eintraege.AddRange(pruefungen.Select(p => new ClubCalendarEntryDto(
            KalenderArt.Pruefung, p.Id, null, p.Date,
            p.StartTime is { } uhr ? Vereinszeit.Zeitpunkt(p.Date, uhr) : null, null, p.StartTime is null,
            p.Location, null, p.Status == ClubExamStatus.Cancelled,
            Ordnungen: ordnungen.GetValueOrDefault(p.Id) ?? [], Meldeschluss: p.RegistrationDeadline)));

        var einsaetze = await db.ClubWorkEvents
            .Where(e => e.ClubId == clubId && e.Date >= von && e.Date <= bis)
            .AsNoTracking().ToListAsync(ct);
        // Mit Vorschau Vereinsleben tragen sie die Zusagen (die Zahlen sieht jede Person des Vereins, Namen nur die Verwaltung im Einsatz selbst).
        var einsatzIds = einsaetze.Select(e => e.Id).ToList();
        var zusagen = !vorschau.Vereinsleben || einsatzIds.Count == 0
            ? []
            : await db.ClubWorkSignups
                .Where(s => einsatzIds.Contains(s.ClubWorkEventId))
                .Select(s => new { s.ClubWorkEventId, s.UserId, s.IsComing })
                .AsNoTracking().ToListAsync(ct);
        var heute = Vereinszeit.Heute();
        eintraege.AddRange(einsaetze.Select(e => ClubWorkService.ZuKalenderEintrag(e, userId,
            vorschau.Vereinsleben ? zusagen.Where(s => s.ClubWorkEventId == e.Id).Select(s => (s.UserId, s.IsComing)).ToList() : null,
            heute)));

        // Nach Tag, dann Uhrzeit (ganztägige vor Terminen mit Uhrzeit), dann Titel.
        IReadOnlyList<ClubCalendarEntryDto> liste = eintraege
            .OrderBy(e => e.Date).ThenBy(e => e.StartsAt ?? DateTimeOffset.MinValue).ThenBy(e => e.Titel, StringComparer.CurrentCultureIgnoreCase)
            .ToList();
        return Result<IReadOnlyList<ClubCalendarEntryDto>>.Success(liste);
    }

    public async Task<Result<ClubCalendarEntryDto>> CreateEventAsync(Guid userId, Guid clubId, SaveClubEventRequest request, CancellationToken ct = default, bool hinweise = true)
    {
        if (!await db.CanManageClubEventsAsync(userId, clubId, ct))
            return Result<ClubCalendarEntryDto>.NotFound("Verein nicht gefunden.");
        var fehler = Pruefe(request, pruefeBeginn: true);
        if (fehler is not null) return Result<ClubCalendarEntryDto>.Failure(fehler);

        var termin = new ClubEvent { ClubId = clubId, CreatedByUserId = userId };
        Uebernimm(termin, request);
        db.ClubEvents.Add(termin);
        await db.SaveChangesAsync(ct);
        if (hinweise && vorschau.Vereinsleben)
            await HinweisAsync(clubId, termin.Id, userId, Meldung.Von("Neuer Vereinstermin: {titel} am {datum} um {zeit}.",
                ("titel", termin.Title), ("datum", Vereinszeit.Tag(termin.StartsAt)), ("zeit", Uhr(termin.StartsAt))), ct);
        return Result<ClubCalendarEntryDto>.Success(await LadeAsync(termin.Id, userId, ct));
    }

    public async Task<Result<ClubCalendarEntryDto>> UpdateEventAsync(Guid userId, Guid clubId, Guid eventId, SaveClubEventRequest request, CancellationToken ct = default)
    {
        var termin = await VerwaltbarAsync(userId, clubId, eventId, ct);
        if (termin is null) return Result<ClubCalendarEntryDto>.NotFound("Termin nicht gefunden.");
        // Ein schon früher liegender Termin bleibt änderbar (Ort, Notiz), solange der Beginn nicht verschoben wird.
        var fehler = Pruefe(request, pruefeBeginn: request.StartsAt != termin.StartsAt);
        if (fehler is not null) return Result<ClubCalendarEntryDto>.Failure(fehler);

        var altBeginn = termin.StartsAt;
        var altOrt = termin.Location;
        Uebernimm(termin, request);
        termin.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        // Nur Beginn oder Ort sind für die Vereinsleute eine Nachricht wert (Titel, Dauer, Notiz nicht).
        var beginnNeu = termin.StartsAt != altBeginn;
        if (vorschau.Vereinsleben && termin.Status == GroupTrainingSessionStatus.Planned
            && (beginnNeu || termin.Location != altOrt)
            && (altBeginn > DateTimeOffset.UtcNow || termin.StartsAt > DateTimeOffset.UtcNow))
        {
            var datum = Vereinszeit.Tag(termin.StartsAt);
            // Ohne Ort gibt es keinen Ort zu nennen: eigener Satz statt eines leeren Platzhalters.
            var meldung = beginnNeu
                ? Meldung.Von("Verschoben: {titel} ist jetzt am {datum} um {zeit}.", ("titel", termin.Title), ("datum", datum), ("zeit", Uhr(termin.StartsAt)))
                : termin.Location is null
                    ? Meldung.Von("Für {titel} am {datum} ist kein Ort mehr eingetragen.", ("titel", termin.Title), ("datum", datum))
                    : Meldung.Von("Neuer Ort für {titel} am {datum}: {ort}.", ("titel", termin.Title), ("datum", datum), ("ort", termin.Location));
            await HinweisAsync(clubId, termin.Id, userId, meldung, ct, ohneAbsager: true);
        }
        return Result<ClubCalendarEntryDto>.Success(await LadeAsync(termin.Id, userId, ct));
    }

    public async Task<Result> CancelEventAsync(Guid userId, Guid clubId, Guid eventId, CancellationToken ct = default)
    {
        var termin = await VerwaltbarAsync(userId, clubId, eventId, ct);
        if (termin is null) return Result.NotFound("Termin nicht gefunden.");
        // Schon abgesagt: nichts mehr zu tun - und keine zweite Nachricht.
        if (termin.Status == GroupTrainingSessionStatus.Cancelled) return Result.Success();

        var jetzt = DateTimeOffset.UtcNow;
        termin.Status = GroupTrainingSessionStatus.Cancelled;
        termin.UpdatedAt = jetzt;
        await db.SaveChangesAsync(ct);

        await HinweisAusfallAsync(termin, userId, ct);
        return Result.Success();
    }

    public async Task<Result> DeleteEventAsync(Guid userId, Guid clubId, Guid eventId, CancellationToken ct = default)
    {
        var termin = await VerwaltbarAsync(userId, clubId, eventId, ct);
        if (termin is null) return Result.NotFound("Termin nicht gefunden.");
        // Wie bei der Absage - vor dem Löschen, danach blendet der Filter die Zu- und Absagen aus.
        if (termin.Status == GroupTrainingSessionStatus.Planned)
            await HinweisAusfallAsync(termin, userId, ct);
        termin.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<ClubCalendarEntryDto>> RespondAsync(Guid userId, Guid clubId, Guid eventId, bool attending, CancellationToken ct = default)
    {
        var termin = await db.ClubEvents.FirstOrDefaultAsync(e => e.Id == eventId && e.ClubId == clubId, ct);
        if (termin is null || !await db.GehoertZumVereinAsync(userId, clubId, ct))
            return Result<ClubCalendarEntryDto>.NotFound("Termin nicht gefunden.");

        if (termin.Status != GroupTrainingSessionStatus.Planned)
            return Result<ClubCalendarEntryDto>.Failure("Dieser Termin ist abgesagt.");
        var jetzt = DateTimeOffset.UtcNow;
        if (termin.StartsAt <= jetzt)
            return Result<ClubCalendarEntryDto>.Failure("Der Termin hat schon begonnen.");

        // Auch entfernte Zeilen ansehen (Soft-Delete + eindeutiger Index), sonst gäbe es ein Duplikat bzw. einen 500er.
        var (antwort, _) = await db.ClubEventResponses
            .FindIncludingRemovedAsync(r => r.ClubEventId == eventId && r.UserId == userId, ct);
        if (antwort is null)
        {
            var neu = new ClubEventResponse { ClubEventId = eventId, UserId = userId, IsAttending = attending, RespondedAt = jetzt };
            db.ClubEventResponses.Add(neu);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is DbException { SqlState: EindeutigerIndexVerletzt })
            {
                // Zwei erste Antworten laufen gleichzeitig ein: die andere war schneller - wir ändern deren Zeile.
                db.ClubEventResponses.Remove(neu);
                var (vorhanden, _) = await db.ClubEventResponses
                    .FindIncludingRemovedAsync(r => r.ClubEventId == eventId && r.UserId == userId, ct);
                if (vorhanden is null) throw;
                Aktualisiere(vorhanden, attending, jetzt);
                await db.SaveChangesAsync(ct);
            }
        }
        else
        {
            Aktualisiere(antwort, attending, jetzt);
            await db.SaveChangesAsync(ct);
        }
        return Result<ClubCalendarEntryDto>.Success(await LadeAsync(eventId, userId, ct));
    }

    // ---- Helfer ----

    private static string Uhr(DateTimeOffset beginn) => Vereinszeit.Lokal(beginn).ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>
    /// Sagt den Vereinsleuten Bescheid (Vorschau Vereinsleben) - nie der handelnden Person, bei einer Änderung auch nicht
    /// denen, die abgesagt haben. Eine Abfrage für die Empfänger:innen, dann je Person eine Meldung.
    /// </summary>
    private async Task HinweisAsync(Guid clubId, Guid eventId, Guid handelnde, Meldung meldung, CancellationToken ct, bool ohneAbsager = false)
    {
        var empfaenger = db.VereinsPersonenIds(clubId).Where(id => id != handelnde);
        if (ohneAbsager)
            empfaenger = empfaenger.Where(id => !db.ClubEventResponses.Any(r => r.ClubEventId == eventId && r.UserId == id && !r.IsAttending));
        foreach (var id in await empfaenger.Distinct().ToListAsync(ct))
            await notifications.CreateAsync(id, meldung, $"/verein/kalender?verein={clubId}", ct);
    }

    /// <summary>"Der Vereinstermin … fällt aus." - beim Absagen und beim Löschen eines geplanten Termins.</summary>
    private async Task HinweisAusfallAsync(ClubEvent termin, Guid userId, CancellationToken ct)
    {
        var clubId = termin.ClubId;
        // Wer zugesagt hatte, plant mit dem Termin und erfährt es; ein vergangener Termin braucht keine Nachricht.
        if (termin.StartsAt > DateTimeOffset.UtcNow)
        {
            // Vorschau Vereinsleben: alle Vereinsleute außer denen, die schon abgesagt haben. Sonst nur die Zusager:innen.
            var empfaenger = vorschau.Vereinsleben
                ? await db.VereinsPersonenIds(clubId)
                    .Where(id => id != userId && !db.ClubEventResponses.Any(r => r.ClubEventId == termin.Id && r.UserId == id && !r.IsAttending))
                    .Distinct().ToListAsync(ct)
                : await db.ClubEventResponses
                    .Where(r => r.ClubEventId == termin.Id && r.IsAttending && r.UserId != userId)
                    .Select(r => r.UserId)
                    .ToListAsync(ct);
            var text = Meldung.Von("Der Vereinstermin {titel} am {datum} fällt aus.",
                ("titel", termin.Title), ("datum", Vereinszeit.Tag(termin.StartsAt)));
            foreach (var id in empfaenger)
                await notifications.CreateAsync(id, text, $"/verein/kalender?verein={clubId}", ct);
        }
    }

    private static void Aktualisiere(ClubEventResponse antwort, bool attending, DateTimeOffset jetzt)
    {
        antwort.DeletedAt = null;
        antwort.IsAttending = attending;
        antwort.RespondedAt = jetzt;
        antwort.UpdatedAt = jetzt;
    }

    /// <summary>Der Termin dieses Vereins, wenn der Aufrufer Vereinstermine pflegen darf - sonst null (verdeckt als 404).</summary>
    private async Task<ClubEvent?> VerwaltbarAsync(Guid userId, Guid clubId, Guid eventId, CancellationToken ct)
    {
        var termin = await db.ClubEvents.FirstOrDefaultAsync(e => e.Id == eventId && e.ClubId == clubId, ct);
        return termin is not null && await db.CanManageClubEventsAsync(userId, clubId, ct) ? termin : null;
    }

    private static string? Pruefe(SaveClubEventRequest request, bool pruefeBeginn)
    {
        if (string.IsNullOrWhiteSpace(request.Title)) return "Bitte einen Titel angeben.";
        var zuLang = Textlaengen.ZuLang(request.Title, Textlaengen.VereinsterminTitel, "Der Titel")
            ?? Textlaengen.ZuLang(request.Location, Textlaengen.VereinsterminOrt, "Der Ort")
            ?? Textlaengen.ZuLang(request.Notes, Textlaengen.VereinsterminNotiz, "Die Notiz");
        if (zuLang is not null) return zuLang;

        // Dieselben Grenzen (und dieselbe Meldung) wie beim Arbeitseinsatz.
        const int MinMinuten = ClubWorkService.MinMinuten, MaxMinuten = ClubWorkService.MaxMinuten;
        if (request.DurationMinutes is < MinMinuten or > MaxMinuten)
            return $"Die Dauer muss zwischen {MinMinuten} und {MaxMinuten} Minuten liegen.";

        if (pruefeBeginn)
        {
            var heute = Vereinszeit.Heute();
            var tag = Vereinszeit.Tag(request.StartsAt);
            if (request.StartsAt == default || tag < heute) return "Der Termin darf nicht in der Vergangenheit liegen.";
            if (tag > heute.AddDays(MaxTageVoraus)) return $"Ein Termin lässt sich höchstens {MaxTageVoraus} Tage im Voraus anlegen.";
        }
        return null;
    }

    private static void Uebernimm(ClubEvent termin, SaveClubEventRequest request)
    {
        termin.Title = request.Title.Trim();
        termin.StartsAt = request.StartsAt;
        termin.DurationMinutes = request.DurationMinutes;
        termin.Location = Texte.NullIfBlank(request.Location);
        termin.Notes = Texte.NullIfBlank(request.Notes);
    }

    private async Task<ClubCalendarEntryDto> LadeAsync(Guid eventId, Guid userId, CancellationToken ct)
    {
        var termin = await db.ClubEvents.AsNoTracking().FirstAsync(e => e.Id == eventId, ct);
        var antworten = (await db.ClubEventResponses
                .Where(r => r.ClubEventId == eventId)
                .Select(r => new { r.UserId, r.IsAttending })
                .AsNoTracking().ToListAsync(ct))
            .Select(r => (r.UserId, r.IsAttending)).ToList();
        return ZuEintrag(termin, userId, antworten, await db.CanManageClubEventsAsync(userId, termin.ClubId, ct));
    }

    private static ClubCalendarEntryDto ZuEintrag(ClubEvent e, Guid userId, IReadOnlyList<(Guid UserId, bool IsAttending)> antworten, bool verwaltung) =>
        new(KalenderArt.Vereinstermin, e.Id, e.Title, Vereinszeit.Tag(e.StartsAt), e.StartsAt, e.DurationMinutes, false,
            e.Location, e.Notes, e.Status == GroupTrainingSessionStatus.Cancelled,
            MyResponse: antworten.Where(r => r.UserId == userId).Select(r => (bool?)r.IsAttending).FirstOrDefault(),
            Zusagen: verwaltung ? antworten.Count(r => r.IsAttending) : null,
            Absagen: verwaltung ? antworten.Count(r => !r.IsAttending) : null,
            KannVerwalten: verwaltung,
            KannAntworten: true);
}
