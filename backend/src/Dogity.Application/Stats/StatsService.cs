using System.Globalization;
using Dogity.Application.Abstractions;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tracking;
using Dogity.Domain.Planning;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Stats;

public class StatsService(IApplicationDbContext db, TimeProvider timeProvider) : IStatsService
{
    public async Task<Result<DashboardStatsDto>> GetDashboardAsync(Guid userId, CancellationToken ct = default)
    {
        var dogIds = await db.EigeneHundeIds(userId).ToListAsync(ct);

        // Stichtage in der Zone der Person: Die Tage der Einheiten sind Kalendertage
        // der Person, nicht UTC-Tage.
        var heute = await db.HeuteAsync(userId, timeProvider, ct);

        if (dogIds.Count == 0)
            return Result<DashboardStatsDto>.Success(new DashboardStatsDto(BuildEmptyWeeks(heute), []));

        var cutoff12w = heute.AddDays(-84);
        var cutoff30d = heute.AddDays(-30);

        var recentDates = await db.TrainingSessions
            .Where(s => dogIds.Contains(s.DogId) && s.Date >= cutoff12w)
            .Select(s => s.Date)
            .ToListAsync(ct);

        var weeklyActivity = BuildWeeklyActivity(recentDates, heute);

        var dogs = await db.Dogs
            .Where(d => dogIds.Contains(d.Id))
            .Select(d => new { d.Id, d.Name })
            .AsNoTracking()
            .ToListAsync(ct);

        // Eine Batch-Abfrage je Kennzahl über alle Hunde statt einer
        // Schleife mit mehreren Roundtrips pro Hund (N+1) - bei mehreren
        // Hunden sonst spürbar langsam, gerade auf Mobilfunk.
        var sessionCounts = await db.TrainingSessions
            .Where(s => dogIds.Contains(s.DogId))
            .GroupBy(s => s.DogId)
            .Select(g => new { DogId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.DogId, g => g.Count, ct);

        var sessionsLast30dCounts = await db.TrainingSessions
            .Where(s => dogIds.Contains(s.DogId) && s.Date >= cutoff30d)
            .GroupBy(s => s.DogId)
            .Select(g => new { DogId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.DogId, g => g.Count, ct);

        var activeGoalCounts = await db.Goals
            .Where(g => dogIds.Contains(g.DogId) && g.Status == GoalStatus.Active)
            .GroupBy(g => g.DogId)
            .Select(g => new { DogId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.DogId, g => g.Count, ct);

        var avgRatings = await db.TrainingExercises
            .Where(e => e.TrainingSession!.Date >= cutoff30d && dogIds.Contains(e.TrainingSession.DogId))
            .GroupBy(e => e.TrainingSession!.DogId)
            .Select(g => new { DogId = g.Key, Avg = g.Average(e => (double)e.Rating) })
            .ToDictionaryAsync(g => g.DogId, g => g.Avg, ct);

        var activePlanItems = await db.TrainingPlanItems
            .Where(i => dogIds.Contains(i.TrainingPlan!.Goal!.DogId) && i.TrainingPlan.Goal.Status == GoalStatus.Active && !i.IsRestWeek)
            .Select(i => new { i.Id, DogId = i.TrainingPlan!.Goal!.DogId, i.RepetitionsTarget })
            .ToListAsync(ct);

        var planItemIds = activePlanItems.Select(i => i.Id).ToList();
        var completedCountsByItem = await db.TrainingExercises
            .Where(e => e.TrainingPlanItemId != null && planItemIds.Contains(e.TrainingPlanItemId.Value)
                && e.Success && e.TrainingSession!.DeletedAt == null)
            .GroupBy(e => e.TrainingPlanItemId!.Value)
            .Select(g => new { ItemId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(g => g.ItemId, g => g.Count, ct);

        var planItemsTotalByDog = activePlanItems
            .GroupBy(i => i.DogId)
            .ToDictionary(g => g.Key, g => g.Count());

        var planItemsCompletedByDog = activePlanItems
            .GroupBy(i => i.DogId)
            .ToDictionary(g => g.Key, g => g.Count(i => completedCountsByItem.GetValueOrDefault(i.Id) >= i.RepetitionsTarget));

        var perDog = dogs
            .Select(dog => new DogStatsDto(
                dog.Id,
                dog.Name,
                sessionCounts.GetValueOrDefault(dog.Id),
                sessionsLast30dCounts.GetValueOrDefault(dog.Id),
                activeGoalCounts.GetValueOrDefault(dog.Id),
                avgRatings.TryGetValue(dog.Id, out var avg) ? Math.Round(avg, 1) : null,
                planItemsCompletedByDog.GetValueOrDefault(dog.Id),
                planItemsTotalByDog.GetValueOrDefault(dog.Id)))
            .ToList();

        return Result<DashboardStatsDto>.Success(new DashboardStatsDto(weeklyActivity, perDog));
    }

    public async Task<Result<IReadOnlyList<DogExerciseStatDto>>> GetDogExerciseStatsAsync(Guid userId, Guid dogId, CancellationToken ct = default)
    {
        if (!await db.HasDogAccessAsync(userId, dogId, ct))
            return Result<IReadOnlyList<DogExerciseStatDto>>.NotFound("Hund nicht gefunden.");

        // Nur die für die Aggregation nötigen Felder laden. Der Anzeigename ist
        // die Katalog-Übung oder - bei Freitext-Einträgen (ExerciseId null) -
        // der Freitext selbst; nach diesem Namen wird gruppiert.
        var rows = await db.TrainingExercises
            .Where(e => e.TrainingSession!.DogId == dogId)
            .Select(e => new ExerciseRow(
                e.ExerciseId,
                e.Exercise != null ? e.Exercise.Name : e.FreeTextLabel!,
                e.Exercise != null ? e.Exercise.NameEn : null,
                e.Rating,
                e.Success,
                e.TrainingSession!.Date))
            .AsNoTracking()
            .ToListAsync(ct);

        var geloeschte = await db.UebungenMitGeloeschtenAsync(
            rows.Where(r => r.Name is null && r.ExerciseId is not null).Select(r => r.ExerciseId!.Value), ct);
        rows = rows
            .Select(r => r.Name is null && r.ExerciseId is { } id && geloeschte.TryGetValue(id, out var u)
                ? r with { Name = u.Name, NameEn = u.NameEn }
                : r)
            .ToList();

        var stats = rows
            .GroupBy(r => r.Name)
            .Select(g =>
            {
                var ordered = g.OrderBy(x => x.Date).ToList();
                var count = ordered.Count;
                var avg = ordered.Average(x => (double)x.Rating);
                var successRate = ordered.Count(x => x.Success) / (double)count;

                // Trend nur bei genug Datenpunkten (>= 4): jüngere vs. ältere
                // Hälfte. So wird eine einzelne gute/schlechte Einheit nicht als
                // Trend fehlgedeutet.
                double? trend = null;
                if (count >= 4)
                {
                    var half = count / 2;
                    var older = ordered.Take(half).Average(x => (double)x.Rating);
                    var recent = ordered.Skip(count - half).Average(x => (double)x.Rating);
                    trend = Math.Round(recent - older, 1);
                }

                return new DogExerciseStatDto(
                    g.Key,
                    count,
                    Math.Round(avg, 1),
                    Math.Round(successRate, 2),
                    trend,
                    ordered[^1].Date,
                    // Gruppiert wird nach dem deutschen Namen; eine Gruppe hat
                    // damit höchstens eine englische Bezeichnung.
                    ordered.Select(x => x.NameEn).FirstOrDefault(n => n is not null));
            })
            // Schwächste Übung zuerst - die Reihenfolge ist zugleich die
            // regelbasierte "Fokus"-Empfehlung ohne externe KI.
            .OrderBy(s => s.AvgRating)
            .ThenByDescending(s => s.Count)
            .ToList();

        return Result<IReadOnlyList<DogExerciseStatDto>>.Success(stats);
    }

    public async Task<Result<DogTrackStatsDto>> GetDogTrackStatsAsync(Guid userId, Guid dogId, CancellationToken ct = default)
    {
        if (!await db.HasDogAccessAsync(userId, dogId, ct))
            return Result<DogTrackStatsDto>.NotFound("Hund nicht gefunden.");

        // Nur die Kennzahlen laden - genau dafür sind sie am Ablauf persistiert
        // (die GPS-Punkte selbst bleiben hier außen vor).
        // GpsTrack kennt nur die TrainingSessionId (keine Navigation), daher
        // explizit verknüpfen.
        var rows = await (
            from run in db.GpsWalkRuns
            join track in db.GpsTracks on run.TrackId equals track.Id
            join session in db.TrainingSessions on track.TrainingSessionId equals session.Id
            // Nur Fährten: Ein Mantrailing-Lauf wird mit anderen Grenzen (10/25 m) bewertet, und
            // ein Verlauf, der beides mischt, vergliche Abweichungen, die nicht vergleichbar sind.
            // Bewusst schwere Übungsfährten (ExcludeFromStats) bleiben draußen - mit allem, was an den
            // angezeigten Abläufen hängt (Winkel, Fundquote je Material).
            where run.EvaluatedAt != null && session.DogId == dogId && track.Kind == GpsTrackKind.Faehrte
                && !track.ExcludeFromStats
            orderby session.Date, run.CreatedAt
            select new TrackRunRow(
                run.Id,
                new DogTrackRunDto(
                    session.Date,
                    run.AvgDeviationMeters!.Value,
                    run.OnTrackPercent!.Value,
                    run.ArticlesFound ?? 0,
                    run.ArticlesTotal ?? 0,
                    run.Stops.Count(s => s.Kind == WalkStopKind.Unexplained))))
            .AsNoTracking()
            .ToListAsync(ct);

        if (rows.Count == 0)
            return Result<DogTrackStatsDto>.Success(new DogTrackStatsDto([], null, null, [], []));

        // Anzeige auf die jüngsten 12 Abläufe begrenzen - genug für einen
        // Verlauf, ohne die Karte auf dem Handy zu überfüllen.
        var recentRows = rows.Count > 12 ? rows.Skip(rows.Count - 12).ToList() : rows;
        var recent = recentRows.Select(r => r.Run).ToList();

        double? deviationTrend = null;
        double? onTrackTrend = null;
        if (recent.Count >= 4)
        {
            var half = recent.Count / 2;
            deviationTrend = Math.Round(
                recent.Skip(recent.Count - half).Average(r => r.AvgDeviationMeters)
                - recent.Take(half).Average(r => r.AvgDeviationMeters), 1);
            onTrackTrend = Math.Round(
                recent.Skip(recent.Count - half).Average(r => r.OnTrackPercent)
                - recent.Take(half).Average(r => r.OnTrackPercent), 1);
        }

        var runs = recent
            .Select(r => r with { AvgDeviationMeters = Math.Round(r.AvgDeviationMeters, 1), OnTrackPercent = Math.Round(r.OnTrackPercent, 0) })
            .ToList();

        // Winkel der angezeigten Abläufe. Nur erreichte zählen: Ein Winkel, den der Hund nie sah,
        // sagt nichts darüber, ob er ihn sauber kann.
        var recentIds = recentRows.Select(r => r.RunId).ToList();
        var winkel = await db.GpsWalkRunCorners
            .Where(c => recentIds.Contains(c.WalkRunId) && c.Reached)
            .Select(c => new { c.Direction, c.Sharp, c.Overshot })
            .AsNoTracking()
            .ToListAsync(ct);

        var gruppen = new List<DogTrackCornerGroupDto>();
        foreach (var (gruppe, ueberschossen) in new (CornerGroup, List<bool>)[]
                 {
                     (CornerGroup.Left, winkel.Where(w => w.Direction == CornerDirection.Left).Select(w => w.Overshot).ToList()),
                     (CornerGroup.Right, winkel.Where(w => w.Direction == CornerDirection.Right).Select(w => w.Overshot).ToList()),
                     (CornerGroup.Sharp, winkel.Where(w => w.Sharp).Select(w => w.Overshot).ToList()),
                 })
        {
            if (ueberschossen.Count < MinErreichteWinkel) continue;
            gruppen.Add(new DogTrackCornerGroupDto(
                gruppe, ueberschossen.Count, (int)Math.Round(ueberschossen.Count(u => !u) * 100.0 / ueberschossen.Count)));
        }

        // Fundquote je Material: nur Gegenstände mit Material UND Ergebnis-Angabe (eine Zeile gibt es
        // nur mit Angabe). Für eine Auswertung auf demselben Zeitraum wie die Winkel: die angezeigten Abläufe.
        var bewertet = await (
            from angabe in db.GpsWalkRunArticles
            join punkt in db.GpsPoints on angabe.PointId equals punkt.Id
            where recentIds.Contains(angabe.WalkRunId) && punkt.Material != null
            select new { Material = punkt.Material!, angabe.Result })
            .AsNoTracking()
            .ToListAsync(ct);

        var reihenfolge = GegenstandsMaterial.Alle.ToList();
        var materialien = bewertet
            .GroupBy(b => b.Material)
            .Where(g => g.Count() >= MinGegenstaendeJeMaterial)
            .OrderBy(g => reihenfolge.IndexOf(g.Key))
            .Select(g => new DogTrackMaterialDto(
                g.Key, g.Count(), (int)Math.Round(g.Count(b => b.Result != ArticleResult.Missed) * 100.0 / g.Count())))
            .ToList();

        // Verleitungen der angezeigten Abläufe, wie die Winkel nur erreichte.
        var verleitungen = await db.GpsWalkRunDistractions
            .Where(d => recentIds.Contains(d.WalkRunId) && d.Reached)
            .AsNoTracking()
            .Select(d => d.Held)
            .ToListAsync(ct);
        var verleitungsStand = verleitungen.Count >= MinErreichteVerleitungen
            ? new DogTrackDistractionsDto(verleitungen.Count, verleitungen.Count(h => h))
            : null;

        var bedingungen = await LadeBedingungenAsync(userId, dogId, ct);

        return Result<DogTrackStatsDto>.Success(new DogTrackStatsDto(runs, deviationTrend, onTrackTrend, gruppen, materialien, verleitungsStand, bedingungen));
    }

    /// <summary>
    /// Ab so vielen erreichten Verleitungen zeigt die Entwicklung "gehalten: x von y". Darunter wäre "1 von 2"
    /// eine Aussage, die nichts trägt.
    /// </summary>
    public const int MinErreichteVerleitungen = 3;

    /// <summary>Zeitraum des Vergleichs nach Bedingungen: ein Jahr, damit Jahreszeiten (Temperatur, Boden) mitzählen.</summary>
    public const int BedingungenTage = 365;

    /// <summary>Eine Gruppe der Bedingungen erscheint erst ab so vielen Abläufen.</summary>
    public const int MinAblaeufeJeGruppe = 3;

    /// <summary>
    /// Fundquote und Anteil sauberer Winkel einer Gruppe zeigen sich erst ab so vielen bewerteten Gegenständen bzw.
    /// erreichten Winkeln - wie bei Material und Winkelgruppen; "100 % von 1" trägt nichts.
    /// </summary>
    public const int MinAngabenJeGruppe = 3;

    /// <summary>"Was auffällt": höchstens so viele Sätze.</summary>
    public const int MaxBefunde = 3;

    /// <summary>Ø Abweichung muss sich um mindestens so viele Meter UND so viel (Anteil am besseren Wert) unterscheiden.</summary>
    public const double BefundAbweichungMeter = 1.0;
    public const double BefundAbweichungAnteil = 0.30;

    /// <summary>Die Fundquote muss sich um mindestens so viele Prozentpunkte unterscheiden.</summary>
    public const double BefundFundquotePunkte = 25.0;

    private async Task<DogTrackConditionsDto?> LadeBedingungenAsync(Guid userId, Guid dogId, CancellationToken ct)
    {
        var ab = (await db.HeuteAsync(userId, timeProvider, ct)).AddDays(-BedingungenTage);
        // Dieselben Abläufe wie die Entwicklung (nur Fährte, nicht aus der Entwicklung genommen), aber ein Jahr
        // statt der jüngsten zwölf. Die Liegezeit: die am Track hinterlegte, sonst Ende des Legens bis zum ersten
        // Ablaufpunkt - die Zahl, die die App als Liegezeit zeigt (neue Fährten tragen kein AgeMinutes).
        var zeilen = await (
            from run in db.GpsWalkRuns
            join track in db.GpsTracks on run.TrackId equals track.Id
            join session in db.TrainingSessions on track.TrainingSessionId equals session.Id
            where run.EvaluatedAt != null && session.DogId == dogId && track.Kind == GpsTrackKind.Faehrte
                && !track.ExcludeFromStats && session.Date >= ab
            select new
            {
                RunId = run.Id,
                Abweichung = run.AvgDeviationMeters,
                track.Surface,
                track.GroundCondition,
                track.SearchTemperatureC,
                track.LaidTemperatureC,
                track.SearchWindSpeedKmh,
                track.AgeMinutes,
                Start = db.GpsWalkPoints.Where(p => p.WalkRunId == run.Id).Min(p => (DateTimeOffset?)p.Timestamp),
                LegenEnde = db.GpsPoints
                    .Where(p => p.TrackId == track.Id && p.PointType != GpsPointType.Manual)
                    .Max(p => (DateTimeOffset?)p.Timestamp)
            })
            .AsNoTracking()
            .ToListAsync(ct);
        if (zeilen.Count < MinAblaeufeJeGruppe) return null;

        var ids = zeilen.Select(z => z.RunId).ToList();
        var angaben = (await db.GpsWalkRunArticles
                .Where(a => ids.Contains(a.WalkRunId))
                .Select(a => new { a.WalkRunId, a.Result })
                .AsNoTracking()
                .ToListAsync(ct))
            .ToLookup(a => a.WalkRunId, a => a.Result);
        var winkel = (await db.GpsWalkRunCorners
                .Where(c => ids.Contains(c.WalkRunId) && c.Reached)
                .Select(c => new { c.WalkRunId, c.Overshot })
                .AsNoTracking()
                .ToListAsync(ct))
            .ToLookup(c => c.WalkRunId, c => c.Overshot);

        var laeufe = zeilen
            .Where(z => z.Abweichung is not null)
            .Select(z => new BedingungsAblauf(
                z.Abweichung!.Value,
                z.Surface,
                z.GroundCondition,
                z.SearchTemperatureC ?? z.LaidTemperatureC,
                z.SearchWindSpeedKmh,
                z.AgeMinutes ?? (z.Start is { } start && z.LegenEnde is { } ende && start >= ende
                    ? (int)Math.Round((start - ende).TotalMinutes)
                    : null),
                angaben[z.RunId].Count(),
                angaben[z.RunId].Count(r => r != ArticleResult.Missed),
                winkel[z.RunId].Count(),
                winkel[z.RunId].Count(ueberschossen => !ueberschossen)))
            .ToList();

        return BerechneBedingungen(laeufe);
    }

    /// <summary>Ein ausgewerteter Fährten-Ablauf mit den Merkmalen, nach denen die Bedingungen verglichen werden.</summary>
    public record BedingungsAblauf(
        double AvgDeviationMeters,
        string? Surface,
        string? GroundCondition,
        double? TemperatureC,
        double? WindKmh,
        int? AgeMinutes,
        int ArticlesRated,
        int ArticlesFound,
        int CornersReached,
        int CornersClean);

    /// <summary>
    /// Teilt die Abläufe nach Untergrund, Bodenzustand, Temperatur, Wind und Liegezeit in Gruppen und vergleicht sie.
    /// Rein, ohne Datenbank. Ein fehlender Wert nimmt den Ablauf aus diesem Merkmal heraus (nie als 0); ein Untergrund
    /// mit mehreren Werten zählt in jeder Gruppe. Eine Gruppe braucht <see cref="MinAblaeufeJeGruppe"/> Abläufe, ein Merkmal
    /// zwei solche Gruppen. Null, wenn kein Merkmal übrig bleibt.
    /// </summary>
    public static DogTrackConditionsDto? BerechneBedingungen(IReadOnlyList<BedingungsAblauf> laeufe)
    {
        var merkmale = new List<DogTrackConditionFeatureDto>();
        void Merkmal(ConditionFeature feature, Func<BedingungsAblauf, IEnumerable<string>> schluessel, string[]? reihenfolge)
        {
            var gruppen = laeufe
                .SelectMany(l => schluessel(l).Distinct().Select(k => (Key: k, Lauf: l)))
                .GroupBy(x => x.Key)
                .Where(g => g.Count() >= MinAblaeufeJeGruppe)
                .Select(g => GruppeAus(g.Key, g.Select(x => x.Lauf).ToList()));
            // Feste Reihenfolge der Bereiche (klein bis groß); Begriffe nach Häufigkeit, dann Name.
            var geordnet = (reihenfolge is null
                ? gruppen.OrderByDescending(g => g.Runs).ThenBy(g => g.Key, StringComparer.Ordinal)
                : gruppen.OrderBy(g => Array.IndexOf(reihenfolge, g.Key))).ToList();
            if (geordnet.Count >= 2) merkmale.Add(new DogTrackConditionFeatureDto(feature, geordnet));
        }

        Merkmal(ConditionFeature.Surface, l => Begriffe(l.Surface), null);
        Merkmal(ConditionFeature.Ground, l => Begriffe(l.GroundCondition), null);
        Merkmal(ConditionFeature.Temperature, l => l.TemperatureC is { } t ? [TemperaturBereich(t)] : [], TemperaturBereiche);
        Merkmal(ConditionFeature.Wind, l => l.WindKmh is { } w ? [WindBereich(w)] : [], WindBereiche);
        Merkmal(ConditionFeature.Age, l => l.AgeMinutes is { } a ? [LiegezeitBereich(a)] : [], LiegezeitBereiche);

        if (merkmale.Count == 0) return null;
        return new DogTrackConditionsDto(merkmale, Befunde(merkmale));
    }

    private static readonly string[] TemperaturBereiche = ["lt5", "5-15", "15-25", "gt25"];
    private static readonly string[] WindBereiche = ["lt10", "10-20", "gt20"];
    private static readonly string[] LiegezeitBereiche = ["lt30", "30-59", "60-119", "120-179", "ge180"];

    // Untere Grenze gehört zum Bereich ("5-15" = ab 5 bis unter 15), nur der oberste Bereich der Temperatur und
    // des Winds ist "über": 25 °C zählt noch zu "15-25", 20 km/h zu "10-20".
    private static string TemperaturBereich(double c) => c < 5 ? "lt5" : c < 15 ? "5-15" : c <= 25 ? "15-25" : "gt25";

    private static string WindBereich(double kmh) => kmh < 10 ? "lt10" : kmh <= 20 ? "10-20" : "gt20";

    private static string LiegezeitBereich(int minuten) =>
        minuten < 30 ? "lt30" : minuten < 60 ? "30-59" : minuten < 120 ? "60-119" : minuten < 180 ? "120-179" : "ge180";

    /// <summary>Die Begriffe einer Mehrfachauswahl ("Wiese, Acker"), ohne Leere.</summary>
    private static IEnumerable<string> Begriffe(string? text) =>
        (text ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);

    private static DogTrackConditionGroupDto GruppeAus(string key, IReadOnlyList<BedingungsAblauf> laeufe)
    {
        var bewertet = laeufe.Sum(l => l.ArticlesRated);
        var erreicht = laeufe.Sum(l => l.CornersReached);
        return new DogTrackConditionGroupDto(
            key,
            laeufe.Count,
            Math.Round(laeufe.Average(l => l.AvgDeviationMeters), 1),
            bewertet >= MinAngabenJeGruppe ? (int)Math.Round(laeufe.Sum(l => l.ArticlesFound) * 100.0 / bewertet) : null,
            erreicht >= MinAngabenJeGruppe ? (int)Math.Round(laeufe.Sum(l => l.CornersClean) * 100.0 / erreicht) : null);
    }

    /// <summary>
    /// "Was auffällt": je Merkmal die beste gegen die schwächste Gruppe. Abweichung: Unterschied mindestens
    /// <see cref="BefundAbweichungMeter"/> UND <see cref="BefundAbweichungAnteil"/> des besseren Werts; Fundquote: mindestens
    /// <see cref="BefundFundquotePunkte"/> Prozentpunkte. Je Merkmal höchstens ein Befund (der größere), insgesamt
    /// <see cref="MaxBefunde"/>, der größte Unterschied zuerst (relativ gemessen: Abweichung als Anteil, Fundquote in Punkten/100).
    /// </summary>
    private static List<DogTrackConditionNoteDto> Befunde(IReadOnlyList<DogTrackConditionFeatureDto> merkmale)
    {
        var befunde = new List<(DogTrackConditionNoteDto Note, double Groesse)>();
        foreach (var merkmal in merkmale)
        {
            var kandidaten = new List<(DogTrackConditionNoteDto Note, double Groesse)>();

            var besteAbweichung = merkmal.Groups.MinBy(g => g.AvgDeviationMeters)!;
            var schwaechsteAbweichung = merkmal.Groups.MaxBy(g => g.AvgDeviationMeters)!;
            var unterschied = schwaechsteAbweichung.AvgDeviationMeters - besteAbweichung.AvgDeviationMeters;
            if (unterschied >= BefundAbweichungMeter && unterschied >= BefundAbweichungAnteil * besteAbweichung.AvgDeviationMeters)
            {
                kandidaten.Add((new DogTrackConditionNoteDto(
                    merkmal.Feature, ConditionMetric.Deviation,
                    besteAbweichung.Key, besteAbweichung.AvgDeviationMeters,
                    schwaechsteAbweichung.Key, schwaechsteAbweichung.AvgDeviationMeters),
                    unterschied / besteAbweichung.AvgDeviationMeters));
            }

            var mitQuote = merkmal.Groups.Where(g => g.FoundPercent is not null).ToList();
            if (mitQuote.Count >= 2)
            {
                var beste = mitQuote.MaxBy(g => g.FoundPercent)!;
                var schwaechste = mitQuote.MinBy(g => g.FoundPercent)!;
                var punkte = beste.FoundPercent!.Value - schwaechste.FoundPercent!.Value;
                if (punkte >= BefundFundquotePunkte)
                {
                    kandidaten.Add((new DogTrackConditionNoteDto(
                        merkmal.Feature, ConditionMetric.FoundRate,
                        beste.Key, beste.FoundPercent.Value,
                        schwaechste.Key, schwaechste.FoundPercent.Value),
                        punkte / 100.0));
                }
            }

            if (kandidaten.Count > 0) befunde.Add(kandidaten.MaxBy(k => k.Groesse));
        }

        return befunde.OrderByDescending(b => b.Groesse).Take(MaxBefunde).Select(b => b.Note).ToList();
    }

    /// <summary>
    /// Ab so vielen bewerteten Gegenständen eines Materials zeigt die Entwicklung seine Fundquote.
    /// Darunter wäre "100 % von 2" eine Aussage, die nichts trägt.
    /// </summary>
    public const int MinGegenstaendeJeMaterial = 3;

    /// <summary>
    /// Ab so vielen erreichten Winkeln zeigt die Entwicklung eine Gruppe (links / rechts / spitz).
    /// Darunter wäre "100 % von 2" eine Aussage, die nichts trägt.
    /// </summary>
    public const int MinErreichteWinkel = 3;

    private record TrackRunRow(Guid RunId, DogTrackRunDto Run);

    private record ExerciseRow(Guid? ExerciseId, string Name, string? NameEn, int Rating, bool Success, DateOnly Date);

    private static IReadOnlyList<WeeklyActivityDto> BuildWeeklyActivity(List<DateOnly> dates, DateOnly heute)
    {
        var grouped = dates
            .GroupBy(d => (
                Year: ISOWeek.GetYear(d.ToDateTime(TimeOnly.MinValue)),
                Week: ISOWeek.GetWeekOfYear(d.ToDateTime(TimeOnly.MinValue))))
            .ToDictionary(g => g.Key, g => g.Count());

        var weeks = new List<WeeklyActivityDto>();
        for (int i = 11; i >= 0; i--)
        {
            var weekDate = heute.AddDays(-7 * i).ToDateTime(TimeOnly.MinValue);
            var year = ISOWeek.GetYear(weekDate);
            var week = ISOWeek.GetWeekOfYear(weekDate);
            grouped.TryGetValue((year, week), out var count);
            weeks.Add(new WeeklyActivityDto($"{year}-KW{week:D2}", count));
        }
        return weeks;
    }

    private static IReadOnlyList<WeeklyActivityDto> BuildEmptyWeeks(DateOnly heute)
    {
        var weeks = new List<WeeklyActivityDto>();
        for (int i = 11; i >= 0; i--)
        {
            var weekDate = heute.AddDays(-7 * i).ToDateTime(TimeOnly.MinValue);
            var year = ISOWeek.GetYear(weekDate);
            var week = ISOWeek.GetWeekOfYear(weekDate);
            weeks.Add(new WeeklyActivityDto($"{year}-KW{week:D2}", 0));
        }
        return weeks;
    }

    /// <inheritdoc />
    public async Task<Result<DogConditionStatsDto>> GetDogConditionStatsAsync(
        Guid userId, Guid dogId, CancellationToken ct = default)
    {
        if (!await db.HasDogAccessAsync(userId, dogId, ct))
            return Result<DogConditionStatsDto>.NotFound("Hund nicht gefunden.");

        // Eine Abfrage über alle Einheiten des Hundes: die Auswertung braucht
        // ohnehin ALLE Tage, um zu wissen, an welchen davor trainiert wurde.
        var einheiten = await db.TrainingSessions
            .Where(s => s.DogId == dogId)
            .Select(s => new SessionRow(
                s.Date,
                s.Condition,
                s.Exercises.Count,
                s.Exercises.Count == 0 ? (double?)null : s.Exercises.Average(e => (double)e.Rating),
                s.Exercises.Count == 0 ? (double?)null : s.Exercises.Count(e => e.Success) / (double)s.Exercises.Count))
            .AsNoTracking()
            .ToListAsync(ct);

        var nachVerfassung = einheiten
            .Where(e => e.Condition is not null)
            .GroupBy(e => e.Condition!.Value)
            .OrderBy(g => g.Key)
            .Select(g => new ConditionRatingDto(
                g.Key,
                g.Count(),
                Mittel(g.Select(e => e.AvgRating)),
                Mittel(g.Select(e => e.SuccessRate))))
            .ToList();

        return Result<DogConditionStatsDto>.Success(new DogConditionStatsDto(
            nachVerfassung,
            NachTrainingsdichte(einheiten),
            einheiten.Count(e => e.Condition is not null),
            einheiten.Count));
    }

    /// <summary>
    /// Gruppiert die Einheiten danach, wie viele Tage unmittelbar davor schon
    /// trainiert wurde: 0 (Pause am Vortag), 1, oder 2 und mehr am Stück.
    ///
    /// Gezählt werden zusammenhängende Trainingstage direkt vor dem Tag - nicht
    /// "Trainings der letzten drei Tage". Genau danach fragt man sich im
    /// Alltag: "der dritte Tag in Folge, kein Wunder".
    /// </summary>
    private static IReadOnlyList<TrainingDensityDto> NachTrainingsdichte(List<SessionRow> einheiten)
    {
        var tage = einheiten.Select(e => e.Date).ToHashSet();

        int VortageAmStueck(DateOnly tag)
        {
            var anzahl = 0;
            var vorher = tag.AddDays(-1);
            // Bei zwei ist Schluss: mehr Stufen würden die Gruppen so klein
            // machen, dass der Schnitt nichts mehr aussagt.
            while (anzahl < 2 && tage.Contains(vorher))
            {
                anzahl++;
                vorher = vorher.AddDays(-1);
            }
            return anzahl;
        }

        return einheiten
            .GroupBy(e => VortageAmStueck(e.Date))
            .OrderBy(g => g.Key)
            .Select(g => new TrainingDensityDto(
                g.Key,
                g.Count(),
                Mittel(g.Select(e => e.AvgRating)),
                Anteil(g, e => e.Condition is DogCondition.Tired or DogCondition.Stressed)))
            .ToList();
    }

    /// <summary>Mittelwert über die vorhandenen Werte; null, wenn keiner da ist.</summary>
    private static double? Mittel(IEnumerable<double?> werte)
    {
        var vorhanden = werte.Where(w => w is not null).Select(w => w!.Value).ToList();
        return vorhanden.Count == 0 ? null : Math.Round(vorhanden.Average(), 2);
    }

    /// <summary>
    /// Anteil innerhalb der Einheiten MIT angegebener Verfassung. Einheiten
    /// ohne Angabe bleiben außen vor - sonst sähe ein Hund umso ausgeglichener
    /// aus, je seltener jemand etwas eingetragen hat.
    /// </summary>
    private static double? Anteil(IEnumerable<SessionRow> gruppe, Func<SessionRow, bool> trifftZu)
    {
        var mitAngabe = gruppe.Where(e => e.Condition is not null).ToList();
        return mitAngabe.Count == 0 ? null : Math.Round(mitAngabe.Count(trifftZu) / (double)mitAngabe.Count, 2);
    }

    private sealed record SessionRow(
        DateOnly Date, DogCondition? Condition, int ExerciseCount, double? AvgRating, double? SuccessRate);

}