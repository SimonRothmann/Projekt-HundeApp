using Dogity.Application.Abstractions;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Tracking;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Tracking;

namespace Dogity.Application.Tests.Tracking;

/// <summary>
/// Paket F5, Prüfungsstufe der Fährte (Kennung des Leitfadens): beim Legen mitschicken, später ändern, gleiche
/// Rechte wie die Entwicklungs-Angabe, nur Spurart Fährte, nur Kennungen aus Kleinbuchstaben und Ziffern.
/// </summary>
public class FaehrtePruefungsstufeTests
{
    private static readonly DateTimeOffset T0 = new(2026, 1, 1, 10, 0, 0, TimeSpan.Zero);
    private const double BaseLat = 50.0;
    private const double BaseLon = 8.0;
    private const double MetersPerDegreeLat = 111320.0;

    private static double LatAt(double meters) => BaseLat + meters / MetersPerDegreeLat;

    private sealed record Welt(GpsTrackService Dienst, IApplicationDbContext Db, Guid Nutzer, Guid Hund);

    private static async Task<Welt> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var nutzer = Guid.NewGuid();
        var hund = new Dog { Name = "Rex" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = nutzer, Role = DogOwnerRole.Owner });
        await db.SaveChangesAsync();
        return new Welt(new GpsTrackService(db, new FakeWeatherEnrichmentService()), db, nutzer, hund.Id);
    }

    private static CreateGpsTrackRequest Legung(Guid hund, GpsTrackKind art = GpsTrackKind.Faehrte, string? stufe = null)
    {
        var punkte = Enumerable.Range(0, 5)
            .Select(i => new CreateGpsPointRequest(LatAt(i * 20), BaseLon, T0.AddMinutes(i), 5))
            .ToList();
        return new CreateGpsTrackRequest(null, 80, null, null, null, null, null, punkte,
            DogId: hund, Date: new DateOnly(2026, 1, 1), DurationMinutes: 30, Kind: art, Pruefungsstufe: stufe);
    }

    [Fact]
    public async Task BeimLegenMitgeschickt_WirdGespeichertUndGelesen()
    {
        var w = await AufbauenAsync();

        var spur = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, stufe: " igp1 "))).Value!;

        Assert.Equal("igp1", spur.Pruefungsstufe);
        var gelesen = (await w.Dienst.GetByTrainingSessionAsync(w.Nutzer, spur.TrainingSessionId)).Value!.Single();
        Assert.Equal("igp1", gelesen.Pruefungsstufe);
    }

    [Fact]
    public async Task OhneAngabeUndLeer_BleibtLeer()
    {
        var w = await AufbauenAsync();

        Assert.Null((await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund))).Value!.Pruefungsstufe);
        Assert.Null((await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, stufe: "  "))).Value!.Pruefungsstufe);
    }

    [Theory]
    [InlineData("IGP1")]
    [InlineData("igp 1")]
    [InlineData("igp-1")]
    [InlineData("<script>")]
    [InlineData("abcdefghijklmnopqrstu")]
    public async Task UngueltigeKennung_WirdBeimLegenUndBeimAendernAbgelehnt(string stufe)
    {
        var w = await AufbauenAsync();

        var neu = await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, stufe: stufe));
        Assert.False(neu.Succeeded);
        Assert.Empty(w.Db.GpsTracks);

        var spur = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, stufe: "igp1"))).Value!;
        var aendern = await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, spur.Id, new UpdateGpsPruefungsstufeRequest(stufe));
        Assert.False(aendern.Succeeded);
        Assert.Equal("igp1", w.Db.GpsTracks.Single().Pruefungsstufe);
    }

    [Fact]
    public async Task ZwanzigZeichenGehen()
    {
        var w = await AufbauenAsync();

        Assert.True((await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, stufe: new string('a', 20)))).Succeeded);
    }

    [Fact]
    public async Task Aendern_SetzenWechselnUndEntfernen()
    {
        var w = await AufbauenAsync();
        var spur = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund))).Value!;

        var gesetzt = await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, spur.Id, new UpdateGpsPruefungsstufeRequest("ifh2"));
        Assert.True(gesetzt.Succeeded);
        Assert.Equal("ifh2", gesetzt.Value!.Pruefungsstufe);
        // Die Fährte selbst bleibt unverändert.
        var gelesen = (await w.Dienst.GetByTrainingSessionAsync(w.Nutzer, spur.TrainingSessionId)).Value!.Single();
        Assert.Equal(spur.Points.Count, gelesen.Points.Count);
        Assert.Equal("ifh2", gelesen.Pruefungsstufe);

        Assert.Equal("igp3", (await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, spur.Id, new UpdateGpsPruefungsstufeRequest("igp3"))).Value!.Pruefungsstufe);
        Assert.Null((await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, spur.Id, new UpdateGpsPruefungsstufeRequest(null))).Value!.Pruefungsstufe);
    }

    [Fact]
    public async Task Rechte_FremdeUndTrainerinBekommenNichtGefunden_TrailUndSchweissfaehrteWerdenAbgelehnt()
    {
        var w = await AufbauenAsync();
        var spur = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund))).Value!;
        var trail = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, GpsTrackKind.Mantrailing))).Value!;
        var schweiss = (await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, GpsTrackKind.Schweissfaehrte))).Value!;
        var trainerin = Guid.NewGuid();
        w.Db.TrainerAssignments.Add(new TrainerAssignment { DogId = w.Hund, TrainerId = trainerin, MemberId = w.Nutzer, StartDate = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(-1) });
        await w.Db.SaveChangesAsync();
        var anfrage = new UpdateGpsPruefungsstufeRequest("igp1");

        Assert.True((await w.Dienst.UpdatePruefungsstufeAsync(Guid.NewGuid(), spur.Id, anfrage)).IsNotFound);
        Assert.True((await w.Dienst.UpdatePruefungsstufeAsync(trainerin, spur.Id, anfrage)).IsNotFound);
        Assert.False((await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, trail.Id, anfrage)).Succeeded);
        Assert.False((await w.Dienst.UpdatePruefungsstufeAsync(w.Nutzer, schweiss.Id, anfrage)).Succeeded);
        Assert.All(w.Db.GpsTracks, t => Assert.Null(t.Pruefungsstufe));
    }

    [Fact]
    public async Task BeimTrailUndDerSchweissfaehrte_WirdDieStufeBeimLegenAbgelehnt()
    {
        var w = await AufbauenAsync();

        Assert.False((await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, GpsTrackKind.Mantrailing, "igp1"))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Nutzer, Legung(w.Hund, GpsTrackKind.Schweissfaehrte, "igp1"))).Succeeded);
        Assert.Empty(w.Db.GpsTracks);
    }
}
