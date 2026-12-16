using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Sports;
using Dogity.Infrastructure.Persistence;

namespace Dogity.Application.Tests.Community;

/// <summary>Öffentliche Vereinsseite (OV1): nur Freigegebenes, nie Namen, Adressregeln, Rechte, Schalter.</summary>
public class OeffentlicheVereinsseiteTests
{
    private static readonly DateTimeOffset Jetzt = new(2026, 12, 16, 12, 0, 0, TimeSpan.Zero);

    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required OeffentlicheVereinsseiteService Dienst { get; init; }
        public required Club Verein { get; init; }
        public required Guid Verwaltung { get; init; }
    }

    private sealed class FesteUhr : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    private static async Task<Szene> AufbauenAsync(bool aktiv = true)
    {
        var db = InMemoryDbContext.Create();
        var verein = new Club { Name = "Hundefreunde", Description = "Wir trainieren.", OeffentlichAktiv = aktiv, OeffentlichSlug = "hundefreunde", OeffentlichKontakt = "info@verein.de" };
        db.Clubs.Add(verein);
        var verwaltung = Guid.NewGuid();
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        await db.SaveChangesAsync();
        return new Szene { Db = db, Dienst = new OeffentlicheVereinsseiteService(db, new FesteUhr()), Verein = verein, Verwaltung = verwaltung };
    }

    private static async Task<OeffentlicheVereinsseiteDto> SeiteAsync(Szene s) => (await s.Dienst.GetOeffentlichAsync("hundefreunde")).Value!;

    [Fact]
    public async Task NurFreigegebenes_NurZukunft_NurVierWochen()
    {
        var s = await AufbauenAsync();
        var trainerin = Guid.NewGuid();
        var offen = new Group { ClubId = s.Verein.Id, TrainerId = trainerin, Name = "Welpen Anna", Oeffentlich = true, RegistrationCode = "abc123", MaxAgeWeeks = 20 };
        var privat = new Group { ClubId = s.Verein.Id, TrainerId = trainerin, Name = "Intern", Oeffentlich = false };
        s.Db.Groups.AddRange(offen, privat);
        s.Db.GroupTrainingSessions.AddRange(
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = offen.Id, StartsAt = Jetzt.AddDays(2), Notes = "GEHEIM" },
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = offen.Id, StartsAt = Jetzt.AddDays(40) },
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = offen.Id, StartsAt = Jetzt.AddDays(-1) },
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = privat.Id, StartsAt = Jetzt.AddDays(3) });
        s.Db.ClubEvents.AddRange(
            new ClubEvent { ClubId = s.Verein.Id, Title = "Sommerfest", StartsAt = Jetzt.AddDays(5), Oeffentlich = true, Notes = "GEHEIM" },
            new ClubEvent { ClubId = s.Verein.Id, Title = "Vorstandssitzung", StartsAt = Jetzt.AddDays(5) },
            new ClubEvent { ClubId = s.Verein.Id, Title = "Gestern", StartsAt = Jetzt.AddDays(-1), Oeffentlich = true });
        var sport = new Sport { Code = "X", Name = "Sport X" };
        var ordnung = new Regulation { SportId = sport.Id, Name = "BH" };
        var pruefung = new ClubExam { ClubId = s.Verein.Id, Date = new DateOnly(2027, 1, 10), Location = "Platz", JudgeName = "Richter Meier", Note = "GEHEIM", Oeffentlich = true };
        s.Db.Sports.Add(sport);
        s.Db.Regulations.Add(ordnung);
        s.Db.ClubExams.AddRange(pruefung, new ClubExam { ClubId = s.Verein.Id, Date = new DateOnly(2027, 1, 11), Location = "Platz" });
        s.Db.ClubExamRegulations.Add(new ClubExamRegulation { ExamId = pruefung.Id, RegulationId = ordnung.Id });
        await s.Db.SaveChangesAsync();

        var seite = await SeiteAsync(s);
        Assert.Single(seite.Training);
        Assert.Equal("Welpen Anna", seite.Training[0].Gruppe);
        var kurs = Assert.Single(seite.Kurse);
        Assert.Equal("abc123", kurs.AnmeldeCode);
        Assert.Equal(Jetzt.AddDays(2), kurs.NaechsterTermin);
        Assert.Equal("Sommerfest", Assert.Single(seite.Termine).Titel);
        var p = Assert.Single(seite.Pruefungen);
        Assert.Equal(["BH"], p.Ordnungen);
    }

    [Fact]
    public void Dto_HatKeineFelderFuerNamenUndNotizen()
    {
        var verboten = new[] { "judge", "richter", "trainer", "note", "notiz", "user", "member", "mitglied", "name:" };
        foreach (var typ in new[] { typeof(OeffentlicheVereinsseiteDto), typeof(OeffentlichesTrainingDto), typeof(OeffentlicherKursDto),
                     typeof(OeffentlicherVereinsterminDto), typeof(OeffentlicheVereinspruefungDto) })
            foreach (var feld in typ.GetProperties().Select(f => f.Name.ToLowerInvariant()))
                Assert.DoesNotContain(verboten, v => feld.Contains(v));
    }

    [Fact]
    public async Task Serialisiert_EnthaeltWederRichterinNochNotiz()
    {
        var s = await AufbauenAsync();
        s.Db.ClubExams.Add(new ClubExam { ClubId = s.Verein.Id, Date = new DateOnly(2027, 1, 10), Location = "Platz", JudgeName = "Richter Meier", Note = "GEHEIM", Oeffentlich = true });
        await s.Db.SaveChangesAsync();
        var json = System.Text.Json.JsonSerializer.Serialize(await SeiteAsync(s));
        Assert.DoesNotContain("Meier", json);
        Assert.DoesNotContain("GEHEIM", json);
    }

    [Fact]
    public async Task AbgesagtesTraining_WirdMarkiertUndZaehltNichtAlsNaechster()
    {
        var s = await AufbauenAsync();
        var g = new Group { ClubId = s.Verein.Id, TrainerId = Guid.NewGuid(), Name = "G", Oeffentlich = true, RegistrationCode = "x1" };
        s.Db.Groups.Add(g);
        s.Db.GroupTrainingSessions.AddRange(
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = g.Id, StartsAt = Jetzt.AddDays(1), Status = GroupTrainingSessionStatus.Cancelled },
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = g.Id, StartsAt = Jetzt.AddDays(8) });
        await s.Db.SaveChangesAsync();
        var seite = await SeiteAsync(s);
        Assert.True(seite.Training[0].Abgesagt);
        Assert.Equal(Jetzt.AddDays(8), seite.Kurse[0].NaechsterTermin);
    }

    [Fact]
    public async Task SeiteAus_UnbekannteAdresse_GastVerein_NichtGefunden()
    {
        var aus = await AufbauenAsync(aktiv: false);
        Assert.True((await aus.Dienst.GetOeffentlichAsync("hundefreunde")).IsNotFound);
        var an = await AufbauenAsync();
        Assert.True((await an.Dienst.GetOeffentlichAsync("anders")).IsNotFound);
        an.Verein.GuestUntil = Jetzt.AddHours(1);
        await an.Db.SaveChangesAsync();
        Assert.True((await an.Dienst.GetOeffentlichAsync("hundefreunde")).IsNotFound);
    }

    [Theory]
    [InlineData("ab", false)]
    [InlineData("abc", true)]
    [InlineData("Verein", false)]
    [InlineData("hunde-freunde-2", true)]
    [InlineData("-hunde", false)]
    [InlineData("hunde-", false)]
    [InlineData("hunde--freunde", false)]
    [InlineData("hunde freunde", false)]
    [InlineData("api", false)]
    [InlineData("einbetten", false)]
    public void Adressregeln(string slug, bool gueltig) =>
        Assert.Equal(gueltig, OeffentlicheVereinsseiteService.SlugFehler(slug) is null);

    [Fact]
    public async Task Einstellungen_NurVerwaltung_AdresseEindeutig_AktivBrauchtAdresse()
    {
        var s = await AufbauenAsync(aktiv: false);
        var fremd = Guid.NewGuid();
        Assert.True((await s.Dienst.SetEinstellungenAsync(fremd, s.Verein.Id, new SetOeffentlicheSeiteRequest(true, "neu-adresse", null))).IsNotFound);
        Assert.True((await s.Dienst.GetEinstellungenAsync(fremd, s.Verein.Id)).IsNotFound);

        var andererVerein = new Club { Name = "Anderer", OeffentlichSlug = "belegt" };
        s.Db.Clubs.Add(andererVerein);
        await s.Db.SaveChangesAsync();
        Assert.False((await s.Dienst.SetEinstellungenAsync(s.Verwaltung, s.Verein.Id, new SetOeffentlicheSeiteRequest(true, "belegt", null))).Succeeded);
        Assert.False((await s.Dienst.SetEinstellungenAsync(s.Verwaltung, s.Verein.Id, new SetOeffentlicheSeiteRequest(true, null, null))).Succeeded);
        Assert.False((await s.Dienst.SetEinstellungenAsync(s.Verwaltung, s.Verein.Id, new SetOeffentlicheSeiteRequest(false, "neu-adresse", new string('x', 301)))).Succeeded);

        var ok = await s.Dienst.SetEinstellungenAsync(s.Verwaltung, s.Verein.Id, new SetOeffentlicheSeiteRequest(true, " Neu-Adresse ", " Kontakt "));
        Assert.True(ok.Succeeded);
        Assert.True(ok.Value!.Aktiv);
        Assert.Equal("neu-adresse", ok.Value.Slug);
        Assert.Equal("Kontakt", ok.Value.Kontakt);
    }

    [Fact]
    public async Task Schalter_NurVerwaltung_UndNurImEigenenVerein()
    {
        var s = await AufbauenAsync();
        var gruppe = new Group { ClubId = s.Verein.Id, TrainerId = Guid.NewGuid(), Name = "G" };
        var fremdeGruppe = new Group { ClubId = Guid.NewGuid(), TrainerId = Guid.NewGuid(), Name = "F" };
        s.Db.Groups.AddRange(gruppe, fremdeGruppe);
        await s.Db.SaveChangesAsync();

        Assert.True((await s.Dienst.SetGruppeAsync(Guid.NewGuid(), s.Verein.Id, gruppe.Id, true)).IsNotFound);
        Assert.True((await s.Dienst.SetGruppeAsync(s.Verwaltung, s.Verein.Id, fremdeGruppe.Id, true)).IsNotFound);
        Assert.True((await s.Dienst.SetGruppeAsync(s.Verwaltung, s.Verein.Id, gruppe.Id, true)).Succeeded);
        Assert.True(s.Db.Groups.Single(g => g.Id == gruppe.Id).Oeffentlich);
    }

    [Fact]
    public void Controller_HinterVorschauSchalter() =>
        Assert.NotEmpty(typeof(OeffentlicheVereinsseiteController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
}
