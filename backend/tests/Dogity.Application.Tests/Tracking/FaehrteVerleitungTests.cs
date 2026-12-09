using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Tracking;
using Dogity.Domain.Dogs;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using static Dogity.Application.Tests.Tracking.FaehrtenTestHilfe;

namespace Dogity.Application.Tests.Tracking;

/// <summary>
/// Paket F5, Verleitung: erreicht / gehalten / abgewichen je Ablauf, der Bereich endet am Winkel,
/// Neuauswertung (Backfill, Marker löschen) und die Löschpfade.
/// </summary>
public class FaehrteVerleitungTests
{
    // 100 m nach Norden, 60 m nach Osten (Winkel 1), 80 m nach Norden (Winkel 2) - wie bei den Winkel-Tests.
    private static readonly (double X, double Y)[] Weg = [(0, 0), (0, 100), (60, 100), (60, 180)];

    private static WalkRunEvaluation Auswerten(Lauf lauf, IEnumerable<GpsPoint> marker, GpsTrackKind art = GpsTrackKind.Faehrte) =>
        GpsTrackEvaluator.TryEvaluate(Legung(Weg).Concat(marker).ToList(), lauf.Punkte, art)!.Value;

    private static Lauf Sauber() => new Lauf(0, 0).Gehe(0, 100).Gehe(60, 100).Gehe(60, 180);

    [Fact]
    public void SauberVorbeigelaufen_IstErreichtUndGehalten()
    {
        // Die Verleitung liegt 3 m neben der Linie bei 50 m.
        var ergebnis = Auswerten(Sauber(), [Marker(3, 50, GpsMarkerType.Distraction)]);

        var v = Assert.Single(ergebnis.Distractions);
        Assert.Equal(1, v.Number);
        Assert.True(v.Reached);
        Assert.True(v.Held);
        Assert.True(v.MaxDeviationMeters < 0.5);
    }

    [Fact]
    public void Abgewichen_ZaehltAbAchtMeternMitDemGroesstenWert()
    {
        // Der Hund zieht bei 50 m 12 m zur Verleitung (5 m neben der Linie) und kehrt zurück.
        var lauf = new Lauf(0, 0).Gehe(0, 40).Gehe(12, 50).Gehe(0, 60).Gehe(0, 100).Gehe(60, 100).Gehe(60, 180);

        var v = Assert.Single(Auswerten(lauf, [Marker(5, 50, GpsMarkerType.Distraction)]).Distractions);

        Assert.True(v.Reached);
        Assert.False(v.Held);
        Assert.Equal(12, v.MaxDeviationMeters!.Value, 1);
    }

    [Fact]
    public void ZuEinemAusschlagUnterDerGrenze_BleibtGehalten()
    {
        var lauf = new Lauf(0, 0).Gehe(0, 40).Gehe(7, 50).Gehe(0, 60).Gehe(0, 100).Gehe(60, 100).Gehe(60, 180);

        var v = Assert.Single(Auswerten(lauf, [Marker(5, 50, GpsMarkerType.Distraction)]).Distractions);

        Assert.True(v.Held);
        Assert.Equal(7, v.MaxDeviationMeters!.Value, 1);
    }

    [Fact]
    public void NichtErreicht_HatWederHaltenNochAbweichung()
    {
        // 30 m neben der Linie: Der Ablauf kommt nicht auf 8 m heran.
        var v = Assert.Single(Auswerten(Sauber(), [Marker(30, 50, GpsMarkerType.Distraction)]).Distractions);

        Assert.False(v.Reached);
        Assert.False(v.Held);
        Assert.Null(v.MaxDeviationMeters);
    }

    [Fact]
    public void DerBereichEndetAmWinkel_UeberschiessenDortIstKeineVerleitung()
    {
        // Die Verleitung liegt 10 m vor Winkel 1; der Hund schießt an Winkel 1 12 m geradeaus.
        var lauf = new Lauf(0, 0).Gehe(0, 100).Gehe(0, 112).Gehe(0, 100).Gehe(60, 100).Gehe(60, 180);

        var ergebnis = Auswerten(lauf, [Marker(3, 90, GpsMarkerType.Distraction)]);

        Assert.True(ergebnis.Corners[0].Overshot);
        var v = Assert.Single(ergebnis.Distractions);
        Assert.True(v.Reached);
        Assert.True(v.Held);
        Assert.True(v.MaxDeviationMeters < 0.5);
    }

    [Fact]
    public void NachDemWinkel_ZaehltDieAbweichungWieder_BisDreissigMeter()
    {
        // Verleitung 20 m hinter Winkel 1 (bei Station 120); der Hund weicht dort 10 m ab.
        var lauf = new Lauf(0, 0).Gehe(0, 100).Gehe(20, 100).Gehe(20, 110).Gehe(30, 110).Gehe(20, 100).Gehe(60, 100).Gehe(60, 180);

        var v = Assert.Single(Auswerten(lauf, [Marker(30, 108, GpsMarkerType.Distraction)]).Distractions);

        Assert.True(v.Reached);
        Assert.False(v.Held);
        Assert.Equal(10, v.MaxDeviationMeters!.Value, 1);
    }

    [Fact]
    public void MehrereVerleitungen_InReihenfolgeEntlangDerLinie()
    {
        // Gelegt in umgekehrter Reihenfolge: Die Nummern folgen der Linie, nicht der Marker-Reihenfolge.
        var ergebnis = Auswerten(Sauber(), [Marker(63, 150, GpsMarkerType.Distraction), Marker(3, 50, GpsMarkerType.Distraction)]);

        Assert.Equal([1, 2], ergebnis.Distractions.Select(d => d.Number));
        Assert.True(ergebnis.Distractions[0].Latitude < ergebnis.Distractions[1].Latitude || ergebnis.Distractions[0].Longitude < ergebnis.Distractions[1].Longitude);
        Assert.All(ergebnis.Distractions, d => Assert.True(d.Held));
    }

    [Fact]
    public void HaltAnDerVerleitung_BleibtErklaertUndZaehltAlsHaltezeit()
    {
        var lauf = new Lauf(0, 0).Gehe(0, 50).Halt(20).Gehe(0, 100).Gehe(60, 100).Gehe(60, 180);

        var ergebnis = Auswerten(lauf, [Marker(3, 50, GpsMarkerType.Distraction)]);

        Assert.Equal(WalkStopKind.Explained, Assert.Single(ergebnis.Stops).Kind);
        var v = Assert.Single(ergebnis.Distractions);
        Assert.True(v.Held);
        Assert.InRange(v.HoldSeconds, 20, 30);
    }

    [Fact]
    public void ObneVerleitung_KeineZeilen_UndBeiTrailUndSchweissfaehrteAuchNicht()
    {
        Assert.Empty(Auswerten(Sauber(), [Marker(3, 50, GpsMarkerType.Article)]).Distractions);
        Assert.Empty(Auswerten(Sauber(), [Marker(3, 50, GpsMarkerType.Distraction)], GpsTrackKind.Mantrailing).Distractions);
        Assert.Empty(Auswerten(Sauber(), [Marker(3, 50, GpsMarkerType.Distraction)], GpsTrackKind.Schweissfaehrte).Distractions);
    }

    // ---- Nachrechnung, Neuauswertung und Löschen ----

    private sealed record Welt(Infrastructure.Persistence.ApplicationDbContext Db, Guid Track, Guid Run, Guid Marker, Guid Nutzer);

    private static async Task<Welt> AufbauenAsync(int version)
    {
        var db = InMemoryDbContext.Create();
        var nutzer = Guid.NewGuid();
        var hund = new Dog { Name = "Rex" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = nutzer });
        var einheit = new TrainingSession { UserId = nutzer, DogId = hund.Id, Date = new DateOnly(2026, 9, 1), DurationMinutes = 30 };
        var spur = new GpsTrack { TrainingSessionId = einheit.Id };
        db.TrainingSessions.Add(einheit);
        db.GpsTracks.Add(spur);
        foreach (var p in Legung(Weg)) { p.TrackId = spur.Id; db.GpsPoints.Add(p); }
        var verleitung = Marker(3, 50, GpsMarkerType.Distraction);
        verleitung.TrackId = spur.Id;
        db.GpsPoints.Add(verleitung);
        var lauf = new GpsWalkRun { TrackId = spur.Id, EvaluatedAt = T0, EvaluationVersion = version, AvgDeviationMeters = 99 };
        foreach (var p in Sauber().Punkte) { p.WalkRunId = lauf.Id; lauf.Points.Add(p); }
        db.GpsWalkRuns.Add(lauf);
        await db.SaveChangesAsync();
        return new Welt(db, spur.Id, lauf.Id, verleitung.Id, nutzer);
    }

    [Fact]
    public void DieAuswertungsversionIstHochgezaehlt_DamitDerBackfillAelterAblaeufeNachholt()
    {
        Assert.True(GpsTrackEvaluator.AktuelleVersion >= 3);
    }

    [Fact]
    public async Task Backfill_RechnetAbgelaufeneVersion2NachUndLegtDieVerleitungAn()
    {
        var w = await AufbauenAsync(version: 2);

        Assert.Equal(1, await new GpsTrackEvaluationBackfill(w.Db, NullLogger<GpsTrackEvaluationBackfill>.Instance).BackfillAsync());

        var zeile = await w.Db.GpsWalkRunDistractions.SingleAsync(d => d.WalkRunId == w.Run);
        Assert.True(zeile.Reached);
        Assert.True(zeile.Held);
        Assert.Equal(GpsTrackEvaluator.AktuelleVersion, (await w.Db.GpsWalkRuns.SingleAsync(r => r.Id == w.Run)).EvaluationVersion);
    }

    [Fact]
    public async Task EineNeuAuswertung_ErsetztDieVerleitungenStattSieZuVerdoppeln_UndDieAntwortTraegtSie()
    {
        var w = await AufbauenAsync(version: 0);
        var dienst = new GpsTrackService(w.Db, new FakeWeatherEnrichmentService());

        await dienst.EvaluateWalkRunAsync(w.Nutzer, w.Track, w.Run);
        var zweite = await dienst.EvaluateWalkRunAsync(w.Nutzer, w.Track, w.Run);

        var v = Assert.Single(zweite.Value!.Distractions!);
        Assert.True(v.Held);
        Assert.Equal(1, await w.Db.GpsWalkRunDistractions.CountAsync(d => d.WalkRunId == w.Run));
    }

    [Fact]
    public async Task MarkerLoeschen_WertetDenAblaufNeuAus_DieVerleitungVerschwindet()
    {
        var w = await AufbauenAsync(version: 0);
        var dienst = new GpsTrackService(w.Db, new FakeWeatherEnrichmentService());
        await dienst.EvaluateWalkRunAsync(w.Nutzer, w.Track, w.Run);
        Assert.Equal(1, await w.Db.GpsWalkRunDistractions.CountAsync());

        var ergebnis = await dienst.DeleteMarkerAsync(w.Nutzer, w.Track, w.Marker);

        Assert.True(ergebnis.Succeeded);
        Assert.Equal(0, await w.Db.GpsWalkRunDistractions.CountAsync());
    }

    [Fact]
    public async Task FaehrteLoeschen_MarkiertDieVerleitungenWeichAlsGeloescht()
    {
        var w = await AufbauenAsync(version: 0);
        await new GpsTrackService(w.Db, new FakeWeatherEnrichmentService()).EvaluateWalkRunAsync(w.Nutzer, w.Track, w.Run);

        await GpsTrackRemoval.WeichLoeschenAsync(w.Db, [w.Track], DateTimeOffset.UtcNow);
        await w.Db.SaveChangesAsync();

        Assert.Empty(w.Db.GpsWalkRunDistractions);
        Assert.NotNull((await w.Db.GpsWalkRunDistractions.IgnoreQueryFilters().SingleAsync()).DeletedAt);
    }
}
