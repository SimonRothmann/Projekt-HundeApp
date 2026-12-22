using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Kurs -> Mitglied (VL7): persönlicher Link einer Kursanmeldung, öffentliche Vorschau, Annehmen,
/// Zugang der Kursteilnehmenden ohne Vereinsmitgliedschaft, Datenexport und Kontolöschung.
/// </summary>
public class KursEinladungTests
{
    private sealed class Szene
    {
        public required AnmeldeAufbau A { get; init; }
        public required FakeUserLookupService Lookup { get; init; }
        public required KursEinladungService Dienst { get; init; }
        public required ClubService Vereine { get; init; }
        public ApplicationDbContext Db => A.Db;
        public Guid Person { get; } = Guid.NewGuid();
    }

    private static async Task<Szene> AufbauenAsync()
    {
        var a = await AnmeldeAufbau.ErzeugeAsync();
        var lookup = new FakeUserLookupService();
        lookup.Register(a.Leitung, "leitung@dogity.test", "Lea", "Leitung");
        var vereine = new ClubService(a.Db, lookup, a.Meldungen, new TrainerRoleService(a.Db, lookup), new Vorschau(true));
        var szene = new Szene
        {
            A = a, Lookup = lookup, Vereine = vereine,
            Dienst = new KursEinladungService(a.Db, vereine, lookup, a.Meldungen),
        };
        lookup.Register(szene.Person, "paula@dogity.test", "Paula", "Neu");
        return szene;
    }

    private static async Task<(GroupRegistration Zeile, string Code)> EingeladeneAsync(Szene s, string rufname = "Bella")
    {
        var zeile = await s.A.AnmeldungAsync(rufname);
        var link = (await s.Dienst.InviteAsync(s.A.Leitung, zeile.Id)).Value!;
        return (zeile, link.Pfad["/kurs/".Length..]);
    }

    // ---- Einladen ----

    [Fact]
    public async Task Einladen_Trainerinnen_ja_Fremde_nein()
    {
        var s = await AufbauenAsync();
        var zeile = await s.A.AnmeldungAsync();

        Assert.True((await s.Dienst.InviteAsync(s.A.Leitung, zeile.Id)).Succeeded);
        Assert.True((await s.Dienst.InviteAsync(s.A.CoTrainerin, zeile.Id)).Succeeded);
        Assert.True((await s.Dienst.InviteAsync(s.A.VereinsTrainerin, zeile.Id)).Succeeded);
        var fremd = await s.Dienst.InviteAsync(s.A.Fremde, zeile.Id);
        Assert.False(fremd.Succeeded);
        Assert.True(fremd.IsNotFound);
    }

    [Fact]
    public async Task Einladen_NeuerCodeErsetztDenAlten_14Tage()
    {
        var s = await AufbauenAsync();
        var zeile = await s.A.AnmeldungAsync();
        var erster = (await s.Dienst.InviteAsync(s.A.Leitung, zeile.Id)).Value!;
        var zweiter = (await s.Dienst.InviteAsync(s.A.Leitung, zeile.Id)).Value!;

        Assert.NotEqual(erster.Pfad, zweiter.Pfad);
        Assert.StartsWith("/kurs/", zweiter.Pfad);
        Assert.InRange(zweiter.GueltigBis, DateTimeOffset.UtcNow.AddDays(13.9), DateTimeOffset.UtcNow.AddDays(14.1));
        Assert.True((await s.Dienst.GetPreviewAsync(erster.Pfad["/kurs/".Length..])).IsNotFound);
        Assert.True((await s.Dienst.GetPreviewAsync(zweiter.Pfad["/kurs/".Length..])).Succeeded);
    }

    [Fact]
    public async Task Einladen_NichtMoeglich_WennSchonVerknuepft()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);

        Assert.False((await s.Dienst.InviteAsync(s.A.Leitung, zeile.Id)).Succeeded);
    }

    /// <summary>
    /// Entfernte Mitglieder bleiben als Zeile mit DeletedAt stehen, der eindeutige Index gilt auch für sie: Eine zweite
    /// Zeile wäre auf PostgreSQL ein 500er (die In-Memory-Datenbank der Tests kennt den Index nicht).
    /// </summary>
    [Fact]
    public async Task Annehmen_FrueheresMitglied_BelebtDieAlteZeile()
    {
        var s = await AufbauenAsync();
        s.Db.GroupMembers.Add(new GroupMember
        {
            GroupId = s.A.Gruppe.Id, UserId = s.Person, JoinedAt = DateTimeOffset.UtcNow.AddYears(-1), DeletedAt = DateTimeOffset.UtcNow.AddDays(-5),
        });
        await s.Db.SaveChangesAsync();
        var (_, code) = await EingeladeneAsync(s);

        Assert.True((await s.Dienst.AcceptAsync(s.Person, code, false)).Succeeded);

        var zeile = Assert.Single(await s.Db.GroupMembers.IgnoreQueryFilters()
            .Where(m => m.GroupId == s.A.Gruppe.Id && m.UserId == s.Person).ToListAsync());
        Assert.Null(zeile.DeletedAt);
        Assert.Equal(GroupMemberStatus.Active, zeile.Status);
        Assert.True(zeile.JoinedAt > DateTimeOffset.UtcNow.AddMinutes(-1));
    }

    [Fact]
    public async Task Liste_ZeigtHasAccountUndOffenenAblauf_NieDenCode()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);

        var offen = (await s.A.Dienst.ListAsync(s.A.Leitung, s.A.Gruppe.Id)).Value!.Single();
        Assert.False(offen.HasAccount);
        Assert.NotNull(offen.InviteExpiresAt);

        // Abgelaufen: kein Ablauf mehr in der Liste.
        (await s.Db.GroupRegistrations.FirstAsync(r => r.Id == zeile.Id)).InviteExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
        await s.Db.SaveChangesAsync();
        Assert.Null((await s.A.Dienst.ListAsync(s.A.Leitung, s.A.Gruppe.Id)).Value!.Single().InviteExpiresAt);

        (await s.Db.GroupRegistrations.FirstAsync(r => r.Id == zeile.Id)).InviteExpiresAt = DateTimeOffset.UtcNow.AddDays(1);
        await s.Db.SaveChangesAsync();
        await s.Dienst.AcceptAsync(s.Person, code, false);
        var verknuepft = (await s.A.Dienst.ListAsync(s.A.Leitung, s.A.Gruppe.Id)).Value!.Single();
        Assert.True(verknuepft.HasAccount);
        Assert.Null(verknuepft.InviteExpiresAt);
    }

    // ---- Vorschau ----

    [Fact]
    public async Task Vorschau_ZeigtNurVereinGruppeUndRufname()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s, "Fiete");

        var vorschau = (await s.Dienst.GetPreviewAsync(code)).Value!;

        Assert.Equal(new KursEinladungVorschauDto("Hundesportverein Nord", "Welpengruppe", "Fiete"), vorschau);
        Assert.Equal(3, typeof(KursEinladungVorschauDto).GetProperties().Length);
    }

    [Fact]
    public async Task Vorschau_UnbekanntAbgelaufenBenutzt_EinheitlichNotFound()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);

        var unbekannt = await s.Dienst.GetPreviewAsync(ClubInviteCode.Erzeugen());
        var formfalsch = await s.Dienst.GetPreviewAsync("zu-kurz");

        (await s.Db.GroupRegistrations.FirstAsync(r => r.Id == zeile.Id)).InviteExpiresAt = DateTimeOffset.UtcNow.AddSeconds(-1);
        await s.Db.SaveChangesAsync();
        var abgelaufen = await s.Dienst.GetPreviewAsync(code);

        (await s.Db.GroupRegistrations.FirstAsync(r => r.Id == zeile.Id)).InviteExpiresAt = DateTimeOffset.UtcNow.AddDays(1);
        await s.Db.SaveChangesAsync();
        await s.Dienst.AcceptAsync(s.Person, code, false);
        var benutzt = await s.Dienst.GetPreviewAsync(code);

        foreach (var r in new[] { unbekannt, formfalsch, abgelaufen, benutzt })
        {
            Assert.True(r.IsNotFound);
            Assert.Equal(unbekannt.Errors, r.Errors);
        }
    }

    // ---- Annehmen ----

    [Fact]
    public async Task Annehmen_MachtAktivesMitglied_VerknuepftUndLoeschtDenCode()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s, "Fiete");

        var ergebnis = await s.Dienst.AcceptAsync(s.Person, code, false);

        Assert.True(ergebnis.Succeeded);
        Assert.Equal("Welpengruppe", ergebnis.Value!.GroupName);
        Assert.Equal("Hundesportverein Nord", ergebnis.Value.ClubName);
        Assert.Equal("Fiete", ergebnis.Value.Hund.Name);
        Assert.False(ergebnis.Value.HatHundGleichenNamens);
        var mitglied = await s.Db.GroupMembers.SingleAsync(m => m.UserId == s.Person);
        Assert.Equal(GroupMemberStatus.Active, mitglied.Status);
        var gespeichert = await s.Db.GroupRegistrations.SingleAsync(r => r.Id == zeile.Id);
        Assert.Equal(s.Person, gespeichert.LinkedUserId);
        Assert.Null(gespeichert.InviteCode);
        Assert.Null(gespeichert.InviteExpiresAt);
        // Einmal verwendbar.
        Assert.True((await s.Dienst.AcceptAsync(Guid.NewGuid(), code, false)).IsNotFound);
    }

    [Fact]
    public async Task Annehmen_Hundevorbelegung_OhneTelefonUndNotiz()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);
        (await s.Db.GroupRegistrations.FirstAsync(r => r.Id == zeile.Id)).Notes = "Geheim";
        await s.Db.SaveChangesAsync();

        var ergebnis = (await s.Dienst.AcceptAsync(s.Person, code, false)).Value!;

        Assert.Equal(["Name", "Breed", "BirthDate"], typeof(KursHundDto).GetProperties().Select(p => p.Name));
        Assert.Equal("Labrador", ergebnis.Hund.Breed);
        Assert.Equal(zeile.DogBirthDate, ergebnis.Hund.BirthDate);
        Assert.DoesNotContain("0721", System.Text.Json.JsonSerializer.Serialize(ergebnis));
        Assert.DoesNotContain("Geheim", System.Text.Json.JsonSerializer.Serialize(ergebnis));
    }

    [Fact]
    public async Task Annehmen_ErkenntEigenenHundGleichenNamens_GrossKleinEgal()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s, "Bella");
        var hund = new Dog { Name = "BELLA" };
        s.Db.Dogs.Add(hund);
        s.Db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = s.Person });
        await s.Db.SaveChangesAsync();

        Assert.True((await s.Dienst.AcceptAsync(s.Person, code, false)).Value!.HatHundGleichenNamens);
    }

    [Fact]
    public async Task Annehmen_ArchivierterHundZaehltNicht()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s, "Bella");
        var hund = new Dog { Name = "Bella", ArchivedAt = DateTimeOffset.UtcNow };
        s.Db.Dogs.Add(hund);
        s.Db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = s.Person });
        await s.Db.SaveChangesAsync();

        Assert.False((await s.Dienst.AcceptAsync(s.Person, code, false)).Value!.HatHundGleichenNamens);
    }

    [Fact]
    public async Task Annehmen_Gastkonto_NotFound()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);
        s.Lookup.Gaeste.Add(s.Person);

        Assert.True((await s.Dienst.AcceptAsync(s.Person, code, false)).IsNotFound);
        Assert.Empty(s.Db.GroupMembers.Where(m => m.UserId == s.Person));
        Assert.Null((await s.Db.GroupRegistrations.SingleAsync(r => r.Id == zeile.Id)).LinkedUserId);
    }

    [Fact]
    public async Task Annehmen_SchonGruppenmitglied_IstOk_OhneZweiteZeile()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s);
        s.Db.GroupMembers.Add(new GroupMember { GroupId = s.A.Gruppe.Id, UserId = s.Person, Status = GroupMemberStatus.Active });
        await s.Db.SaveChangesAsync();

        Assert.True((await s.Dienst.AcceptAsync(s.Person, code, false)).Succeeded);
        Assert.Single(s.Db.GroupMembers.Where(m => m.UserId == s.Person));
    }

    [Fact]
    public async Task Annehmen_OffeneGruppenanfrageWirdAktiv()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s);
        s.Db.GroupMembers.Add(new GroupMember { GroupId = s.A.Gruppe.Id, UserId = s.Person, Status = GroupMemberStatus.Pending });
        await s.Db.SaveChangesAsync();

        await s.Dienst.AcceptAsync(s.Person, code, false);

        Assert.Equal(GroupMemberStatus.Active, (await s.Db.GroupMembers.SingleAsync(m => m.UserId == s.Person)).Status);
    }

    [Fact]
    public async Task Annehmen_OhneHaken_KeineVereinsanfrage()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s);

        await s.Dienst.AcceptAsync(s.Person, code, joinClub: false);

        Assert.Empty(s.Db.ClubMemberships.Where(m => m.UserId == s.Person));
    }

    [Fact]
    public async Task Annehmen_MitHaken_LegtNormaleBeitrittsanfrageAn_MitHinweisAnDieVerwaltung()
    {
        var s = await AufbauenAsync();
        var verwaltung = Guid.NewGuid();
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.A.Verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        await s.Db.SaveChangesAsync();
        var (_, code) = await EingeladeneAsync(s);

        await s.Dienst.AcceptAsync(s.Person, code, joinClub: true);

        var anfrage = await s.Db.ClubMemberships.SingleAsync(m => m.UserId == s.Person);
        Assert.Equal(ClubMembershipStatus.Pending, anfrage.Status);
        Assert.Contains(s.A.Meldungen.Created, c => c.UserId == verwaltung && c.LinkPath == "/trainer/anfragen");
    }

    [Fact]
    public async Task Annehmen_MitHaken_SchonVereinsmitglied_KeineAnfrage()
    {
        var s = await AufbauenAsync();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.A.Verein.Id, UserId = s.Person, Status = ClubMembershipStatus.Approved });
        await s.Db.SaveChangesAsync();
        var (_, code) = await EingeladeneAsync(s);

        Assert.True((await s.Dienst.AcceptAsync(s.Person, code, joinClub: true)).Succeeded);

        Assert.Single(s.Db.ClubMemberships.Where(m => m.UserId == s.Person));
    }

    [Fact]
    public async Task Annehmen_Hinweis_AnLeitungUndMitBetreuung_NieAnDieAnnehmende()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s);
        s.A.Meldungen.Created.Clear();

        await s.Dienst.AcceptAsync(s.Person, code, false);

        var empfaenger = s.A.Meldungen.Created.Select(c => c.UserId).ToList();
        Assert.Equivalent(new[] { s.A.Leitung, s.A.CoTrainerin }, empfaenger);
        var text = s.A.Meldungen.Created.First().Message;
        Assert.Equal("Paula Neu hat die Einladung angenommen und ist jetzt in der Gruppe \"Welpengruppe\".", text);
        Assert.Equal($"/trainer/{s.A.Gruppe.Id}?ansicht=anmeldungen", s.A.Meldungen.Created.First().LinkPath);
    }

    // ---- Zugang ohne Vereinsmitgliedschaft ----

    [Fact]
    public async Task Kursteilnehmende_SehenNurGruppenMitteilungen_NichtVereinsweite()
    {
        var s = await AufbauenAsync();
        var verwaltung = Guid.NewGuid();
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.A.Verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        var andere = new Group { Name = "Junghunde", TrainerId = s.A.Leitung, ClubId = s.A.Verein.Id };
        s.Db.Groups.Add(andere);
        await s.Db.SaveChangesAsync();
        var mitteilungen = new ClubAnnouncementService(s.Db, s.Lookup, s.A.Meldungen);
        await mitteilungen.CreateAsync(verwaltung, s.A.Verein.Id, new SaveClubAnnouncementRequest(null, "Fest", "Für alle", false));
        await mitteilungen.CreateAsync(s.A.Leitung, s.A.Verein.Id, new SaveClubAnnouncementRequest(s.A.Gruppe.Id, "Welpen", "Eigene", false));
        await mitteilungen.CreateAsync(s.A.Leitung, s.A.Verein.Id, new SaveClubAnnouncementRequest(andere.Id, "Junge", "Fremde Gruppe", false));
        var (_, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);

        var gelesen = (await mitteilungen.GetAsync(s.Person, s.A.Verein.Id)).Value!;

        Assert.Equal(["Welpen"], gelesen.Select(m => m.Title));
        Assert.False(gelesen.Single().CanDelete);
        // Ohne Gruppe (und ohne Verein) bleibt es bei 404.
        Assert.True((await mitteilungen.GetAsync(Guid.NewGuid(), s.A.Verein.Id)).IsNotFound);
        // Schreiben dürfen sie nicht.
        Assert.True((await mitteilungen.CreateAsync(s.Person, s.A.Verein.Id, new SaveClubAnnouncementRequest(s.A.Gruppe.Id, "x", "y", false))).IsNotFound);
    }

    [Fact]
    public async Task Kursteilnehmende_ZaehlenAlsMitgliedFuerDenReiterVerein_EingeladeneNicht()
    {
        var s = await AufbauenAsync();
        var eingeladen = Guid.NewGuid();
        s.Db.GroupMembers.Add(new GroupMember { GroupId = s.A.Gruppe.Id, UserId = eingeladen, Status = GroupMemberStatus.Invited });
        await s.Db.SaveChangesAsync();
        var (_, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);

        Assert.True(await s.Vereine.IsMemberAnywhereAsync(s.Person));
        Assert.False(await s.Vereine.IsMemberAnywhereAsync(eingeladen));
    }

    [Fact]
    public async Task Vereinsgruppen_Kursteilnehmende_SehenNurDieEigenenGruppen()
    {
        var s = await AufbauenAsync();
        s.Db.Groups.Add(new Group { Name = "Junghunde", TrainerId = s.A.Leitung, ClubId = s.A.Verein.Id });
        await s.Db.SaveChangesAsync();
        var (_, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);
        var gruppen = new GroupService(s.Db, s.Lookup, new TrainerRoleService(s.Db, s.Lookup), s.A.Meldungen, new Vorschau(true), TimeProvider.System);

        var liste = (await gruppen.GetGroupsByClubAsync(s.Person, s.A.Verein.Id)).Value!;

        Assert.Equal("Welpengruppe", Assert.Single(liste).Name);
        Assert.True((await gruppen.GetGroupsByClubAsync(Guid.NewGuid(), s.A.Verein.Id)).IsNotFound);
    }

    [Fact]
    public async Task MeineGruppen_NennenDenVerein()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);
        var gruppen = new GroupService(s.Db, s.Lookup, new TrainerRoleService(s.Db, s.Lookup), s.A.Meldungen, new Vorschau(true), TimeProvider.System);

        Assert.Equal(s.A.Verein.Id, Assert.Single((await gruppen.GetMyMembershipsAsync(s.Person)).Value!).ClubId);
    }

    // ---- Schalter ----

    [Fact]
    public void Controller_TraegtDenVorschauSchalter()
    {
        Assert.NotEmpty(typeof(KursEinladungenController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    // ---- Konto ----

    private static AccountDataService Konto(Szene s) => new(s.Db, s.Lookup, s.A.Meldungen);

    [Fact]
    public async Task Export_EnthaeltDieVerknuepfteAnmeldung_OhneTelefon()
    {
        var s = await AufbauenAsync();
        var (_, code) = await EingeladeneAsync(s, "Fiete");
        await s.Dienst.AcceptAsync(s.Person, code, false);

        var export = (await Konto(s).ExportAsync(s.Person)).Value!;

        var zeile = Assert.Single(export.Kursanmeldungen!);
        Assert.Equal("Hundesportverein Nord", zeile.Verein);
        Assert.Equal("Welpengruppe", zeile.Gruppe);
        Assert.Equal("Fiete", zeile.Rufname);
        Assert.DoesNotContain("0721", System.Text.Json.JsonSerializer.Serialize(export));
        // Die Trainer:in bekommt in ihrer Auskunft keine fremden Anmeldungen.
        Assert.Empty((await Konto(s).ExportAsync(s.A.Leitung)).Value!.Kursanmeldungen!);
    }

    [Fact]
    public async Task Kontoloeschung_LoestDieVerknuepfung_DieAnmeldungBleibtDemVerein()
    {
        var s = await AufbauenAsync();
        var (zeile, code) = await EingeladeneAsync(s);
        await s.Dienst.AcceptAsync(s.Person, code, false);

        await Konto(s).PurgeAsync(s.Person);

        var rest = await s.Db.GroupRegistrations.IgnoreQueryFilters().SingleAsync(r => r.Id == zeile.Id);
        Assert.Null(rest.LinkedUserId);
        Assert.Equal("Anna", rest.FirstName);
    }
}
