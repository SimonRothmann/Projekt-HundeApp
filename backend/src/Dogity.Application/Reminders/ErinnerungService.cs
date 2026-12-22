using System.Data.Common;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Dogs;
using Dogity.Application.Notifications;
using Dogity.Application.Planning;
using Dogity.Application.Preferences;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Notifications;
using Dogity.Domain.Planning;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Reminders;

/// <summary>
/// Holt die Daten für die Erinnerungen, lässt <see cref="Erinnerungsregeln"/> entscheiden,
/// was fällig ist, und versendet es über den NotificationService - als Meldung in der Glocke
/// plus Push, nie als Mail (kein <c>wichtig</c>). Der Text entsteht dort in der Sprache der
/// Empfänger:in.
///
/// Gegen Doppelversand: Vor dem Versand wird die Kennung in <see cref="SentReminder"/> gespeichert;
/// der eindeutige Index weist einen zweiten Versuch ab (Neustart, zwei Instanzen). Das ist
/// "höchstens einmal": Scheitert danach der Versand selbst, kommt die Erinnerung nicht mehr -
/// bei einer Erinnerung besser als eine doppelte.
///
/// Abgefragt wird nur, was gerade in Frage kommt (Termine des Folgetags, Fährten der letzten
/// Stunden, Fristen der nächsten 14 Tage, Trainer:innen mit heute fälligem Rhythmus, offene Merkzettel, Konten mit erstem Hund vor 3 bis 30 Tagen, Hunde mit Rhythmus am heutigen Wochentag, abends Besitzer:innen mit Training in den letzten 45 Tagen) - außerhalb des Versandfensters (08-22 Uhr)
/// wird gar nichts geladen.
/// </summary>
public class ErinnerungService(
    IApplicationDbContext db,
    INotificationService notifications,
    TimeProvider time,
    IUserLookupService userLookup,
    ILogger<ErinnerungService> logger,
    Vorschau vorschau) : IErinnerungService
{
    /// <summary>Wie lange ein Eintrag in SentReminder gebraucht wird: länger als jede Erinnerung gültig ist.</summary>
    private static readonly TimeSpan Aufbewahrung = TimeSpan.FromDays(60);

    /// <summary>
    /// Fährten, deren Anlegen länger als so lange zurückliegt, kommen nicht mehr in Frage: Frist 72 Stunden
    /// (Schweißfährte, die längste) plus Sicherheit für eine Aufnahme, die erst später gespeichert wurde. Nur zum Eingrenzen der Abfrage;
    /// die Frist selbst prüft <see cref="Erinnerungsregeln"/> am letzten Punkt.
    /// </summary>
    private static readonly TimeSpan FaehrtenRueckblick = TimeSpan.FromHours(78);

    public async Task<int> VersendeFaelligeAsync(CancellationToken ct = default)
    {
        var jetzt = time.GetUtcNow();

        await Abschnitt("Aufräumen", () => AufraeumenAsync(jetzt, ct));
        if (!Erinnerungsregeln.ImVersandfenster(jetzt) && !await IrgendwoImVersandfensterAsync(jetzt, ct)) return 0;

        // Jeder Abschnitt für sich: Ein Fehler bei den Fährten soll die Termine nicht mitnehmen.
        var gesendet = 0;
        gesendet += await Abschnitt("Termine", () => TermineAsync(jetzt, ct));
        gesendet += await Abschnitt("Vereinstermine", () => VereinsTermineAsync(jetzt, ct));
        gesendet += await Abschnitt("Arbeitseinsätze", () => ArbeitseinsaetzeAsync(jetzt, ct));
        gesendet += await Abschnitt("Vereinspaket", () => VereinspaketAsync(jetzt, ct));
        gesendet += await Abschnitt("Fährten", () => FaehrtenAsync(jetzt, ct));
        gesendet += await Abschnitt("Rückmeldungen", () => RueckmeldungenAsync(jetzt, ct));
        gesendet += await Abschnitt("Gesundheit", () => GesundheitAsync(jetzt, ct));
        gesendet += await Abschnitt("Merkzettel", () => MerkzettelAsync(jetzt, ct));
        gesendet += await Abschnitt("Erstes Training", () => ErstesTrainingAsync(jetzt, ct));
        // Nach dem Merkzettel: Wer den schon bekommen hat, wird nicht noch einmal an den Trainingstag erinnert.
        gesendet += await Abschnitt("Trainingstag", () => TrainingstagAsync(jetzt, ct));
        gesendet += await Abschnitt("Rückblick am Abend", () => AbendAsync(jetzt, ct));
        return gesendet;
    }

    /// <summary>
    /// Ob jemand mit gemeldeter Zone gerade im Versandfenster liegt, obwohl in Vereinszeit Ruhezeit ist.
    /// Die Zonen sind eine kurze Liste (je Zone eine Zeile), die Abfrage ist billig; den genauen Entscheid je Person
    /// treffen <see cref="Erinnerungsregeln"/>.
    /// </summary>
    private async Task<bool> IrgendwoImVersandfensterAsync(DateTimeOffset jetzt, CancellationToken ct) =>
        (await db.UserPreferences.Where(p => p.TimeZone != null).Select(p => p.TimeZone!).Distinct().AsNoTracking().ToListAsync(ct))
            .Any(z => Erinnerungsregeln.ImVersandfenster(jetzt, Ortszeit.Zone(z)));

    private async Task<int> Abschnitt(string name, Func<Task<int>> lauf)
    {
        try
        {
            return await lauf();
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            // Der Tick versucht es in zehn Minuten wieder; nichts weiter als der Abschnitt im Log.
            logger.LogError(ex, "Erinnerungen ({Abschnitt}) fehlgeschlagen.", name);
            return 0;
        }
    }

    private async Task<int> AufraeumenAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        var grenze = jetzt - Aufbewahrung;
        // In Stücken, damit ein Rückstau (etwa nach langem Stillstand) einen Tick nicht lange blockiert.
        var alt = await db.SentReminders.Where(r => r.CreatedAt < grenze).Take(500).ToListAsync(ct);
        if (alt.Count == 0) return 0;

        // Wirklich löschen und nicht weich: Die Zeilen sind reine Merkzettel und haben nach
        // Ablauf jeder Gültigkeit keinen Zweck mehr.
        db.SentReminders.RemoveRange(alt);
        await db.SaveChangesAsync(ct);
        return alt.Count;
    }

    // ---- a) Termine am Vortag ----

    private async Task<int> TermineAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // Vor 18 Uhr gibt es nichts zu holen.
        if (Vereinszeit.Lokal(jetzt).Hour < Erinnerungsregeln.TerminAbStunde) return 0;

        var folgetag = Vereinszeit.Tag(jetzt).AddDays(1);
        var von = Vereinszeit.TagesBeginn(folgetag);
        var bis = Vereinszeit.TagesBeginn(folgetag.AddDays(1));

        var termine = await db.GroupTrainingSessions
            .Where(s => s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt >= von && s.StartsAt < bis)
            .Select(s => new { s.Id, s.GroupId, s.StartsAt })
            .AsNoTracking()
            .ToListAsync(ct);
        if (termine.Count == 0) return 0;

        var gruppenIds = termine.Select(t => t.GroupId).Distinct().ToList();
        var gruppen = await db.Groups
            .Where(g => gruppenIds.Contains(g.Id))
            .ToDictionaryAsync(g => g.Id, g => g.Name, ct);

        // Dieselbe Sichtbarkeit wie GroupTrainingScheduleService.GetMemberScheduleAsync:
        // aktive Mitglieder der Gruppe. Eingeladene und Anfragende sehen den Termin nicht.
        var mitglieder = await db.GroupMembers
            .Where(m => gruppenIds.Contains(m.GroupId) && m.Status == GroupMemberStatus.Active)
            .Select(m => new { m.GroupId, m.UserId })
            .AsNoTracking()
            .ToListAsync(ct);

        var terminIds = termine.Select(t => t.Id).ToList();
        // Antworten gelten je Person (nicht je Hund): Hat die Person zugesagt, gilt das für
        // alle ihre Hunde - es gibt genau eine Erinnerung je Person und Termin.
        var antworten = (await db.GroupTrainingSessionResponses
                .Where(r => terminIds.Contains(r.GroupTrainingSessionId))
                .Select(r => new { r.GroupTrainingSessionId, r.UserId, r.IsAttending })
                .AsNoTracking()
                .ToListAsync(ct))
            .ToDictionary(r => (r.GroupTrainingSessionId, r.UserId), r => r.IsAttending);

        var nutzerIds = mitglieder.Select(m => m.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.SessionDayBefore, ct);

        var adressaten = new List<TerminAdressat>();
        foreach (var termin in termine)
        {
            if (!gruppen.TryGetValue(termin.GroupId, out var gruppenName)) continue; // Gruppe gelöscht

            foreach (var m in mitglieder.Where(m => m.GroupId == termin.GroupId))
            {
                var antwort = antworten.TryGetValue((termin.Id, m.UserId), out var kommt)
                    ? kommt ? TerminAntwort.Zugesagt : TerminAntwort.Abgesagt
                    : TerminAntwort.Offen;
                adressaten.Add(new TerminAdressat(
                    termin.Id, gruppenName, termin.StartsAt, Abgesagt: false, m.UserId, antwort, erlaubt.Contains(m.UserId)));
            }
        }

        var gesendet = await GesendeteAsync(ReminderType.SessionDayBefore, terminIds, [folgetag], ct);
        return await VersendeAsync(Erinnerungsregeln.TerminErinnerungen(jetzt, adressaten, gesendet, await db.ZonenAsync(nutzerIds, ct)), ct);
    }

    /// <summary>
    /// Wie <see cref="TermineAsync"/> für Vereinstermine (Vorschau Vereinsleben): Adressat:innen sind die Vereinsleute,
    /// die Antwort kommt aus den Zusagen zum Vereinstermin; Regeln, Einstellung und Dubletten-Sperre sind dieselben.
    /// </summary>
    private async Task<int> VereinsTermineAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        if (!vorschau.Vereinsleben || Vereinszeit.Lokal(jetzt).Hour < Erinnerungsregeln.TerminAbStunde) return 0;

        var folgetag = Vereinszeit.Tag(jetzt).AddDays(1);
        var von = Vereinszeit.TagesBeginn(folgetag);
        var bis = Vereinszeit.TagesBeginn(folgetag.AddDays(1));

        var termine = await db.ClubEvents
            .Where(e => e.Status == GroupTrainingSessionStatus.Planned && e.StartsAt >= von && e.StartsAt < bis)
            .Select(e => new { e.Id, e.ClubId, e.Title, e.StartsAt })
            .AsNoTracking()
            .ToListAsync(ct);
        if (termine.Count == 0) return 0;

        // Dieselbe Zugehörigkeit wie ClubAccessQueries.VereinsPersonenIds, hier für alle Vereine auf einmal.
        var vereinIds = termine.Select(t => t.ClubId).Distinct().ToList();
        // Zwei schlichte Abfragen statt Union: läuft auf Postgres wie im Test ohne Übersetzungsfrage.
        var personen = (await db.ClubTrainers
                .Where(t => vereinIds.Contains(t.ClubId))
                .Select(t => new { t.ClubId, t.UserId })
                .ToListAsync(ct))
            .Concat(await db.ClubMemberships
                .Where(m => vereinIds.Contains(m.ClubId) && m.Status == ClubMembershipStatus.Approved)
                .Select(m => new { m.ClubId, m.UserId })
                .ToListAsync(ct))
            .Distinct()
            .ToList();

        var terminIds = termine.Select(t => t.Id).ToList();
        var antworten = (await db.ClubEventResponses
                .Where(r => terminIds.Contains(r.ClubEventId))
                .Select(r => new { r.ClubEventId, r.UserId, r.IsAttending })
                .AsNoTracking()
                .ToListAsync(ct))
            .ToDictionary(r => (r.ClubEventId, r.UserId), r => r.IsAttending);

        var nutzerIds = personen.Select(p => p.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.SessionDayBefore, ct);

        var adressaten = new List<TerminAdressat>();
        foreach (var termin in termine)
            foreach (var p in personen.Where(p => p.ClubId == termin.ClubId))
            {
                var antwort = antworten.TryGetValue((termin.Id, p.UserId), out var kommt)
                    ? kommt ? TerminAntwort.Zugesagt : TerminAntwort.Abgesagt
                    : TerminAntwort.Offen;
                adressaten.Add(new TerminAdressat(
                    termin.Id, termin.Title, termin.StartsAt, Abgesagt: false, p.UserId, antwort, erlaubt.Contains(p.UserId),
                    $"/verein/kalender?verein={termin.ClubId}"));
            }

        var gesendet = await GesendeteAsync(ReminderType.SessionDayBefore, terminIds, [folgetag], ct);
        return await VersendeAsync(Erinnerungsregeln.TerminErinnerungen(jetzt, adressaten, gesendet, await db.ZonenAsync(nutzerIds, ct)), ct);
    }

    /// <summary>
    /// Arbeitseinsätze am Folgetag (Vorschau Vereinsleben): Es erinnert nur, wer zugesagt hat - dieselbe Einstellung
    /// "Termin am Vortag" und dieselbe Dubletten-Sperre wie bei den Terminen.
    /// </summary>
    private async Task<int> ArbeitseinsaetzeAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        if (!vorschau.Vereinsleben || Vereinszeit.Lokal(jetzt).Hour < Erinnerungsregeln.TerminAbStunde) return 0;

        var folgetag = Vereinszeit.Tag(jetzt).AddDays(1);
        var einsaetze = await db.ClubWorkEvents
            .Where(e => e.Date == folgetag)
            .Select(e => new { e.Id, e.ClubId, e.Title })
            .AsNoTracking()
            .ToListAsync(ct);
        if (einsaetze.Count == 0) return 0;

        var einsatzIds = einsaetze.Select(e => e.Id).ToList();
        var zusagen = await db.ClubWorkSignups
            .Where(s => einsatzIds.Contains(s.ClubWorkEventId) && s.IsComing)
            .Select(s => new { s.ClubWorkEventId, s.UserId })
            .AsNoTracking()
            .ToListAsync(ct);
        if (zusagen.Count == 0) return 0;

        var nutzerIds = zusagen.Select(z => z.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.SessionDayBefore, ct);
        var adressaten = zusagen.Select(z =>
        {
            var einsatz = einsaetze.First(e => e.Id == z.ClubWorkEventId);
            return new EinsatzAdressat(einsatz.Id, einsatz.Title, folgetag, z.UserId, erlaubt.Contains(z.UserId), $"/verein/kalender?verein={einsatz.ClubId}");
        }).ToList();

        var gesendet = await GesendeteAsync(ReminderType.SessionDayBefore, einsatzIds, [folgetag], ct);
        return await VersendeAsync(Erinnerungsregeln.ArbeitseinsatzErinnerungen(jetzt, adressaten, gesendet, await db.ZonenAsync(nutzerIds, ct)), ct);
    }

    // ---- Vereinspaket: Hinweis an die Admins (Vorschau Vereinsleben) ----

    private static readonly ReminderType[] PaketTypen =
        [ReminderType.VereinspaketFrist30, ReminderType.VereinspaketFrist7, ReminderType.VereinspaketAbgelaufen];

    private async Task<int> VereinspaketAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        if (!vorschau.Vereinsleben || !Erinnerungsregeln.ImVersandfenster(jetzt)) return 0;

        // Nur Vereine, deren Ende höchstens 3 Tage zurückliegt oder noch kommt; die Stufe entscheiden die Regeln.
        var grenze = Vereinszeit.Tag(jetzt).AddDays(-3);
        var vereine = await db.Clubs
            .Where(c => c.GuestUntil == null && (c.PaketTestBis >= grenze || c.PaketBezahltBis >= grenze))
            .Select(c => new PaketKandidat(c.Id, c.Name, c.PaketTestBis, c.PaketBezahltBis))
            .AsNoTracking()
            .ToListAsync(ct);
        if (vereine.Count == 0) return 0;

        var admins = await userLookup.ListUserIdsInRoleAsync("ADMIN", ct);
        if (admins.Count == 0) return 0;

        var ids = vereine.Select(v => v.ClubId).ToList();
        var gesendet = (await db.SentReminders
                .Where(r => PaketTypen.Contains(r.Type) && ids.Contains(r.ReferenceId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();
        return await VersendeAsync(Erinnerungsregeln.VereinspaketErinnerungen(jetzt, vereine, admins, gesendet), ct);
    }

    // ---- b) Fährte noch nicht abgelaufen ----

    private async Task<int> FaehrtenAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        var seit = jetzt - FaehrtenRueckblick;
        var fruehestesEnde = jetzt - Tracking.Ablauffristen.Schweissfaehrte;
        var spaetestesEnde = jetzt - Erinnerungsregeln.FaehrteNach;

        // Nur Fährten und Schweißfährten: Ein Trail wird nach Stunden gesucht, nicht nach einer Frist
        // von 3 Stunden an, und die Meldung spräche von einer Fährte.
        var faehrten = await db.GpsTracks
            .Where(t => t.CreatedAt >= seit && !t.WalkRuns.Any() && t.Kind != GpsTrackKind.Mantrailing)
            .Select(t => new { t.Id, t.TrainingSessionId, t.Kind, t.StehzeitStunden })
            .AsNoTracking()
            .ToListAsync(ct);
        if (faehrten.Count == 0) return 0;

        // Ende des Legens wie legeEnde im Frontend: der letzte AUTOMATISCHE Punkt; manuelle
        // Marker zählen nicht, sie können einen späteren Zeitstempel tragen.
        var faehrtenIds = faehrten.Select(f => f.Id).ToList();
        var enden = (await db.GpsPoints
                .Where(p => faehrtenIds.Contains(p.TrackId) && p.PointType == GpsPointType.Automatic)
                .GroupBy(p => p.TrackId)
                .Select(g => new { TrackId = g.Key, Ende = g.Max(p => p.Timestamp) })
                .ToListAsync(ct))
            .Where(e => e.Ende >= fruehestesEnde && e.Ende <= spaetestesEnde)
            .ToDictionary(e => e.TrackId, e => e.Ende);
        if (enden.Count == 0) return 0;

        var trainingIds = faehrten.Where(f => enden.ContainsKey(f.Id)).Select(f => f.TrainingSessionId).Distinct().ToList();
        var trainings = await db.TrainingSessions
            .Where(s => trainingIds.Contains(s.Id))
            .Select(s => new { s.Id, s.UserId, s.DogId })
            .AsNoTracking()
            .ToDictionaryAsync(s => s.Id, ct);

        var hundeIds = trainings.Values.Select(s => s.DogId).Distinct().ToList();
        var hunde = await db.Dogs
            .Where(d => hundeIds.Contains(d.Id) && d.ArchivedAt == null)
            .Select(d => new { d.Id, d.Name, d.UsesOwnSports })
            .AsNoTracking()
            .ToDictionaryAsync(d => d.Id, ct);
        var legerinnen = trainings.Values.Select(s => s.UserId).Distinct().ToList();
        // "Pausiert heute" gilt am Tag der Person, die erinnert würde.
        var zoneVon = await db.ZonenAsync(legerinnen, ct);
        var pausiert = new Dictionary<DateOnly, HashSet<Guid>>();
        foreach (var tag in legerinnen.Select(l => Ortszeit.Tag(jetzt, zoneVon(l))).Distinct())
            pausiert[tag] = (await db.ActivePausesAsync(hundeIds, tag, ct)).Keys.ToHashSet();
        // Wer den Hund (noch) sehen darf (DogAccessQueries) - sonst führte der Link ins Leere,
        // etwa nach dem Austritt als Mitbesitzer:in.
        var zugang = new HashSet<(Guid UserId, Guid DogId)>();
        foreach (var leger in legerinnen)
            foreach (var hundId in await db.ZugaenglicheHundeIds(leger).Where(id => hundeIds.Contains(id)).ToListAsync(ct))
                zugang.Add((leger, hundId));

        var erlaubt = await ErlaubtAsync(legerinnen, ReminderType.TrackNotWalked, ct);
        var faehrteAngeboten = await FaehrteAngebotenAsync(legerinnen, hunde.Where(h => h.Value.UsesOwnSports).Select(h => h.Key).ToList(), ct);

        var kandidaten = new List<FaehrteKandidat>();
        foreach (var f in faehrten)
        {
            if (!enden.TryGetValue(f.Id, out var ende) || !trainings.TryGetValue(f.TrainingSessionId, out var training)) continue;
            if (!hunde.TryGetValue(training.DogId, out var hund)) continue;

            kandidaten.Add(new FaehrteKandidat(
                f.Id, training.Id, training.DogId, hund.Name, training.UserId, ende,
                Abgelaufen: false, // oben schon nach "keine Abläufe" gefiltert
                HundPausiert: pausiert[Ortszeit.Tag(jetzt, zoneVon(training.UserId))].Contains(training.DogId),
                Erlaubt: erlaubt.Contains(training.UserId)
                    && zugang.Contains((training.UserId, training.DogId))
                    && faehrteAngeboten(training.UserId, training.DogId, hund.UsesOwnSports),
                Art: f.Kind, StehzeitStunden: f.StehzeitStunden));
        }

        var gesendet = await GesendeteAsync(ReminderType.TrackNotWalked, kandidaten.Select(k => k.FaehrteId).ToList(), [SentReminder.KeinTag, SentReminder.ZweiteStufe], ct);
        return await VersendeAsync(Erinnerungsregeln.FaehrtenErinnerungen(jetzt, kandidaten, gesendet, zoneVon), ct);
    }

    /// <summary>
    /// Ob der Person Fährte bei diesem Hund angeboten wird - dieselbe Antwort wie auf der Hundeseite
    /// und der Startseite (moduleEnabled(faehrte) &amp;&amp; laeuftFaehrte): Modul nicht abgewählt und
    /// eine Fährten-Sportart in den wirksamen Sportarten des Hundes (Vererbungsregel aus
    /// <c>Sportwahl</c>, wie bei <c>PreferenceService.GetEffectiveDogSportsAsync</c>; leere
    /// Auswahl heißt "alles"). Sonst erinnerte die App an eine Fährte, die sie dort gar nicht
    /// mehr zeigt.
    /// </summary>
    private async Task<Func<Guid, Guid, bool, bool>> FaehrteAngebotenAsync(
        IReadOnlyCollection<Guid> nutzerIds, IReadOnlyCollection<Guid> hundeMitEigenenSportarten, CancellationToken ct)
    {
        var moduleAus = (await db.UserDisabledModules
                .Where(m => m.ModuleKey == Modules.Faehrte && nutzerIds.Contains(m.UserPreference!.UserId))
                .Select(m => m.UserPreference!.UserId)
                .ToListAsync(ct))
            .ToHashSet();

        var faehrtenSportarten = (await db.Sports
                .Where(s => Erinnerungsregeln.FaehrtenSportCodes.Contains(s.Code))
                .Select(s => s.Id)
                .ToListAsync(ct))
            .ToHashSet();

        var wirksame = await Sportwahl.LadenAsync(db, nutzerIds, hundeMitEigenenSportarten, ct);

        return (userId, hundId, eigeneSportarten) =>
            !moduleAus.Contains(userId)
            && Erinnerungsregeln.FaehrteAngeboten(wirksame(userId, hundId, eigeneSportarten), faehrtenSportarten);
    }

    // ---- c) Offene Rückmeldungen der Trainer:innen ----

    private async Task<int> RueckmeldungenAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // Wochentag und Stunde in Vereinszeit grenzen die Abfrage nur für Personen ohne gemeldete Zone ein; wer eine
        // gemeldet hat, wird immer geladen und von Erinnerungsregeln.FaelligeTrainer in der eigenen Zone geprüft.
        var lokal = Vereinszeit.Lokal(jetzt);
        var tagesBit = Erinnerungsregeln.TagesBit(lokal.DayOfWeek);
        var stunde = lokal.Hour;
        // Ohne Einstellungszeile gelten die Vorgaben (Sonntag, 18 Uhr) - ob die heute zutreffen, steht schon hier fest.
        var vorgabeFaellig = tagesBit == Erinnerungsregeln.VorgabeTage && stunde >= Erinnerungsregeln.VorgabeStunde;

        // Trainer:in im Sinn dieser Erinnerung ist, wer Hunde betreut - nur dann gibt es etwas zu bewerten
        // (dieselbe Reichweite wie TrainerOpenCountsService und die Liste "Trainings bewerten").
        // Schon in der Abfrage auf heute fällige Personen eingegrenzt (Wochentag, Stunde, Schalter): Der Tick läuft
        // im Versandfenster rund 84-mal am Tag, da sollen nicht jedes Mal alle Betreuungen und Einstellungen kommen.
        var betreuungen = await db.TrainerAssignments
            .Where(a => db.UserPreferences.Any(p =>
                    p.UserId == a.TrainerId && p.ReminderTrainerSummary
                    && (p.TimeZone != null || ((p.TrainerSummaryDays & tagesBit) != 0 && p.TrainerSummaryHour <= stunde)))
                || (vorgabeFaellig && !db.UserPreferences.Any(p => p.UserId == a.TrainerId)))
            .Select(a => new { a.TrainerId, a.DogId })
            .AsNoTracking()
            .ToListAsync(ct);
        if (betreuungen.Count == 0) return 0;

        var trainerIds = betreuungen.Select(b => b.TrainerId).Distinct().ToList();
        var einstellungen = await db.UserPreferences
            .Where(p => trainerIds.Contains(p.UserId))
            .Select(p => new { p.UserId, p.ReminderTrainerSummary, p.TrainerSummaryDays, p.TrainerSummaryHour })
            .AsNoTracking()
            .ToDictionaryAsync(p => p.UserId, ct);

        var kandidaten = trainerIds
            .Select(id => einstellungen.TryGetValue(id, out var p)
                ? new TrainerKandidat(id, p.ReminderTrainerSummary, p.TrainerSummaryDays, p.TrainerSummaryHour)
                : new TrainerKandidat(id, true, Erinnerungsregeln.VorgabeTage, Erinnerungsregeln.VorgabeStunde))
            .ToList();

        var zoneVon = await db.ZonenAsync(trainerIds, ct);
        var tage = trainerIds.Select(id => Ortszeit.Tag(jetzt, zoneVon(id))).Distinct().ToList();
        var gesendet = (await db.SentReminders
                .Where(r => r.Type == ReminderType.TrainerFeedbackSummary && tage.Contains(r.DayKey) && trainerIds.Contains(r.UserId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();

        var faellig = Erinnerungsregeln.FaelligeTrainer(jetzt, kandidaten, gesendet, zoneVon);

        var erinnerungen = new List<FaelligeErinnerung>();
        foreach (var trainer in faellig)
        {
            var hunde = betreuungen.Where(b => b.TrainerId == trainer.UserId).Select(b => b.DogId).Distinct().ToList();
            // Dieselbe Zählung wie die Zahl auf der Trainer-Übersicht und die Liste dahinter.
            var anzahl = await db.TrainingSessionsToRate(hunde, Vereinszeit.Tag(jetzt)).CountAsync(ct);
            if (Erinnerungsregeln.RueckmeldungsErinnerung(jetzt, trainer.UserId, anzahl, zoneVon(trainer.UserId)) is { } e) erinnerungen.Add(e);
        }
        return await VersendeAsync(erinnerungen, ct);
    }

    // ---- d) Gesundheit: Fristen und Tierarzttermine der eigenen Hunde ----

    private async Task<int> GesundheitAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // Der Tag gilt je Person in ihrer Zone: Die Abfrage umfasst die Tage, die gerade irgendwo gelten,
        // Erinnerungsregeln.GesundheitsErinnerungen entscheidet danach je Person.
        var (frueh, spaet) = Ortszeit.TagSpanne(jetzt);
        var vorlaufEnde = spaet.AddDays(Erinnerungsregeln.GesundheitVorlaufTage);

        var kandidaten = await db.DogHealthRecords
            .Where(r => (r.Kind == DogHealthKind.VetAppointment && r.Date >= frueh.AddDays(1) && r.Date <= spaet.AddDays(1))
                || (r.Kind != DogHealthKind.VetAppointment && r.DueDate >= frueh && r.DueDate <= vorlaufEnde))
            .Select(r => new { r.Id, r.DogId, r.Kind, r.Title, r.Date, r.Time, r.DueDate })
            .AsNoTracking()
            .ToListAsync(ct);
        if (kandidaten.Count == 0) return 0;

        // Archivierte Hunde (etwa verstorbene) erinnern nicht mehr; gelöschte blendet der Filter aus.
        var hundeIds = kandidaten.Select(k => k.DogId).Distinct().ToList();
        var hunde = await db.Dogs
            .Where(d => hundeIds.Contains(d.Id) && d.ArchivedAt == null)
            .Select(d => new { d.Id, d.Name })
            .AsNoTracking()
            .ToDictionaryAsync(d => d.Id, d => d.Name, ct);
        if (hunde.Count == 0) return 0;

        // "Aktuell" heißt: der jüngste Eintrag je Hund, Art und Titel - das lässt sich nur im Blick auf
        // alle Einträge dieser Hunde sagen (eine erneuerte Impfung liegt außerhalb der Fristen-Abfrage).
        var fristKandidaten = kandidaten.Where(k => k.Kind != DogHealthKind.VetAppointment).Select(k => k.DogId).Distinct().ToList();
        var aktuell = Gesundheitsstand.Aktuelle(await db.DogHealthRecords
                .Where(r => fristKandidaten.Contains(r.DogId) && r.Kind != DogHealthKind.VetAppointment)
                .Select(r => new DogHealthRecord { Id = r.Id, DogId = r.DogId, Kind = r.Kind, Title = r.Title, Date = r.Date, CreatedAt = r.CreatedAt })
                .AsNoTracking()
                .ToListAsync(ct))
            .Select(r => r.Id)
            .ToHashSet();

        var aktiveHundeIds = hunde.Keys.ToList();
        var besitzer = await db.DogOwners
            .Where(o => aktiveHundeIds.Contains(o.DogId))
            .Select(o => new { o.DogId, o.UserId })
            .AsNoTracking()
            .ToListAsync(ct);
        var nutzerIds = besitzer.Select(b => b.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.HealthDueAhead, ct);
        // Das Modul abgeschaltet: Bereich und Hinweis sind weg, also auch die Erinnerung.
        var moduleAus = (await db.UserDisabledModules
                .Where(m => m.ModuleKey == Modules.Gesundheit && nutzerIds.Contains(m.UserPreference!.UserId))
                .Select(m => m.UserPreference!.UserId)
                .ToListAsync(ct))
            .ToHashSet();

        var adressaten = new List<GesundheitsAdressat>();
        foreach (var k in kandidaten)
        {
            if (!hunde.TryGetValue(k.DogId, out var hundName)) continue;
            foreach (var b in besitzer.Where(b => b.DogId == k.DogId))
            {
                adressaten.Add(new GesundheitsAdressat(
                    k.Id, k.DogId, hundName, k.Kind, k.Title, k.Date, k.Time, k.DueDate, aktuell.Contains(k.Id), b.UserId,
                    Erlaubt: erlaubt.Contains(b.UserId) && !moduleAus.Contains(b.UserId)));
            }
        }

        // Alle drei Arten auf einmal: Die Kennung enthält den Tag der Frist, ein Treffer am falschen Tag stört nicht.
        var bezugIds = kandidaten.Select(k => k.Id).ToList();
        var gesendet = (await db.SentReminders
                .Where(r => (r.Type == ReminderType.HealthDueAhead || r.Type == ReminderType.HealthDueToday || r.Type == ReminderType.HealthVetDayBefore)
                    && bezugIds.Contains(r.ReferenceId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();

        return await VersendeAsync(Erinnerungsregeln.GesundheitsErinnerungen(jetzt, adressaten, gesendet, await db.ZonenAsync(nutzerIds, ct)), ct);
    }

    // ---- e) Merkzettel fürs Training ----

    private async Task<int> MerkzettelAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // "Heute" gilt je Person in ihrer Zone: Die Abfrage umfasst die Tage, die gerade irgendwo gelten.
        var (frueh, spaet) = Ortszeit.TagSpanne(jetzt);
        var wocheZurueck = frueh.AddDays(-7);

        // Nur Einträge, die heute drankommen können: "Nächstes Training" (der Tag ergibt sich erst aus
        // dem Rhythmus) und solche mit Tag bis heute; Einträge mit einem Tag in der Zukunft warten.
        var eintraege = await db.TrainingNotes
            .Where(n => n.DoneAt == null
                && (n.Goal == TrainingNoteGoal.NextTraining || (n.TargetDate <= spaet && n.TargetDate >= wocheZurueck)))
            .OrderBy(n => n.CreatedAt)
            .Select(n => new { n.Id, n.DogId, n.Text, n.Goal, n.TargetDate, n.TargetTime, n.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        if (eintraege.Count == 0) return 0;

        // Archivierte Hunde (etwa verstorbene) erinnern nicht mehr; gelöschte blendet der Filter aus.
        var hundeIds = eintraege.Select(e => e.DogId).Distinct().ToList();
        var hunde = await db.Dogs
            .Where(d => hundeIds.Contains(d.Id) && d.ArchivedAt == null)
            .Select(d => new { d.Id, d.Name })
            .AsNoTracking()
            .ToDictionaryAsync(d => d.Id, d => d.Name, ct);
        if (hunde.Count == 0) return 0;

        var aktiveHundeIds = hunde.Keys.ToList();
        var besitzer = await db.DogOwners
            .Where(o => aktiveHundeIds.Contains(o.DogId))
            .Select(o => new { o.DogId, o.UserId })
            .AsNoTracking()
            .ToListAsync(ct);
        var nutzerIds = besitzer.Select(b => b.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.TrainingNote, ct);
        var daten = await TrainingsDaten.LadenAsync(db, aktiveHundeIds, nutzerIds, frueh, ct, spaet);
        var zoneVon = await db.ZonenAsync(nutzerIds, ct);

        var kandidaten = new List<MerkzettelKandidat>();
        foreach (var b in besitzer)
        {
            var seine = eintraege
                .Where(e => e.DogId == b.DogId)
                .Select(e => new MerkzettelEintrag(e.Id, e.Text, e.Goal, e.TargetDate, e.CreatedAt, e.TargetTime))
                .ToList();
            if (seine.Count == 0) continue;

            kandidaten.Add(new MerkzettelKandidat(
                b.UserId, b.DogId, hunde[b.DogId], erlaubt.Contains(b.UserId), seine,
                daten.Tagebuch(b.DogId), daten.Gruppentermine(b.UserId), daten.Rhythmus(b.DogId)));
        }

        var tage = nutzerIds.Select(id => Ortszeit.Tag(jetzt, zoneVon(id))).Distinct().ToList();
        var gesendet = await GesendeteAsync(ReminderType.TrainingNote, aktiveHundeIds, tage, ct);
        return await VersendeAsync(Erinnerungsregeln.MerkzettelErinnerungen(jetzt, kandidaten, gesendet, zoneVon), ct);
    }

    // ---- f) Anstoß zum ersten Training ----

    private async Task<int> ErstesTrainingAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // Der erste Hund liegt 3 bis 30 Kalendertage zurück (je nach Zone der Person); die Abfrage ist ein Tag großzügiger,
        // Erinnerungsregeln.ErstesTrainingErinnerungen entscheidet danach je Person. Der früheste Besitz zählt über ALLE
        // aktiven Zeilen der Person: Wer vor Monaten schon einen Hund hatte, ist kein Erstkontakt mehr.
        var von = jetzt - TimeSpan.FromDays(Erinnerungsregeln.ErstesTrainingBisTagen + 1);
        var bis = jetzt - TimeSpan.FromDays(Erinnerungsregeln.ErstesTrainingNachTagen - 1);
        // Nur angenommener Besitz: Eine offene Einladung zum Mitbesitz ist noch kein Hund.
        var erste = await db.DogOwners
            .Where(o => o.Status == DogOwnerStatus.Active)
            .GroupBy(o => o.UserId)
            .Select(g => new { UserId = g.Key, Am = g.Min(o => o.CreatedAt) })
            .Where(e => e.Am >= von && e.Am <= bis)
            .AsNoTracking()
            .ToListAsync(ct);
        if (erste.Count == 0) return 0;

        var gaeste = (await userLookup.ListGuestUserIdsAsync(ct)).ToHashSet();
        var nutzerIds = erste.Select(e => e.UserId).Where(id => !gaeste.Contains(id)).ToList();
        if (nutzerIds.Count == 0) return 0;

        // Eigene, nicht gelöschte (Filter) und nicht archivierte Hunde, der älteste Besitz zuerst.
        var besitz = (await db.DogOwners
                .Where(o => nutzerIds.Contains(o.UserId) && o.Status == DogOwnerStatus.Active && o.Dog!.ArchivedAt == null)
                .OrderBy(o => o.CreatedAt)
                .Select(o => new { o.UserId, o.DogId, Name = o.Dog!.Name })
                .AsNoTracking()
                .ToListAsync(ct))
            .GroupBy(o => o.UserId)
            .ToDictionary(g => g.Key, g => g.ToList());

        // "Kein Training" gilt über alle Hunde der Person - auch Einträge von Mitbesitzer:innen zählen.
        var hundeIds = besitz.Values.SelectMany(b => b.Select(o => o.DogId)).Distinct().ToList();
        var mitTraining = (await db.TrainingSessions
                .Where(s => hundeIds.Contains(s.DogId))
                .Select(s => s.DogId)
                .Distinct()
                .ToListAsync(ct))
            .ToHashSet();

        var zoneVon = await db.ZonenAsync(nutzerIds, ct);
        var pausiert = new Dictionary<DateOnly, HashSet<Guid>>();
        foreach (var tag in nutzerIds.Select(id => Ortszeit.Tag(jetzt, zoneVon(id))).Distinct())
            pausiert[tag] = (await db.ActivePausesAsync(hundeIds, tag, ct)).Keys.ToHashSet();

        var kandidaten = new List<ErstesTrainingKandidat>();
        foreach (var e in erste)
        {
            if (!besitz.TryGetValue(e.UserId, out var hunde) || hunde.Any(h => mitTraining.Contains(h.DogId))) continue;
            var hund = hunde[0];
            kandidaten.Add(new ErstesTrainingKandidat(
                e.UserId, hund.DogId, hund.Name, e.Am, pausiert[Ortszeit.Tag(jetzt, zoneVon(e.UserId))].Contains(hund.DogId)));
        }

        var gesendet = (await db.SentReminders
                .Where(r => r.Type == ReminderType.FirstTraining && nutzerIds.Contains(r.UserId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();
        return await VersendeAsync(Erinnerungsregeln.ErstesTrainingErinnerungen(jetzt, kandidaten, gesendet, zoneVon), ct);
    }

    // ---- g) Trainingstag laut Rhythmus ----

    private async Task<int> TrainingstagAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        var (frueh, spaet) = Ortszeit.TagSpanne(jetzt);
        var maske = 0;
        for (var tag = frueh; tag <= spaet; tag = tag.AddDays(1)) maske |= Erinnerungsregeln.TagesBit(tag.DayOfWeek);

        var hunde = await db.DogTrainingRhythms
            .Where(r => r.Dog!.ArchivedAt == null && (r.Days & maske) != 0)
            .Select(r => new { r.DogId, r.Dog!.Name, Seit = r.UpdatedAt ?? r.CreatedAt })
            .AsNoTracking()
            .ToDictionaryAsync(r => r.DogId, ct);
        if (hunde.Count == 0) return 0;

        var hundeIds = hunde.Keys.ToList();
        var besitzer = await db.DogOwners
            .Where(o => hundeIds.Contains(o.DogId))
            .Select(o => new { o.DogId, o.UserId })
            .AsNoTracking()
            .ToListAsync(ct);
        var nutzerIds = besitzer.Select(b => b.UserId).Distinct().ToList();
        var erlaubt = await ErlaubtAsync(nutzerIds, ReminderType.TrainingDay, ct);
        var zoneVon = await db.ZonenAsync(nutzerIds, ct);
        // Das Tagebuch reicht acht Wochen zurück und deckt damit die 20 Tage der Regel.
        var daten = await TrainingsDaten.LadenAsync(db, hundeIds, nutzerIds, frueh, ct, spaet);
        var pausiert = await PausiertJeTagAsync(jetzt, hundeIds, nutzerIds, zoneVon, ct);
        var (mitPlan, uebungen) = await OffeneUebungenAsync(hundeIds, spaet, ct);

        var kandidaten = besitzer
            .Where(b => daten.Rhythmus(b.DogId) is not null)
            .Select(b =>
            {
                var heute = Ortszeit.Tag(jetzt, zoneVon(b.UserId));
                return new TrainingstagKandidat(
                    b.UserId, b.DogId, hunde[b.DogId].Name, erlaubt.Contains(b.UserId), pausiert[heute].Contains(b.DogId),
                    daten.Rhythmus(b.DogId)!.Value, Ortszeit.Tag(hunde[b.DogId].Seit, zoneVon(b.UserId)), daten.Tagebuch(b.DogId).Select(t => t.Datum).ToList(),
                    daten.Gruppentermine(b.UserId), uebungen(b.DogId, heute), mitPlan.Contains(b.DogId));
            })
            .ToList();

        var tage = nutzerIds.Select(id => Ortszeit.Tag(jetzt, zoneVon(id))).Distinct().ToList();
        var gesendet = (await db.SentReminders
                .Where(r => (r.Type == ReminderType.TrainingDay || r.Type == ReminderType.TrainingNote)
                    && tage.Contains(r.DayKey) && nutzerIds.Contains(r.UserId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();
        return await VersendeAsync(Erinnerungsregeln.TrainingstagErinnerungen(jetzt, kandidaten, gesendet, zoneVon), ct);
    }

    /// <summary>
    /// Welche dieser Hunde einen Plan haben (aktives Ziel mit Übungen), und je Hund und Tag die offenen Übungen der laufenden
    /// Planwoche in Planreihenfolge - Woche und "erfüllt" wie im GoalService. Namen sind die deutschen Katalognamen.
    /// </summary>
    private async Task<(HashSet<Guid> MitPlan, Func<Guid, DateOnly, IReadOnlyList<string>> Offen)> OffeneUebungenAsync(
        IReadOnlyCollection<Guid> hundeIds, DateOnly spaet, CancellationToken ct)
    {
        var ziele = await db.Goals
            .Where(g => hundeIds.Contains(g.DogId) && g.Status == GoalStatus.Active && g.TrainingPlan!.Items.Any())
            .Include(g => g.TrainingPlan)
            .ThenInclude(p => p!.Items)
            .ThenInclude(i => i.Exercise)
            .AsNoTracking()
            .ToListAsync(ct);
        var mitPlan = ziele.Select(z => z.DogId).ToHashSet();
        if (ziele.Count == 0) return (mitPlan, (_, _) => []);

        var itemIds = ziele.SelectMany(z => z.TrainingPlan!.Items.Select(i => i.Id)).ToList();
        var erledigt = (await db.TrainingExercises
                .Where(e => e.TrainingPlanItemId != null && itemIds.Contains(e.TrainingPlanItemId!.Value) && e.Success)
                .GroupBy(e => e.TrainingPlanItemId!.Value)
                .Select(g => new { ItemId = g.Key, Anzahl = g.Count() })
                .ToListAsync(ct))
            .ToDictionary(e => e.ItemId, e => e.Anzahl);
        var pausen = await db.PauseZeitraeumeAsync(hundeIds, ct);
        // Planbeginn in Vereinszeit: Die wenigen Stunden Unterschied zur Zone der Person ändern die Woche nur an ihrem Rand.
        return (mitPlan, (hundId, heute) => ziele
            .Where(z => z.DogId == hundId && z.TargetDate >= heute)
            .OrderBy(z => z.TargetDate)
            .SelectMany(z =>
            {
                var woche = Trainingspausen.LaufendeWoche(
                    Vereinszeit.Tag(z.CreatedAt), heute, pausen.GetValueOrDefault(hundId) ?? [], z.TrainingPlan!.Items.Max(i => i.WeekNumber));
                return z.TrainingPlan.Items
                    .Where(i => i.WeekNumber == woche && !i.IsRestWeek && erledigt.GetValueOrDefault(i.Id) < i.RepetitionsTarget)
                    .OrderBy(i => i.DayIndex)
                    .ThenBy(i => i.CreatedAt)
                    .Select(i => i.Exercise?.Name ?? i.FreeTextLabel)
                    .OfType<string>();
            })
            .ToList());
    }

    /// <summary>"Pausiert heute" gilt am Tag der Person - je vorkommendem Tag eine Abfrage.</summary>
    private async Task<Dictionary<DateOnly, HashSet<Guid>>> PausiertJeTagAsync(
        DateTimeOffset jetzt, IReadOnlyCollection<Guid> hundeIds, IReadOnlyCollection<Guid> nutzerIds,
        Func<Guid, TimeZoneInfo> zoneVon, CancellationToken ct)
    {
        var pausiert = new Dictionary<DateOnly, HashSet<Guid>>();
        foreach (var tag in nutzerIds.Select(id => Ortszeit.Tag(jetzt, zoneVon(id))).Distinct())
            pausiert[tag] = (await db.ActivePausesAsync(hundeIds, tag, ct)).Keys.ToHashSet();
        return pausiert;
    }

    // ---- h) Abends: zweites Training, Pause, Wochenrückblick ----

    private async Task<int> AbendAsync(DateTimeOffset jetzt, CancellationToken ct)
    {
        // Nur wenn es irgendwo Abend ist - sonst gibt es den ganzen Tag nichts zu laden.
        var zonen = (await db.UserPreferences.Where(p => p.TimeZone != null).Select(p => p.TimeZone!).Distinct().AsNoTracking().ToListAsync(ct))
            .Select(Ortszeit.Zone)
            .Append(Vereinszeit.Zone);
        if (!zonen.Any(z => Erinnerungsregeln.ImVersandfenster(jetzt, z)
                && Ortszeit.Lokal(jetzt, z).Hour >= Erinnerungsregeln.RueckblickAbStunde)) return 0;

        // In Frage kommt, wessen Hund in der längsten Spanne der Regeln (Pause, 45 Tage) trainiert wurde.
        var (frueh, spaet) = Ortszeit.TagSpanne(jetzt);
        var seit = frueh.AddDays(-Erinnerungsregeln.PauseBisTagen);
        var nutzerIds = await db.DogOwners
            .Where(o => o.Dog!.ArchivedAt == null && db.TrainingSessions.Any(s => s.DogId == o.DogId && s.Date >= seit && s.Date <= spaet))
            .Select(o => o.UserId)
            .Distinct()
            .ToListAsync(ct);
        var gaeste = (await userLookup.ListGuestUserIdsAsync(ct)).ToHashSet();
        nutzerIds = nutzerIds.Where(id => !gaeste.Contains(id)).ToList();
        if (nutzerIds.Count == 0) return 0;

        // Alle eigenen Hunde dieser Personen, auch die ohne Training in der Spanne.
        var besitz = await db.DogOwners
            .Where(o => nutzerIds.Contains(o.UserId) && o.Dog!.ArchivedAt == null)
            .OrderBy(o => o.CreatedAt)
            .Select(o => new { o.UserId, o.DogId, Name = o.Dog!.Name })
            .AsNoTracking()
            .ToListAsync(ct);
        var hundeIds = besitz.Select(b => b.DogId).Distinct().ToList();

        var stand = await db.TrainingSessions
            .Where(s => hundeIds.Contains(s.DogId) && s.Date <= spaet)
            .GroupBy(s => s.DogId)
            .Select(g => new { DogId = g.Key, Tage = g.Select(s => s.Date).Distinct().Count(), Letztes = g.Max(s => s.Date) })
            .ToDictionaryAsync(s => s.DogId, ct);
        var wocheSeit = frueh.AddDays(-6);
        var zuletzt = (await db.TrainingSessions
                .Where(s => hundeIds.Contains(s.DogId) && s.Date >= wocheSeit && s.Date <= spaet)
                .Select(s => new { s.DogId, s.Date, s.DurationMinutes })
                .AsNoTracking()
                .ToListAsync(ct))
            .ToLookup(s => s.DogId, s => (s.Date, s.DurationMinutes));
        var rhythmusSeit = await db.DogTrainingRhythms
            .Where(r => hundeIds.Contains(r.DogId))
            .Select(r => new { r.DogId, Seit = r.UpdatedAt ?? r.CreatedAt })
            .ToDictionaryAsync(r => r.DogId, r => r.Seit, ct);

        var zoneVon = await db.ZonenAsync(nutzerIds, ct);
        var pausiert = await PausiertJeTagAsync(jetzt, hundeIds, nutzerIds, zoneVon, ct);
        var trainingstage = await ErlaubtAsync(nutzerIds, ReminderType.TrainingBreak, ct);
        var rueckblick = await ErlaubtAsync(nutzerIds, ReminderType.WeeklyReview, ct);

        var kandidaten = besitz.GroupBy(b => b.UserId).Select(person =>
        {
            var heute = Ortszeit.Tag(jetzt, zoneVon(person.Key));
            var hunde = person.Select(h => new HundStand(
                h.DogId, h.Name, pausiert[heute].Contains(h.DogId),
                stand.TryGetValue(h.DogId, out var s) ? s.Tage : 0, s?.Letztes, zuletzt[h.DogId].ToList(),
                rhythmusSeit.TryGetValue(h.DogId, out var seitWann) ? Ortszeit.Tag(seitWann, zoneVon(person.Key)) : null)).ToList();
            return new AbendKandidat(
                person.Key, trainingstage.Contains(person.Key), rueckblick.Contains(person.Key),
                person.Any(h => rhythmusSeit.ContainsKey(h.DogId)), hunde);
        }).ToList();

        var gesendet = (await db.SentReminders
                .Where(r => (r.Type == ReminderType.SecondTraining || r.Type == ReminderType.TrainingBreak || r.Type == ReminderType.WeeklyReview)
                    && nutzerIds.Contains(r.UserId))
                .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
                .ToListAsync(ct))
            .ToHashSet();
        return await VersendeAsync(Erinnerungsregeln.AbendErinnerungen(jetzt, kandidaten, gesendet, zoneVon), ct);
    }

    // ---- gemeinsam ----

    /// <summary>
    /// Die Personen unter <paramref name="nutzerIds"/>, die diese Art Erinnerung nicht abgeschaltet haben.
    /// Wer keine Einstellungszeile hat, hat nichts abgeschaltet.
    /// </summary>
    private async Task<HashSet<Guid>> ErlaubtAsync(IReadOnlyCollection<Guid> nutzerIds, ReminderType typ, CancellationToken ct)
    {
        var zeilen = await db.UserPreferences
            .Where(p => nutzerIds.Contains(p.UserId))
            .Select(p => new { p.UserId, p.ReminderSessions, p.ReminderTracks, p.ReminderHealth, p.ReminderTrainingNotes, p.ReminderTrainingDays, p.ReminderWeeklyReview })
            .AsNoTracking()
            .ToListAsync(ct);
        var ausgeschaltet = zeilen
            .Where(z => !(typ switch
            {
                ReminderType.SessionDayBefore => z.ReminderSessions,
                ReminderType.TrackNotWalked => z.ReminderTracks,
                ReminderType.TrainingNote => z.ReminderTrainingNotes,
                ReminderType.TrainingDay or ReminderType.SecondTraining or ReminderType.TrainingBreak => z.ReminderTrainingDays,
                ReminderType.WeeklyReview => z.ReminderWeeklyReview,
                _ => z.ReminderHealth
            }))
            .Select(z => z.UserId)
            .ToHashSet();
        return nutzerIds.Where(id => !ausgeschaltet.Contains(id)).ToHashSet();
    }

    private async Task<IReadOnlySet<ErinnerungsSchluessel>> GesendeteAsync(
        ReminderType typ, IReadOnlyCollection<Guid> bezugIds, IReadOnlyCollection<DateOnly> tage, CancellationToken ct) =>
        (await db.SentReminders
            .Where(r => r.Type == typ && tage.Contains(r.DayKey) && bezugIds.Contains(r.ReferenceId))
            .Select(r => new ErinnerungsSchluessel(r.Type, r.UserId, r.ReferenceId, r.DayKey))
            .ToListAsync(ct))
        .ToHashSet();

    private async Task<int> VersendeAsync(IEnumerable<FaelligeErinnerung> erinnerungen, CancellationToken ct)
    {
        var gesendet = 0;
        foreach (var e in erinnerungen)
        {
            // Erst merken, dann senden: Der eindeutige Index lässt nur einen Lauf durch.
            var zeile = new SentReminder
            {
                UserId = e.Schluessel.UserId,
                Type = e.Schluessel.Typ,
                ReferenceId = e.Schluessel.BezugId,
                DayKey = e.Schluessel.Tag
            };
            db.SentReminders.Add(zeile);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is DbException { SqlState: EindeutigerIndexVerletzt })
            {
                // Ein anderer Lauf (zweite Instanz, überlappender Tick) war schneller und sendet.
                db.SentReminders.Remove(zeile);
                continue;
            }

            // wichtig bleibt aus: Erinnerungen sind Glocke und Push, keine Mail.
            await notifications.CreateAsync(e.Schluessel.UserId, e.Meldung, e.Link, ct);
            gesendet++;
        }
        return gesendet;
    }
}
