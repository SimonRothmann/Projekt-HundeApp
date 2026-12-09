using Dogity.Application.Stats;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Dogs;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using static Dogity.Application.Stats.StatsService;

namespace Dogity.Application.Tests.Stats;

/// <summary>
/// Paket F5, Bedingungen vergleichen: Gruppenbildung, Mindestzahlen, fehlende Werte, "Was auffällt" und
/// die Verleitungen in der Entwicklung des Hundes.
/// </summary>
public class FaehrtenBedingungenTests
{
    private static BedingungsAblauf Lauf(
        double abweichung, string? untergrund = null, string? boden = null, double? temperatur = null,
        double? wind = null, int? minuten = null, int bewertet = 0, int gefunden = 0, int winkel = 0, int sauber = 0) =>
        new(abweichung, untergrund, boden, temperatur, wind, minuten, bewertet, gefunden, winkel, sauber);

    private static List<BedingungsAblauf> Mal(int n, Func<int, BedingungsAblauf> lauf) => Enumerable.Range(0, n).Select(lauf).ToList();

    // ---- Gruppen ----

    [Fact]
    public void GruppeErstAbDreiAblaeufen_MerkmalErstMitZweiGruppen()
    {
        var laeufe = Mal(3, _ => Lauf(2, "Wiese")).Concat(Mal(2, _ => Lauf(4, "Acker"))).ToList();

        // Nur Wiese hat drei Abläufe: ein Merkmal braucht zwei solche Gruppen.
        Assert.Null(BerechneBedingungen(laeufe));

        laeufe.Add(Lauf(4, "Acker"));
        var ergebnis = BerechneBedingungen(laeufe)!;

        var untergrund = Assert.Single(ergebnis.Features, f => f.Feature == ConditionFeature.Surface);
        // Gleich viele Abläufe: nach Name.
        Assert.Equal(["Acker", "Wiese"], untergrund.Groups.Select(g => g.Key));
        Assert.Equal([3, 3], untergrund.Groups.Select(g => g.Runs));
        Assert.Equal(4, untergrund.Groups[0].AvgDeviationMeters);
        Assert.Equal(2, untergrund.Groups[1].AvgDeviationMeters);
    }

    [Fact]
    public void MehrereUntergruende_ZaehlenInJederGruppe()
    {
        var laeufe = Mal(3, _ => Lauf(2, "Wiese, Acker")).Concat(Mal(3, _ => Lauf(3, "Acker"))).ToList();

        var untergrund = Assert.Single(BerechneBedingungen(laeufe)!.Features);

        // Acker: alle sechs, Wiese: die drei Mischfährten.
        Assert.Equal(6, untergrund.Groups.Single(g => g.Key == "Acker").Runs);
        Assert.Equal(3, untergrund.Groups.Single(g => g.Key == "Wiese").Runs);
    }

    [Fact]
    public void FehlendeWerte_ZaehlenNieAlsNullUndInKeineGruppe()
    {
        // Drei Abläufe ohne Temperatur sind keine Gruppe "unter 5 Grad"; ohne Bodenzustand keine Gruppe "".
        var laeufe = Mal(3, _ => Lauf(2, temperatur: 3)).Concat(Mal(3, _ => Lauf(2, temperatur: 10))).Concat(Mal(6, _ => Lauf(9))).ToList();

        var ergebnis = BerechneBedingungen(laeufe)!;

        var temperatur = Assert.Single(ergebnis.Features);
        Assert.Equal(ConditionFeature.Temperature, temperatur.Feature);
        Assert.Equal(["lt5", "5-15"], temperatur.Groups.Select(g => g.Key));
        Assert.Equal([3, 3], temperatur.Groups.Select(g => g.Runs));
        Assert.DoesNotContain(ergebnis.Features, f => f.Feature is ConditionFeature.Ground or ConditionFeature.Wind or ConditionFeature.Age);
    }

    [Theory]
    [InlineData(4.9, "lt5")]
    [InlineData(5.0, "5-15")]
    [InlineData(14.9, "5-15")]
    [InlineData(15.0, "15-25")]
    [InlineData(25.0, "15-25")]
    [InlineData(25.1, "gt25")]
    public void Temperaturbereiche(double grad, string erwartet)
    {
        var laeufe = Mal(3, _ => Lauf(2, temperatur: grad)).Concat(Mal(3, _ => Lauf(2, temperatur: 100))).Concat(Mal(3, _ => Lauf(2, temperatur: -10))).ToList();

        var temperatur = BerechneBedingungen(laeufe)!.Features.Single();

        Assert.Contains(temperatur.Groups, g => g.Key == erwartet);
    }

    [Theory]
    [InlineData(9.9, "lt10")]
    [InlineData(10.0, "10-20")]
    [InlineData(20.0, "10-20")]
    [InlineData(20.1, "gt20")]
    public void Windbereiche(double kmh, string erwartet)
    {
        var laeufe = Mal(3, _ => Lauf(2, wind: kmh)).Concat(Mal(3, _ => Lauf(2, wind: 100))).Concat(Mal(3, _ => Lauf(2, wind: 0))).ToList();

        Assert.Contains(BerechneBedingungen(laeufe)!.Features.Single().Groups, g => g.Key == erwartet);
    }

    [Theory]
    [InlineData(29, "lt30")]
    [InlineData(30, "30-59")]
    [InlineData(59, "30-59")]
    [InlineData(60, "60-119")]
    [InlineData(119, "60-119")]
    [InlineData(120, "120-179")]
    [InlineData(179, "120-179")]
    [InlineData(180, "ge180")]
    public void Liegezeitbereiche(int minuten, string erwartet)
    {
        var laeufe = Mal(3, _ => Lauf(2, minuten: minuten)).Concat(Mal(3, _ => Lauf(2, minuten: 1000))).Concat(Mal(3, _ => Lauf(2, minuten: 0))).ToList();

        Assert.Contains(BerechneBedingungen(laeufe)!.Features.Single().Groups, g => g.Key == erwartet);
    }

    [Fact]
    public void FundquoteUndWinkel_ErstAbDreiAngaben_SonstNull()
    {
        // Wiese: 3 Abläufe mit zusammen 4 bewerteten Gegenständen (3 gefunden) und 4 erreichten Winkeln (3 sauber) = 75 %.
        // Acker: nur 2 bewertete Gegenstände und 2 Winkel - zu wenig für eine Zahl.
        var laeufe = new List<BedingungsAblauf>
        {
            Lauf(2, "Wiese", bewertet: 2, gefunden: 1, winkel: 2, sauber: 1),
            Lauf(2, "Wiese", bewertet: 1, gefunden: 1, winkel: 1, sauber: 1),
            Lauf(2, "Wiese", bewertet: 1, gefunden: 1, winkel: 1, sauber: 1),
            Lauf(4, "Acker", bewertet: 2, gefunden: 2, winkel: 2, sauber: 2),
            Lauf(4, "Acker"),
            Lauf(4, "Acker"),
        };

        var gruppen = BerechneBedingungen(laeufe)!.Features.Single().Groups;

        Assert.Equal(75, gruppen.Single(g => g.Key == "Wiese").FoundPercent);
        Assert.Equal(75, gruppen.Single(g => g.Key == "Wiese").CleanCornerPercent);
        Assert.Null(gruppen.Single(g => g.Key == "Acker").FoundPercent);
        Assert.Null(gruppen.Single(g => g.Key == "Acker").CleanCornerPercent);
    }

    // ---- Was auffällt ----

    [Fact]
    public void Abweichung_MeterUndProzentMuessenBeideErreichtSein()
    {
        // 1,0 m Unterschied, aber nur 20 %: kein Satz.
        var wenig = Mal(3, _ => Lauf(5, "Wiese")).Concat(Mal(3, _ => Lauf(6, "Acker"))).ToList();
        Assert.Empty(BerechneBedingungen(wenig)!.Notes);

        // 30 % aber nur 0,6 m: kein Satz.
        var klein = Mal(3, _ => Lauf(2, "Wiese")).Concat(Mal(3, _ => Lauf(2.6, "Acker"))).ToList();
        Assert.Empty(BerechneBedingungen(klein)!.Notes);

        // 1,7 m und 81 %: ein Satz mit Beste gegen Schwächste.
        var viel = Mal(3, _ => Lauf(2.1, "Wiese")).Concat(Mal(3, _ => Lauf(3.8, "Acker"))).ToList();
        var satz = Assert.Single(BerechneBedingungen(viel)!.Notes);
        Assert.Equal(ConditionFeature.Surface, satz.Feature);
        Assert.Equal(ConditionMetric.Deviation, satz.Metric);
        Assert.Equal(("Wiese", 2.1, "Acker", 3.8), (satz.BestKey, satz.BestValue, satz.WorstKey, satz.WorstValue));
    }

    [Fact]
    public void Fundquote_ErstAbFuenfundzwanzigProzentpunkten()
    {
        // 100 gegen 75 Prozent: genau 25 Punkte, die Abweichung ist gleich - ein Satz zur Fundquote.
        var genau = Mal(3, _ => Lauf(2, "Wiese", bewertet: 4, gefunden: 4)).Concat(Mal(3, _ => Lauf(2, "Acker", bewertet: 4, gefunden: 3))).ToList();
        var satz = Assert.Single(BerechneBedingungen(genau)!.Notes);
        Assert.Equal(ConditionMetric.FoundRate, satz.Metric);
        Assert.Equal(("Wiese", 100.0, "Acker", 75.0), (satz.BestKey, satz.BestValue, satz.WorstKey, satz.WorstValue));

        // 100 gegen 76 Prozent: 24 Punkte, kein Satz.
        var knapp = Mal(3, _ => Lauf(2, "Wiese", bewertet: 25, gefunden: 25)).Concat(Mal(3, _ => Lauf(2, "Acker", bewertet: 25, gefunden: 19))).ToList();
        Assert.Empty(BerechneBedingungen(knapp)!.Notes);
    }

    [Fact]
    public void HoechstensDreiSaetze_GroessterUnterschiedZuerst_JeMerkmalEiner()
    {
        // Vier Merkmale mit Unterschied; je Merkmal ein Satz (hier Abweichung), der größte Anteil zuerst.
        // Untergrund 2 -> 3 (50 %), Boden 2 -> 4 (100 %), Temperatur 2 -> 5 (150 %), Wind 2 -> 3,5 (75 %).
        var laeufe = new List<BedingungsAblauf>();
        laeufe.AddRange(Mal(3, _ => Lauf(2, "Wiese", "trocken", 20, 5)));
        laeufe.AddRange(Mal(3, _ => Lauf(3, "Acker", "feucht", 3, 15)));
        laeufe.AddRange(Mal(3, _ => Lauf(2, "Wiese", "trocken", 20, 5)));
        laeufe.AddRange(Mal(3, _ => Lauf(4, "Acker", "nass", 3, 25)));

        var saetze = BerechneBedingungen(laeufe)!.Notes;

        Assert.True(saetze.Count <= MaxBefunde);
        Assert.Equal(saetze.OrderByDescending(s => (s.WorstValue - s.BestValue) / s.BestValue).Select(s => s.Feature), saetze.Select(s => s.Feature));
        Assert.Equal(saetze.Count, saetze.Select(s => s.Feature).Distinct().Count());
    }

    // ---- Service: ein Jahr, Ausschluss, Liegezeit aus den Punkten, Verleitungen ----

    private sealed record Welt2(StatsService Dienst, Guid Nutzer, Guid Hund, Infrastructure.Persistence.ApplicationDbContext Db);

    private static Welt2 Aufbauen()
    {
        var db = InMemoryDbContext.Create();
        var nutzer = Guid.NewGuid();
        var hund = new Dog { Name = "Rex" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = nutzer });
        return new Welt2(new StatsService(db, TimeProvider.System), nutzer, hund.Id, db);
    }

    private static GpsWalkRun Ablauf(Welt2 w, DateOnly tag, string untergrund, double abweichung, bool ausgenommen = false, GpsTrackKind art = GpsTrackKind.Faehrte)
    {
        var einheit = new TrainingSession { UserId = w.Nutzer, DogId = w.Hund, Date = tag, DurationMinutes = 30 };
        var spur = new GpsTrack { TrainingSessionId = einheit.Id, Surface = untergrund, ExcludeFromStats = ausgenommen, Kind = art };
        var lauf = new GpsWalkRun { TrackId = spur.Id, AvgDeviationMeters = abweichung, OnTrackPercent = 90, EvaluatedAt = DateTimeOffset.UtcNow };
        w.Db.TrainingSessions.Add(einheit);
        w.Db.GpsTracks.Add(spur);
        w.Db.GpsWalkRuns.Add(lauf);
        return lauf;
    }

    [Fact]
    public async Task NurFaehrtenDesLetztenJahresOhneAusgenommene_UndDieSaetzeKommenAnsOberflaeche()
    {
        var w = Aufbauen();
        var heute = DateOnly.FromDateTime(DateTime.UtcNow);
        for (var i = 0; i < 3; i++) Ablauf(w, heute.AddDays(-10 - i), "Wiese", 2.1);
        for (var i = 0; i < 3; i++) Ablauf(w, heute.AddDays(-20 - i), "Acker", 3.8);
        // Draußen: zu alt, ausgenommen, Mantrailing.
        for (var i = 0; i < 5; i++) Ablauf(w, heute.AddDays(-400 - i), "Sand", 9);
        for (var i = 0; i < 5; i++) Ablauf(w, heute.AddDays(-5 - i), "Wald", 9, ausgenommen: true);
        for (var i = 0; i < 5; i++) Ablauf(w, heute.AddDays(-5 - i), "Park", 9, art: GpsTrackKind.Mantrailing);
        await w.Db.SaveChangesAsync();

        var bedingungen = (await w.Dienst.GetDogTrackStatsAsync(w.Nutzer, w.Hund)).Value!.Conditions!;

        var untergrund = Assert.Single(bedingungen.Features);
        Assert.Equal(["Acker", "Wiese"], untergrund.Groups.Select(g => g.Key).Order());
        Assert.Single(bedingungen.Notes);
    }

    [Fact]
    public async Task LiegezeitOhneAgeMinutes_KommtAusDenPunkten()
    {
        var w = Aufbauen();
        var heute = DateOnly.FromDateTime(DateTime.UtcNow);
        var ende = new DateTimeOffset(2026, 11, 1, 10, 0, 0, TimeSpan.Zero);
        // Drei Abläufe 20 Minuten nach dem Legen, drei 100 Minuten danach.
        foreach (var (minuten, abweichung) in new[] { (20, 2.0), (100, 2.0) })
        {
            for (var i = 0; i < 3; i++)
            {
                var lauf = Ablauf(w, heute.AddDays(-3 - i), "Wiese", abweichung);
                w.Db.GpsPoints.Add(new GpsPoint { TrackId = lauf.TrackId, Latitude = 50, Longitude = 8, Timestamp = ende, PointType = GpsPointType.Automatic });
                w.Db.GpsWalkPoints.Add(new GpsWalkPoint { WalkRunId = lauf.Id, Latitude = 50, Longitude = 8, Timestamp = ende.AddMinutes(minuten) });
            }
        }
        await w.Db.SaveChangesAsync();

        var liegezeit = (await w.Dienst.GetDogTrackStatsAsync(w.Nutzer, w.Hund)).Value!.Conditions!.Features.Single(f => f.Feature == ConditionFeature.Age);

        Assert.Equal(["lt30", "60-119"], liegezeit.Groups.Select(g => g.Key));
    }

    [Fact]
    public async Task OhneGenugAblaeufe_KeineBedingungen()
    {
        var w = Aufbauen();
        Ablauf(w, DateOnly.FromDateTime(DateTime.UtcNow), "Wiese", 2);
        await w.Db.SaveChangesAsync();

        Assert.Null((await w.Dienst.GetDogTrackStatsAsync(w.Nutzer, w.Hund)).Value!.Conditions);
    }

    [Fact]
    public async Task Verleitungen_ErstAbDreiErreichten_GehaltenVonErreichten()
    {
        var w = Aufbauen();
        var lauf = Ablauf(w, new DateOnly(2026, 11, 1), "Wiese", 2);
        // Zwei erreichte (eine gehalten) und eine nicht erreichte: Es zählen nur die erreichten.
        w.Db.GpsWalkRunDistractions.Add(new GpsWalkRunDistraction { WalkRunId = lauf.Id, Number = 1, Reached = true, Held = true });
        w.Db.GpsWalkRunDistractions.Add(new GpsWalkRunDistraction { WalkRunId = lauf.Id, Number = 2, Reached = true, Held = false });
        w.Db.GpsWalkRunDistractions.Add(new GpsWalkRunDistraction { WalkRunId = lauf.Id, Number = 3, Reached = false });
        await w.Db.SaveChangesAsync();

        Assert.Null((await w.Dienst.GetDogTrackStatsAsync(w.Nutzer, w.Hund)).Value!.Distractions);

        var zweiter = Ablauf(w, new DateOnly(2026, 11, 2), "Wiese", 2);
        w.Db.GpsWalkRunDistractions.Add(new GpsWalkRunDistraction { WalkRunId = zweiter.Id, Number = 1, Reached = true, Held = true });
        await w.Db.SaveChangesAsync();

        var stand = (await w.Dienst.GetDogTrackStatsAsync(w.Nutzer, w.Hund)).Value!.Distractions!;
        Assert.Equal(3, stand.Reached);
        Assert.Equal(2, stand.Held);
    }
}
