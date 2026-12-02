using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Betrieb;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Mitteilungen an Verein und Gruppe (VL3): wer schreibt, wer liest, wer löscht, wer Bescheid bekommt,
/// die Absage an die ganze Gruppe, Aufbewahrung, Datenexport und Kontolöschung.
/// </summary>
public class ClubAnnouncementTests
{
    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required FakeNotificationService Meldungen { get; init; }
        public required FakeUserLookupService Lookup { get; init; }
        public required ClubAnnouncementService Dienst { get; init; }
        public required Club Verein { get; init; }
        public required Group GruppeA { get; init; }
        public required Group GruppeB { get; init; }
        public required Guid Verwaltung { get; init; }
        public required Guid TrainerA { get; init; }
        public required Guid Betreuung { get; init; }
        public required Guid TrainerB { get; init; }
        public required Guid Anna { get; init; }
        public required Guid Bea { get; init; }
        public required Guid Cleo { get; init; }
        public required Guid Fremd { get; init; }
        public List<Guid> Empfaenger => Meldungen.Created.Select(c => c.UserId).ToList();
    }

    /// <summary>
    /// Vera = Verwaltung, Tom leitet Gruppe A (Max betreut mit), Tina leitet Gruppe B; Anna ist in A, Bea in B,
    /// Cleo nur im Verein, Fremd gehört nicht dazu.
    /// </summary>
    private static async Task<Szene> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var meldungen = new FakeNotificationService();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        Guid Person(string vorname, ClubRole? rolle = null, bool imVerein = true)
        {
            var id = Guid.NewGuid();
            lookup.Register(id, $"{vorname.ToLowerInvariant()}@dogity.test", vorname, "Muster");
            if (rolle is { } r) db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = id, Role = r });
            else if (imVerein) db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
            return id;
        }
        var vera = Person("Vera", ClubRole.Verwaltung);
        var tom = Person("Tom", ClubRole.Training);
        var max = Person("Max", ClubRole.Training);
        var tina = Person("Tina", ClubRole.Training);
        var anna = Person("Anna");
        var bea = Person("Bea");
        var cleo = Person("Cleo");
        var fremd = Person("Fremd", imVerein: false);
        var a = new Group { Name = "Gruppe A", TrainerId = tom, ClubId = verein.Id };
        var b = new Group { Name = "Gruppe B", TrainerId = tina, ClubId = verein.Id };
        db.Groups.AddRange(a, b);
        db.GroupTrainers.Add(new GroupTrainer { GroupId = a.Id, UserId = max, Status = GroupTrainerStatus.Active });
        db.GroupMembers.Add(new GroupMember { GroupId = a.Id, UserId = anna, Status = GroupMemberStatus.Active });
        db.GroupMembers.Add(new GroupMember { GroupId = b.Id, UserId = bea, Status = GroupMemberStatus.Active });
        await db.SaveChangesAsync();
        return new Szene
        {
            Db = db, Meldungen = meldungen, Lookup = lookup, Dienst = new ClubAnnouncementService(db, lookup, meldungen),
            Verein = verein, GruppeA = a, GruppeB = b, Verwaltung = vera, TrainerA = tom, Betreuung = max, TrainerB = tina,
            Anna = anna, Bea = bea, Cleo = cleo, Fremd = fremd,
        };
    }

    private static SaveClubAnnouncementRequest Neu(Guid? gruppe = null, string titel = "Platz gesperrt", string text = "Heute kein Training.", bool wichtig = false) =>
        new(gruppe, titel, text, wichtig);

    private static async Task<ClubAnnouncementDto> SchreibeAsync(Szene s, Guid wer, Guid? gruppe = null, bool wichtig = false)
    {
        var ergebnis = await s.Dienst.CreateAsync(wer, s.Verein.Id, Neu(gruppe, wichtig: wichtig));
        Assert.True(ergebnis.Succeeded, string.Join("; ", ergebnis.Errors));
        s.Meldungen.Created.Clear();
        s.Meldungen.Wichtige.Clear();
        return ergebnis.Value!;
    }

    private static async Task<List<Guid>> SichtbarFuerAsync(Szene s, Guid wer) =>
        ((await s.Dienst.GetAsync(wer, s.Verein.Id)).Value ?? []).Select(a => a.Id).ToList();

    // ---- Rechte: schreiben ----

    [Fact]
    public async Task Verein_SchreibenNurDieVerwaltung()
    {
        var s = await AufbauenAsync();
        Assert.True((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu())).Succeeded);
        foreach (var wer in new[] { s.TrainerA, s.Betreuung, s.Anna, s.Cleo, s.Fremd })
            Assert.True((await s.Dienst.CreateAsync(wer, s.Verein.Id, Neu())).IsNotFound);
    }

    [Fact]
    public async Task Gruppe_SchreibenLeitungMitBetreuungUndVerwaltung_NichtMitgliedOderFremdeGruppe()
    {
        var s = await AufbauenAsync();
        foreach (var wer in new[] { s.TrainerA, s.Betreuung, s.Verwaltung })
            Assert.True((await s.Dienst.CreateAsync(wer, s.Verein.Id, Neu(s.GruppeA.Id))).Succeeded);
        foreach (var wer in new[] { s.TrainerB, s.Anna, s.Cleo, s.Fremd })
            Assert.True((await s.Dienst.CreateAsync(wer, s.Verein.Id, Neu(s.GruppeA.Id))).IsNotFound);
    }

    [Fact]
    public async Task Gruppe_AusAnderemVerein_WirdAbgelehnt()
    {
        var s = await AufbauenAsync();
        var anderer = new Club { Name = "Anderer" };
        var fremdeGruppe = new Group { Name = "X", TrainerId = s.TrainerA, ClubId = anderer.Id };
        s.Db.Clubs.Add(anderer);
        s.Db.Groups.Add(fremdeGruppe);
        await s.Db.SaveChangesAsync();

        Assert.True((await s.Dienst.CreateAsync(s.TrainerA, s.Verein.Id, Neu(fremdeGruppe.Id))).IsNotFound);
    }

    [Fact]
    public async Task Ziele_ZeigenWohinDiePersonSchreibenDarf()
    {
        var s = await AufbauenAsync();
        var verwaltung = (await s.Dienst.GetTargetsAsync(s.Verwaltung, s.Verein.Id)).Value!;
        Assert.True(verwaltung.CanWriteClub);
        Assert.Equal(["Gruppe A", "Gruppe B"], verwaltung.Groups.Select(g => g.Name));

        var tom = (await s.Dienst.GetTargetsAsync(s.TrainerA, s.Verein.Id)).Value!;
        Assert.False(tom.CanWriteClub);
        Assert.Equal(["Gruppe A"], tom.Groups.Select(g => g.Name));

        var anna = (await s.Dienst.GetTargetsAsync(s.Anna, s.Verein.Id)).Value!;
        Assert.False(anna.CanWriteClub);
        Assert.Empty(anna.Groups);

        Assert.True((await s.Dienst.GetTargetsAsync(s.Fremd, s.Verein.Id)).IsNotFound);
    }

    // ---- Rechte: lesen ----

    [Fact]
    public async Task Lesen_VereinsweiteSehenAlleImVerein_FremdeNicht()
    {
        var s = await AufbauenAsync();
        var m = await SchreibeAsync(s, s.Verwaltung);

        foreach (var wer in new[] { s.Verwaltung, s.TrainerA, s.Anna, s.Bea, s.Cleo })
            Assert.Contains(m.Id, await SichtbarFuerAsync(s, wer));
        Assert.True((await s.Dienst.GetAsync(s.Fremd, s.Verein.Id)).IsNotFound);
    }

    [Fact]
    public async Task Lesen_GruppenMitteilung_NurMitgliederLeitungBetreuungUndWerSchreibenDarf()
    {
        var s = await AufbauenAsync();
        var m = await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);

        foreach (var wer in new[] { s.Anna, s.TrainerA, s.Betreuung, s.Verwaltung })
            Assert.Contains(m.Id, await SichtbarFuerAsync(s, wer));
        // Mitglied einer fremden Gruppe, Trainerin der anderen Gruppe und Vereinsperson ohne Gruppe sehen sie nicht.
        foreach (var wer in new[] { s.Bea, s.TrainerB, s.Cleo })
            Assert.DoesNotContain(m.Id, await SichtbarFuerAsync(s, wer));
    }

    [Fact]
    public async Task Lesen_NurDieLetzten365Tage_NeuesteZuerst()
    {
        var s = await AufbauenAsync();
        var alt = await SchreibeAsync(s, s.Verwaltung);
        var neu = await SchreibeAsync(s, s.Verwaltung);
        (await s.Db.ClubAnnouncements.FirstAsync(a => a.Id == alt.Id)).CreatedAt = DateTimeOffset.UtcNow.AddDays(-364);
        var zuAlt = await SchreibeAsync(s, s.Verwaltung);
        (await s.Db.ClubAnnouncements.FirstAsync(a => a.Id == zuAlt.Id)).CreatedAt = DateTimeOffset.UtcNow.AddDays(-366);
        await s.Db.SaveChangesAsync();

        var liste = (await s.Dienst.GetAsync(s.Anna, s.Verein.Id)).Value!;

        Assert.Equal([neu.Id, alt.Id], liste.Select(a => a.Id));
        Assert.Equal("Vera Muster", liste[0].AuthorName);
        Assert.Null(liste[0].GroupName);
    }

    // ---- Löschen ----

    [Fact]
    public async Task Loeschen_VerfasserinUndVerwaltung_AndereNicht()
    {
        var s = await AufbauenAsync();
        var m = await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);

        Assert.True((await s.Dienst.DeleteAsync(s.Anna, s.Verein.Id, m.Id)).IsNotFound);
        Assert.True((await s.Dienst.DeleteAsync(s.Betreuung, s.Verein.Id, m.Id)).IsNotFound);
        Assert.True((await s.Dienst.DeleteAsync(s.Fremd, s.Verein.Id, m.Id)).IsNotFound);
        Assert.True((await s.Dienst.DeleteAsync(s.TrainerA, s.Verein.Id, m.Id)).Succeeded);
        Assert.Empty((await s.Dienst.GetAsync(s.Anna, s.Verein.Id)).Value!);

        var zweite = await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);
        Assert.True((await s.Dienst.DeleteAsync(s.Verwaltung, s.Verein.Id, zweite.Id)).Succeeded);
    }

    [Fact]
    public async Task KannLoeschen_StehtImEintrag()
    {
        var s = await AufbauenAsync();
        await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);

        Assert.True((await s.Dienst.GetAsync(s.TrainerA, s.Verein.Id)).Value!.Single().CanDelete);
        Assert.True((await s.Dienst.GetAsync(s.Verwaltung, s.Verein.Id)).Value!.Single().CanDelete);
        Assert.False((await s.Dienst.GetAsync(s.Betreuung, s.Verein.Id)).Value!.Single().CanDelete);
        Assert.False((await s.Dienst.GetAsync(s.Anna, s.Verein.Id)).Value!.Single().CanDelete);
    }

    // ---- Eingabe ----

    [Fact]
    public async Task Eingabe_TitelUndTextPflicht_UndLaengengrenzen()
    {
        var s = await AufbauenAsync();
        Assert.False((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(titel: "  "))).Succeeded);
        Assert.False((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(text: ""))).Succeeded);
        Assert.False((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(titel: new string('x', Textlaengen.MitteilungTitel + 1)))).Succeeded);
        Assert.False((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(text: new string('x', Textlaengen.MitteilungText + 1)))).Succeeded);
        Assert.True((await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(titel: new string('x', Textlaengen.MitteilungTitel), text: new string('y', Textlaengen.MitteilungText)))).Succeeded);
    }

    // ---- Hinweise ----

    [Fact]
    public async Task Hinweis_Verein_AnAlleAusserDieSchreibende_MitLink()
    {
        var s = await AufbauenAsync();
        await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu());

        Assert.DoesNotContain(s.Verwaltung, s.Empfaenger);
        Assert.DoesNotContain(s.Fremd, s.Empfaenger);
        Assert.Equal(s.Empfaenger.Count, s.Empfaenger.Distinct().Count());
        Assert.Contains(s.Anna, s.Empfaenger);
        Assert.Contains(s.TrainerA, s.Empfaenger);
        Assert.Contains(s.Cleo, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.Equal("Neue Mitteilung von Verein: Platz gesperrt", c.Message);
            Assert.Equal($"/verein/mitteilungen?verein={s.Verein.Id}", c.LinkPath);
        });
        Assert.Empty(s.Meldungen.Wichtige);
    }

    [Fact]
    public async Task Hinweis_Gruppe_NurMitgliederLeitungBetreuungVerwaltung_OhneSchreibende()
    {
        var s = await AufbauenAsync();
        await s.Dienst.CreateAsync(s.TrainerA, s.Verein.Id, Neu(s.GruppeA.Id));

        Assert.Equivalent(new[] { s.Anna, s.Betreuung, s.Verwaltung }, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c => Assert.Equal("Neue Mitteilung für Gruppe A: Platz gesperrt", c.Message));
    }

    [Fact]
    public async Task Hinweis_Wichtig_GehtAuchPerMail_SonstNicht()
    {
        var s = await AufbauenAsync();
        await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(wichtig: true));
        Assert.Equivalent(s.Empfaenger, s.Meldungen.Wichtige.Select(w => w.UserId));
        Assert.NotEmpty(s.Meldungen.Wichtige);

        s.Meldungen.Created.Clear();
        s.Meldungen.Wichtige.Clear();
        await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(wichtig: false));
        Assert.NotEmpty(s.Meldungen.Created);
        Assert.Empty(s.Meldungen.Wichtige);
    }

    [Fact]
    public async Task Anlegen_OhneHinweise_FuerSeeder_MeldetNichts()
    {
        var s = await AufbauenAsync();
        await s.Dienst.CreateAsync(s.Verwaltung, s.Verein.Id, Neu(), hinweise: false);
        Assert.Empty(s.Meldungen.Created);
    }

    [Fact]
    public void Controller_TraegtDenVorschauSchalter()
    {
        Assert.NotEmpty(typeof(ClubAnnouncementsController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    // ---- Absage an die ganze Gruppe / den ganzen Verein ----

    private static GroupTrainingScheduleService Gruppentermine(Szene s, bool schalter) =>
        new(s.Db, s.Lookup, s.Meldungen, new Vorschau(schalter));

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Trainingsabsage_SchalterAn_AnAlleOhneAbsager_Aus_NurAnZusager(bool schalter)
    {
        var s = await AufbauenAsync();
        var zweite = Guid.NewGuid();
        s.Lookup.Register(zweite, "dora@dogity.test", "Dora", "Muster");
        var dritte = Guid.NewGuid();
        s.Lookup.Register(dritte, "emil@dogity.test", "Emil", "Muster");
        s.Db.GroupMembers.AddRange(
            new GroupMember { GroupId = s.GruppeA.Id, UserId = zweite, Status = GroupMemberStatus.Active },
            new GroupMember { GroupId = s.GruppeA.Id, UserId = dritte, Status = GroupMemberStatus.Active });
        var termin = new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.GruppeA.Id, StartsAt = DateTimeOffset.UtcNow.AddDays(3) };
        s.Db.GroupTrainingSessions.Add(termin);
        s.Db.GroupTrainingSessionResponses.AddRange(
            new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = s.Anna, IsAttending = true },
            new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = zweite, IsAttending = false });
        await s.Db.SaveChangesAsync();
        var dienst = Gruppentermine(s, schalter);

        await dienst.CancelSessionAsync(s.TrainerA, termin.Id);

        // Anna hat zugesagt, Dora abgesagt, Emil nicht geantwortet; die Handelnde bekommt nie etwas.
        var erwartet = schalter ? new[] { s.Anna, dritte } : new[] { s.Anna };
        Assert.Equivalent(erwartet, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c => Assert.StartsWith("Das Training Gruppe A am ", c.Message));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Vereinsterminabsage_SchalterAn_AnAlleOhneAbsager_Aus_NurAnZusager(bool schalter)
    {
        var s = await AufbauenAsync();
        var gruppentermine = Gruppentermine(s, schalter);
        var kalender = new ClubCalendarService(s.Db, gruppentermine, s.Meldungen, new Vorschau(schalter));
        var termin = (await kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id,
            new SaveClubEventRequest("Fest", DateTimeOffset.UtcNow.AddDays(5), 120, null, null), hinweise: false)).Value!;
        await kalender.RespondAsync(s.Anna, s.Verein.Id, termin.Id, true);
        await kalender.RespondAsync(s.Bea, s.Verein.Id, termin.Id, false);
        s.Meldungen.Created.Clear();

        await kalender.CancelEventAsync(s.Verwaltung, s.Verein.Id, termin.Id);

        if (schalter)
        {
            Assert.DoesNotContain(s.Bea, s.Empfaenger);
            Assert.DoesNotContain(s.Verwaltung, s.Empfaenger);
            Assert.Contains(s.Anna, s.Empfaenger);
            Assert.Contains(s.Cleo, s.Empfaenger);
            Assert.Equal(s.Empfaenger.Count, s.Empfaenger.Distinct().Count());
        }
        else
            Assert.Equal([s.Anna], s.Empfaenger);
    }

    // ---- Aufbewahrung ----

    [Fact]
    public async Task Aufbewahrung_366TageWeg_364Bleiben_AuchGeloeschte()
    {
        var s = await AufbauenAsync();
        var jetzt = DateTimeOffset.UtcNow;
        ClubAnnouncement Zeile(int tage, bool geloescht = false) => new()
        {
            ClubId = s.Verein.Id, Title = "t", Body = "b", CreatedAt = jetzt.AddDays(-tage), DeletedAt = geloescht ? jetzt : null,
        };
        var alt = Zeile(366); var altGeloescht = Zeile(366, true); var jung = Zeile(364); var jungGeloescht = Zeile(364, true);
        s.Db.ClubAnnouncements.AddRange(alt, altGeloescht, jung, jungGeloescht);
        await s.Db.SaveChangesAsync();

        var ergebnis = await new AufbewahrungCleanup(s.Db).CleanupAsync(jetzt);

        Assert.Equal(2, ergebnis.Mitteilungen);
        var rest = (await s.Db.ClubAnnouncements.IgnoreQueryFilters().Select(a => a.Id).ToListAsync());
        Assert.Equivalent(new[] { jung.Id, jungGeloescht.Id }, rest);
        Assert.Equal(365, Aufbewahrungsfristen.MitteilungenTage);
    }

    // ---- Konto ----

    private static AccountDataService Konto(Szene s) => new(s.Db, s.Lookup, s.Meldungen);

    [Fact]
    public async Task Export_EnthaeltNurSelbstGeschriebeneMitteilungen()
    {
        var s = await AufbauenAsync();
        await SchreibeAsync(s, s.Verwaltung);
        await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);

        var export = (await Konto(s).ExportAsync(s.TrainerA)).Value!;

        var zeile = Assert.Single(export.Mitteilungen!);
        Assert.Equal("Verein", zeile.Verein);
        Assert.Equal("Gruppe A", zeile.Gruppe);
        Assert.Equal("Platz gesperrt", zeile.Titel);
        Assert.Equal("Heute kein Training.", zeile.Text);
    }

    [Fact]
    public async Task Kontoloeschung_LoestDieVerfasserin_DieMitteilungBleibt()
    {
        var s = await AufbauenAsync();
        var m = await SchreibeAsync(s, s.TrainerA, s.GruppeA.Id);

        await Konto(s).PurgeAsync(s.TrainerA);

        var zeile = await s.Db.ClubAnnouncements.IgnoreQueryFilters().SingleAsync(a => a.Id == m.Id);
        Assert.Null(zeile.CreatedByUserId);
        var gelesen = (await s.Dienst.GetAsync(s.Anna, s.Verein.Id)).Value!;
        Assert.Null(Assert.Single(gelesen).AuthorName);
    }
}
