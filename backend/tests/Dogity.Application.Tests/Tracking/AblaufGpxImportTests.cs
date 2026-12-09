using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Tracking;
using Dogity.Domain.Dogs;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Tracking;

/// <summary>
/// Ein Ablauf aus einer GPX-Datei (Hunde-GPS) geht über denselben Endpunkt wie eine Aufzeichnung,
/// trägt aber seine Quelle und wird strenger geprüft: Eine Datei kann Unsinn enthalten.
/// </summary>
public class AblaufGpxImportTests
{
    private static readonly DateTimeOffset Gelegt = new(2026, 11, 10, 10, 0, 0, TimeSpan.Zero);

    private static async Task<(GpsTrackService Dienst, Guid UserId, Guid TrackId, ApplicationDbContext Db)> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var dienst = new GpsTrackService(db, new FakeWeatherEnrichmentService());
        var userId = Guid.NewGuid();
        var hund = new Dog { Name = "Bello" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = userId });
        var einheit = new TrainingSession { UserId = userId, DogId = hund.Id, Date = DateOnly.FromDateTime(Gelegt.UtcDateTime), DurationMinutes = 30 };
        var spur = new GpsTrack { TrainingSessionId = einheit.Id };
        db.TrainingSessions.Add(einheit);
        db.GpsTracks.Add(spur);
        db.GpsPoints.Add(new GpsPoint { TrackId = spur.Id, Latitude = 48.9, Longitude = 8.5, Timestamp = Gelegt.AddMinutes(-10) });
        db.GpsPoints.Add(new GpsPoint { TrackId = spur.Id, Latitude = 48.9, Longitude = 8.5003, Timestamp = Gelegt });
        await db.SaveChangesAsync();
        return (dienst, userId, spur.Id, db);
    }

    private static CreateGpsWalkRunRequest Datei(DateTimeOffset beginn, WalkRunSource quelle = WalkRunSource.GpxImport, double lat2 = 48.9) =>
        new(null, null,
            [new CreateGpsWalkPointRequest(48.9, 8.5, beginn, null), new CreateGpsWalkPointRequest(lat2, 8.5003, beginn.AddMinutes(5), null)],
            Source: quelle);

    [Fact]
    public async Task Import_SpeichertDieQuelle_UndWertetOhneGenauigkeitAus()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();

        var ergebnis = await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1)));

        Assert.True(ergebnis.Succeeded);
        Assert.Equal(WalkRunSource.GpxImport, ergebnis.Value!.Source);
        Assert.Equal(WalkRunSource.GpxImport, (await db.GpsWalkRuns.SingleAsync()).Source);
        Assert.NotNull(ergebnis.Value.EvaluatedAt);
        Assert.NotNull(ergebnis.Value.AvgDeviationMeters);
    }

    [Fact]
    public async Task Aufzeichnung_BleibtRecorded()
    {
        var (dienst, user, spur, _) = await AufbauenAsync();

        var ergebnis = await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1), WalkRunSource.Recorded));

        Assert.Equal(WalkRunSource.Recorded, ergebnis.Value!.Source);
    }

    [Fact]
    public async Task Import_GleicheStartzeitWieVorhandenerAblauf_WirdAbgelehnt()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();
        await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1)));

        var zweiter = await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1)));

        Assert.False(zweiter.Succeeded);
        Assert.Equal("Dieser Ablauf ist schon übernommen.", zweiter.Errors[0]);
        Assert.Equal(1, await db.GpsWalkRuns.CountAsync());
    }

    [Fact]
    public async Task Import_VorDemEndeDesLegens_WirdAbgelehnt()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();

        var ergebnis = await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddMinutes(-5)));

        Assert.False(ergebnis.Succeeded);
        Assert.Empty(db.GpsWalkRuns);
    }

    [Fact]
    public async Task Import_InDerZukunft_WirdAbgelehnt()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();

        var ergebnis = await dienst.AddWalkRunAsync(user, spur, Datei(DateTimeOffset.UtcNow.AddDays(1)));

        Assert.False(ergebnis.Succeeded);
        Assert.Empty(db.GpsWalkRuns);
    }

    [Fact]
    public async Task Import_ZeitenNichtAufsteigendOderKoordinateUngueltig_WirdAbgelehnt()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();
        var beginn = Gelegt.AddHours(1);

        var rueckwaerts = await dienst.AddWalkRunAsync(user, spur, new(null, null,
            [new CreateGpsWalkPointRequest(48.9, 8.5, beginn, null), new CreateGpsWalkPointRequest(48.9, 8.5, beginn.AddSeconds(-1), null)],
            Source: WalkRunSource.GpxImport));
        var ungueltig = await dienst.AddWalkRunAsync(user, spur, Datei(beginn, lat2: 91));

        Assert.False(rueckwaerts.Succeeded);
        Assert.False(ungueltig.Succeeded);
        Assert.Empty(db.GpsWalkRuns);
    }

    [Fact]
    public async Task Import_FremdeSpur_IstNotFound()
    {
        var (dienst, _, spur, db) = await AufbauenAsync();

        var ergebnis = await dienst.AddWalkRunAsync(Guid.NewGuid(), spur, Datei(Gelegt.AddHours(1)));

        Assert.True(ergebnis.IsNotFound);
        Assert.Empty(db.GpsWalkRuns);
    }

    // ---- Ersetzen: Handy-Linie durch die Spur des Hunde-GPS ----

    private static async Task<Guid> AufgezeichnetAsync(GpsTrackService dienst, Guid user, Guid spur)
    {
        var ergebnis = await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1), WalkRunSource.Recorded));
        return ergebnis.Value!.Id;
    }

    private static ReplaceGpsWalkRunPointsRequest Ersatz(DateTimeOffset beginn) =>
        new(42, [new CreateGpsWalkPointRequest(48.9, 8.5, beginn, null), new CreateGpsWalkPointRequest(48.9, 8.5002, beginn.AddMinutes(1), null), new CreateGpsWalkPointRequest(48.9, 8.5003, beginn.AddMinutes(2), null)]);

    [Fact]
    public async Task Ersetzen_TauschtPunkteUndQuelle_BehaeltKommentarUndGegenstandsangaben()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();
        var marker = new GpsPoint { TrackId = spur, Latitude = 48.9, Longitude = 8.5002, Timestamp = Gelegt.AddMinutes(-5), PointType = GpsPointType.Manual, MarkerType = GpsMarkerType.Article };
        db.GpsPoints.Add(marker);
        await db.SaveChangesAsync();
        var lauf = await AufgezeichnetAsync(dienst, user, spur);
        await dienst.UpdateWalkRunAsync(user, spur, lauf, new UpdateGpsWalkRunRequest("Wind drehte"));
        await dienst.UpdateWalkRunArticlesAsync(user, spur, lauf, [new UpdateGpsWalkRunArticleRequest(marker.Id, ArticleResult.Indicated)]);

        var ergebnis = await dienst.ReplaceWalkRunPointsAsync(user, spur, lauf, Ersatz(Gelegt.AddHours(1).AddSeconds(30)));

        Assert.True(ergebnis.Succeeded, string.Join(" ", ergebnis.Errors));
        var dto = ergebnis.Value!;
        Assert.Equal(WalkRunSource.GpxImport, dto.Source);
        Assert.Equal(3, dto.Points.Count);
        Assert.Equal(42, dto.LengthMeters);
        Assert.Equal("Wind drehte", dto.Comment);
        Assert.Equal(ArticleResult.Indicated, Assert.Single(dto.Articles).Result);
        Assert.NotNull(dto.EvaluatedAt);
        Assert.Equal(3, await db.GpsWalkPoints.CountAsync());
        Assert.Equal(1, await db.GpsWalkRuns.CountAsync());
    }

    [Fact]
    public async Task Ersetzen_OhneUeberschneidungImZeitraum_WirdAbgelehnt()
    {
        var (dienst, user, spur, db) = await AufbauenAsync();
        var lauf = await AufgezeichnetAsync(dienst, user, spur);

        var ergebnis = await dienst.ReplaceWalkRunPointsAsync(user, spur, lauf, Ersatz(Gelegt.AddHours(2)));

        Assert.False(ergebnis.Succeeded);
        Assert.Equal("Die Spur in der Datei gehört nicht zu diesem Ablauf.", ergebnis.Errors[0]);
        Assert.Equal(WalkRunSource.Recorded, (await db.GpsWalkRuns.SingleAsync()).Source);
        Assert.Equal(2, await db.GpsWalkPoints.CountAsync());
    }

    [Fact]
    public async Task Ersetzen_BeiBereitsGpxImport_WirdAbgelehnt()
    {
        var (dienst, user, spur, _) = await AufbauenAsync();
        var lauf = (await dienst.AddWalkRunAsync(user, spur, Datei(Gelegt.AddHours(1)))).Value!.Id;

        var ergebnis = await dienst.ReplaceWalkRunPointsAsync(user, spur, lauf, Ersatz(Gelegt.AddHours(1)));

        Assert.False(ergebnis.Succeeded);
        Assert.False(ergebnis.IsNotFound);
    }

    [Fact]
    public async Task Ersetzen_VorDemLegenOderInDerZukunft_WirdAbgelehnt()
    {
        var (dienst, user, spur, _) = await AufbauenAsync();
        var lauf = await AufgezeichnetAsync(dienst, user, spur);

        Assert.False((await dienst.ReplaceWalkRunPointsAsync(user, spur, lauf, Ersatz(Gelegt.AddMinutes(-5)))).Succeeded);
        Assert.False((await dienst.ReplaceWalkRunPointsAsync(user, spur, lauf, Ersatz(DateTimeOffset.UtcNow.AddDays(1)))).Succeeded);
    }

    [Fact]
    public async Task Ersetzen_FremdeSpur_IstNotFound()
    {
        var (dienst, user, spur, _) = await AufbauenAsync();
        var lauf = await AufgezeichnetAsync(dienst, user, spur);

        var ergebnis = await dienst.ReplaceWalkRunPointsAsync(Guid.NewGuid(), spur, lauf, Ersatz(Gelegt.AddHours(1)));

        Assert.True(ergebnis.IsNotFound);
    }
}
