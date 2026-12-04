using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Die Vereinsliste mit Stammdaten (Paket VL8, Teil A): Rechte (lesen mit dem Vorstand, schreiben Mitgliederverwaltung
/// und Verwaltung), Konten und Personen ohne Konto in einer Liste, Eindeutigkeit der Nummer, Eintritt/Austritt, die
/// eine Ebene der Familie, Zuordnen, das Ende der Dogity-Mitgliedschaft, die Aufbewahrung, der Datenexport und der
/// Vorschau-Schalter.
/// </summary>
public class ClubMemberRecordTests
{
    private static readonly DateTimeOffset Jetzt = new(2026, 10, 20, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Heute = new(2026, 10, 20);

    private sealed class FesteUhr : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    private sealed record Welt(
        ApplicationDbContext Db,
        FakeUserLookupService Nutzer,
        FakeNotificationService Meldungen,
        ClubMemberRecordService Dienst,
        Club Verein,
        Guid Verwaltung,
        Guid Max,
        Guid Anna);

    private static async Task<Welt> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var nutzer = new FakeUserLookupService();
        var verein = new Club { Name = "Hundesportverein Nord" };
        db.Clubs.Add(verein);
        var verwaltung = Guid.NewGuid();
        nutzer.Register(verwaltung, "verwaltung@example.org", "Vera", "Verwaltung");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        var max = Guid.NewGuid();
        nutzer.Register(max, "max@example.org", "Max", "Mustermann");
        var anna = Guid.NewGuid();
        nutzer.Register(anna, "anna@example.org", "Anna", "Abel");
        db.ClubMemberships.AddRange(
            new ClubMembership { ClubId = verein.Id, UserId = max, Status = ClubMembershipStatus.Approved },
            new ClubMembership { ClubId = verein.Id, UserId = anna, Status = ClubMembershipStatus.Approved });
        await db.SaveChangesAsync();
        return new Welt(db, nutzer, new FakeNotificationService(), new ClubMemberRecordService(db, nutzer, new FesteUhr()), verein, verwaltung, max, anna);
    }

    private static SaveClubMemberRecordRequest Person(string vorname = "Karl", string nachname = "Klein", string? nummer = null,
        DateOnly? ein = null, DateOnly? aus = null, Guid? kopf = null) =>
        new(vorname, nachname, nummer, ein, aus, kopf);

    private static SaveClubMemberRecordRequest Angaben(string? nummer = null, DateOnly? ein = null, DateOnly? aus = null, Guid? kopf = null) =>
        new(null, null, nummer, ein, aus, kopf);

    private static async Task<Guid> AnlegenAsync(Welt w, SaveClubMemberRecordRequest? request = null)
    {
        var ergebnis = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, request ?? Person());
        Assert.True(ergebnis.Succeeded, string.Join(";", ergebnis.Errors));
        return ergebnis.Value!.RecordId!.Value;
    }

    private static async Task<Guid> KontoAnlegenAsync(Welt w, Guid konto, SaveClubMemberRecordRequest? request = null)
    {
        var ergebnis = await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, konto, request ?? Angaben(konto.ToString("N")[..8]));
        Assert.True(ergebnis.Succeeded, string.Join(";", ergebnis.Errors));
        return ergebnis.Value!.RecordId!.Value;
    }

    private static async Task<IReadOnlyList<ClubMemberListItemDto>> ListeAsync(Welt w) =>
        (await w.Dienst.GetListAsync(w.Verwaltung, w.Verein.Id)).Value!;

    private static ClubService Vereine(Welt w) => new(w.Db, w.Nutzer, w.Meldungen, new TrainerRoleService(w.Db, w.Nutzer), new Vorschau(false));

    // ------------------------------------------------------------ Rechte

    /// <summary>Rolle, darf lesen, darf schreiben.</summary>
    public static TheoryData<ClubRole, bool, bool> Zugriff => new()
    {
        { 0, false, false },
        { ClubRole.Training, false, false },
        { ClubRole.Ausbildungswart, false, false },
        { ClubRole.Training | ClubRole.Ausbildungswart, false, false },
        { ClubRole.Vorstand, true, false },
        { ClubRole.Vorstand | ClubRole.Training, true, false },
        { ClubRole.Mitgliederverwaltung, true, true },
        { ClubRole.Verwaltung, true, true },
        { ClubRole.Vorstand | ClubRole.Mitgliederverwaltung, true, true },
    };

    [Theory]
    [MemberData(nameof(Zugriff))]
    public async Task Lesen_MitgliederverwaltungVerwaltungVorstand_Schreiben_MitgliederverwaltungUndVerwaltung(ClubRole rollen, bool lesen, bool schreiben)
    {
        var w = await AufbauenAsync();
        var satz = await AnlegenAsync(w);
        await KontoAnlegenAsync(w, w.Max);
        var person = Guid.NewGuid();
        w.Nutzer.Register(person, "p@example.org", "Pia", "Person");
        // Ohne Rolle ist die Person ein gewöhnliches Mitglied.
        if (rollen != 0) w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = w.Verein.Id, UserId = person, Role = rollen });
        else w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = person, Status = ClubMembershipStatus.Approved });
        await w.Db.SaveChangesAsync();
        var id = w.Verein.Id;

        var lesend = await w.Dienst.GetListAsync(person, id);
        Assert.Equal(lesen, lesend.Succeeded);
        if (!lesen) Assert.True(lesend.IsNotFound);

        var schreibend = new List<Result>
        {
            await w.Dienst.CreateAsync(person, id, Person("Neu", "Person")),
            await w.Dienst.UpdateRecordAsync(person, id, satz, Person("Karl", "Kleiner")),
            await w.Dienst.SetAccountAsync(person, id, w.Anna, Angaben("77")),
            await w.Dienst.LinkAsync(person, id, satz, new LinkClubMemberRecordRequest(w.Anna)),
            await w.Dienst.DeleteRecordAsync(person, id, satz),
        };
        Assert.Equal(schreiben ? 0 : 5, schreibend.Count(e => e.IsNotFound));
        if (!schreiben)
        {
            // Nichts hat sich geändert.
            Assert.Equal(2, await w.Db.ClubMemberRecords.CountAsync());
            Assert.Equal("Klein", (await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == satz)).LastName);
        }
    }

    [Fact]
    public async Task FremderVerein_IstFuerDieVerwaltungEinesAnderenVereinsNichtGefunden()
    {
        var w = await AufbauenAsync();
        var satz = await AnlegenAsync(w);
        var fremd = new Club { Name = "Fremder Verein" };
        var fremdeVerwaltung = Guid.NewGuid();
        w.Db.Clubs.Add(fremd);
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = fremd.Id, UserId = fremdeVerwaltung, Role = ClubRole.Verwaltung });
        await w.Db.SaveChangesAsync();

        Assert.True((await w.Dienst.GetListAsync(fremdeVerwaltung, w.Verein.Id)).IsNotFound);
        Assert.True((await w.Dienst.CreateAsync(fremdeVerwaltung, w.Verein.Id, Person())).IsNotFound);
        Assert.True((await w.Dienst.UpdateRecordAsync(fremdeVerwaltung, w.Verein.Id, satz, Person())).IsNotFound);
        // Der Datensatz des einen Vereins ist im eigenen Verein nicht auffindbar.
        Assert.True((await w.Dienst.UpdateRecordAsync(fremdeVerwaltung, fremd.Id, satz, Person())).IsNotFound);
        Assert.True((await w.Dienst.DeleteRecordAsync(fremdeVerwaltung, fremd.Id, satz)).IsNotFound);
        Assert.Empty((await w.Dienst.GetListAsync(fremdeVerwaltung, fremd.Id)).Value!);
    }

    // ------------------------------------------------------------ Liste

    [Fact]
    public async Task Liste_VereintKontenUndPersonenOhneKonto_NurFreigegebeneMitglieder_NachNachname()
    {
        var w = await AufbauenAsync();
        foreach (var status in new[] { ClubMembershipStatus.Pending, ClubMembershipStatus.Rejected, ClubMembershipStatus.Invited })
        {
            var nutzer = Guid.NewGuid();
            w.Nutzer.Register(nutzer, $"{status}@example.org", status.ToString(), "Offen");
            w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = nutzer, Status = status });
        }
        await w.Db.SaveChangesAsync();
        await AnlegenAsync(w, Person("Karl", "Klein", "A-12", new DateOnly(2010, 3, 1)));
        await KontoAnlegenAsync(w, w.Max, Angaben("0815", new DateOnly(2015, 5, 5)));

        var liste = await ListeAsync(w);

        // Anna (ohne Stammdaten) und Max (mit) haben Konten, Vera nur eine Rolle, Karl kein Konto; Pending, Rejected und Invited fehlen.
        Assert.Equal(["Anna Abel", "Karl Klein", "Max Mustermann", "Vera Verwaltung"], liste.Select(i => i.DisplayName));
        var anna = liste[0];
        Assert.Equal((true, null, null, null), (anna.HasAccount, anna.RecordId, anna.MemberNumber, anna.JoinedOn));
        Assert.Equal(w.Anna, anna.UserId);
        var karl = liste[1];
        Assert.Equal((false, null, "A-12", new DateOnly(2010, 3, 1)), (karl.HasAccount, karl.UserId, karl.MemberNumber, karl.JoinedOn));
        Assert.NotNull(karl.RecordId);
        var max = liste[2];
        Assert.Equal((true, "0815"), (max.HasAccount, max.MemberNumber));
    }

    [Fact]
    public async Task Liste_EinKontoOhneNachnameSortiertNachVornamen_EinGeloeschtesKontoFehlt()
    {
        var w = await AufbauenAsync();
        var ohneName = Guid.NewGuid();
        w.Nutzer.Register(ohneName, "x@example.org", "Zora", "");
        var weg = Guid.NewGuid();
        w.Db.ClubMemberships.AddRange(
            new ClubMembership { ClubId = w.Verein.Id, UserId = ohneName, Status = ClubMembershipStatus.Approved },
            new ClubMembership { ClubId = w.Verein.Id, UserId = weg, Status = ClubMembershipStatus.Approved });
        await w.Db.SaveChangesAsync();

        Assert.Equal(["Anna Abel", "Max Mustermann", "Vera Verwaltung", "Zora"], (await ListeAsync(w)).Select(i => i.DisplayName));
    }

    [Fact]
    public async Task Liste_AusgetretenIstWer_DessenAustrittVorHeuteLiegt_AuchInDerVereinszeit()
    {
        var w = await AufbauenAsync();
        await AnlegenAsync(w, Person("Vor", "Gestern", aus: Heute.AddDays(-1)));
        await AnlegenAsync(w, Person("Zum", "Heute", aus: Heute));
        await AnlegenAsync(w, Person("Zum", "Jahresende", aus: new DateOnly(2026, 12, 31)));
        await AnlegenAsync(w, Person("Noch", "Dabei"));

        var liste = (await ListeAsync(w)).ToDictionary(i => i.LastName);

        Assert.True(liste["Gestern"].IsFormer);
        Assert.False(liste["Heute"].IsFormer);
        Assert.False(liste["Jahresende"].IsFormer);
        Assert.False(liste["Dabei"].IsFormer);
    }

    // ------------------------------------------------------------ Eingaben

    [Fact]
    public async Task Person_NameIstPflichtUndBegrenzt()
    {
        var w = await AufbauenAsync();
        var id = w.Verein.Id;

        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, id, Person(vorname: " "))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, id, Person(nachname: ""))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, id, Person(vorname: new string('a', Textlaengen.MitgliedsName + 1)))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, id, Person(nachname: new string('b', Textlaengen.MitgliedsName + 1)))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, id, Person(nummer: new string('1', Textlaengen.Mitgliedsnummer + 1)))).Succeeded);
        var gut = await w.Dienst.CreateAsync(w.Verwaltung, id, Person(new string('a', Textlaengen.MitgliedsName), new string('b', Textlaengen.MitgliedsName), new string('1', Textlaengen.Mitgliedsnummer)));
        Assert.True(gut.Succeeded);
    }

    [Fact]
    public async Task Person_NamenWerdenGetrimmt_LeereNummerIstNull_NamensgleicheSindErlaubt()
    {
        var w = await AufbauenAsync();

        var erste = (await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("  Karl ", " Klein  ", "  "))).Value!;
        var zweite = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("Karl", "Klein"));

        Assert.Equal(("Karl", "Klein", null), (erste.FirstName, erste.LastName, erste.MemberNumber));
        Assert.True(zweite.Succeeded);
        Assert.Equal(2, (await ListeAsync(w)).Count(i => i.LastName == "Klein"));
    }

    [Fact]
    public async Task Nummer_IstJeVereinEindeutig_OhneGrossKleinUndRandLeerzeichen()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w, Person("Karl", "Klein", "A-12"));

        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("Lisa", "Lang", "a-12"))).Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("Lisa", "Lang", "  A-12 "))).Succeeded);
        Assert.False((await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, w.Max, Angaben("A-12"))).Succeeded);
        // Die eigene Nummer bleibt beim Ändern gültig; ein anderer Verein darf dieselbe Nummer vergeben.
        Assert.True((await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, karl, Person("Karl", "Kleiner", "A-12"))).Succeeded);
        var anderer = new Club { Name = "Anderer Verein" };
        var andereVerwaltung = Guid.NewGuid();
        w.Db.Clubs.Add(anderer);
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = anderer.Id, UserId = andereVerwaltung, Role = ClubRole.Verwaltung });
        await w.Db.SaveChangesAsync();
        Assert.True((await w.Dienst.CreateAsync(andereVerwaltung, anderer.Id, Person("Karl", "Klein", "A-12"))).Succeeded);
    }

    [Fact]
    public async Task Austritt_NichtVorDemEintritt_UndInDerZukunftErlaubt()
    {
        var w = await AufbauenAsync();

        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person(ein: new DateOnly(2025, 5, 2), aus: new DateOnly(2025, 5, 1)))).Succeeded);
        Assert.False((await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, w.Max, Angaben(ein: new DateOnly(2020, 5, 2), aus: new DateOnly(2019, 1, 1)))).Succeeded);
        Assert.True((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("A", "Eins", ein: new DateOnly(2025, 5, 1), aus: new DateOnly(2025, 5, 1)))).Succeeded);
        Assert.True((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("B", "Zwei", ein: new DateOnly(2020, 5, 1), aus: new DateOnly(2027, 12, 31)))).Succeeded);
        // Nur ein Austritt ohne Eintritt (die Liste kennt nicht jedes Datum) ist in Ordnung.
        Assert.True((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("C", "Drei", aus: new DateOnly(2026, 12, 31)))).Succeeded);
    }

    [Fact]
    public async Task PersonOhneKonto_AustrittVorDerAufbewahrungsgrenzeWirdAbgelehnt_BeimKontoNicht()
    {
        var w = await AufbauenAsync();
        var alt = new DateOnly(2023, 12, 31);

        var abgelehnt = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person(aus: alt));

        Assert.False(abgelehnt.Succeeded);
        Assert.Contains("2024", abgelehnt.Errors.Single());
        Assert.True((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person(aus: new DateOnly(2024, 1, 1)))).Succeeded);
        // Ein Konto-Mitglied behält seinen Datensatz, solange es Mitglied ist - der Lauf löscht ihn nicht.
        Assert.True((await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, w.Max, Angaben(aus: alt))).Succeeded);
    }

    // ------------------------------------------------------------ Konto-Mitglied

    [Fact]
    public async Task Konto_DerDatensatzWirdBeiBedarfAngelegt_DannGeaendert_NameBleibtImKonto()
    {
        var w = await AufbauenAsync();
        Assert.Equal(0, await w.Db.ClubMemberRecords.CountAsync());

        var erst = await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, w.Max, new SaveClubMemberRecordRequest("Fremd", "Name", "0815", new DateOnly(2015, 5, 5), null, null));
        var dann = await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, w.Max, Angaben("0816"));

        Assert.True(erst.Succeeded && dann.Succeeded);
        var satz = await w.Db.ClubMemberRecords.SingleAsync();
        Assert.Equal((w.Max, null, null, "0816", null), (satz.UserId, satz.FirstName, satz.LastName, satz.MemberNumber, satz.JoinedOn));
        Assert.Equal(w.Verwaltung, satz.CreatedByUserId);
        Assert.Equal("Max Mustermann", dann.Value!.DisplayName);
        Assert.Equal(erst.Value!.RecordId, dann.Value.RecordId);
    }

    [Fact]
    public async Task Konto_NurFuerFreigegebeneMitglieder()
    {
        var w = await AufbauenAsync();
        var offen = Guid.NewGuid();
        var eingeladen = Guid.NewGuid();
        var fremd = Guid.NewGuid();
        w.Nutzer.Register(offen, "o@example.org", "Olga", "Offen");
        w.Nutzer.Register(eingeladen, "e@example.org", "Egon", "Eingeladen");
        w.Nutzer.Register(fremd, "f@example.org", "Fritz", "Fremd");
        w.Db.ClubMemberships.AddRange(
            new ClubMembership { ClubId = w.Verein.Id, UserId = offen, Status = ClubMembershipStatus.Pending },
            new ClubMembership { ClubId = w.Verein.Id, UserId = eingeladen, Status = ClubMembershipStatus.Invited });
        await w.Db.SaveChangesAsync();

        foreach (var konto in new[] { offen, eingeladen, fremd, Guid.NewGuid() })
            Assert.True((await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, konto, Angaben("9"))).IsNotFound);
        Assert.Equal(0, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Loeschen_NurPersonenOhneKonto_Endgueltig()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w);
        var maxSatz = await KontoAnlegenAsync(w, w.Max);

        Assert.False((await w.Dienst.DeleteRecordAsync(w.Verwaltung, w.Verein.Id, maxSatz)).Succeeded);
        Assert.True((await w.Dienst.DeleteRecordAsync(w.Verwaltung, w.Verein.Id, karl)).Succeeded);

        Assert.Equal(maxSatz, (await w.Db.ClubMemberRecords.IgnoreQueryFilters().SingleAsync()).Id);
        Assert.True((await w.Dienst.DeleteRecordAsync(w.Verwaltung, w.Verein.Id, karl)).IsNotFound);
    }

    // ------------------------------------------------------------ Familie

    [Fact]
    public async Task Familie_ZeigtHauptmitgliedUndGroesse()
    {
        var w = await AufbauenAsync();
        var kopf = await KontoAnlegenAsync(w, w.Max);
        await AnlegenAsync(w, Person("Mia", "Mustermann", kopf: kopf));
        await AnlegenAsync(w, Person("Tom", "Mustermann", kopf: kopf));

        var liste = (await ListeAsync(w)).ToDictionary(i => i.FirstName);

        Assert.Equal((3, null, null), (liste["Max"].FamilySize, liste["Max"].FamilyHeadId, liste["Max"].FamilyHeadName));
        Assert.Equal((0, kopf, "Max Mustermann"), (liste["Mia"].FamilySize, liste["Mia"].FamilyHeadId, liste["Mia"].FamilyHeadName));
        Assert.Equal(0, liste["Anna"].FamilySize);
    }

    [Fact]
    public async Task Familie_NurEineEbene()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        var kind = await AnlegenAsync(w, Person("Kim", "Klein", kopf: kopf));
        var fremd = await AnlegenAsync(w, Person("Fred", "Frei"));

        // Ein Angehöriger kann kein Hauptmitglied sein ...
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("Enkel", "Klein", kopf: kind))).Succeeded);
        // ... wer Angehörige hat, kann nicht angehängt werden ...
        Assert.False((await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, kopf, Person("Karl", "Klein", kopf: fremd))).Succeeded);
        // ... und niemand ist sein eigenes Hauptmitglied.
        Assert.False((await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, fremd, Person("Fred", "Frei", kopf: fremd))).Succeeded);
        // Wechseln und Lösen gehen.
        Assert.True((await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, kind, Person("Kim", "Klein", kopf: fremd))).Succeeded);
        Assert.True((await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, kind, Person("Kim", "Klein"))).Succeeded);
        Assert.Null((await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == kind)).FamilyHeadId);
    }

    [Fact]
    public async Task Familie_NurDerselbeVerein()
    {
        var w = await AufbauenAsync();
        var anderer = new Club { Name = "Anderer Verein" };
        var andereVerwaltung = Guid.NewGuid();
        w.Db.Clubs.Add(anderer);
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = anderer.Id, UserId = andereVerwaltung, Role = ClubRole.Verwaltung });
        await w.Db.SaveChangesAsync();
        var fremderKopf = (await w.Dienst.CreateAsync(andereVerwaltung, anderer.Id, Person("Fred", "Fremd"))).Value!.RecordId!.Value;

        var ergebnis = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person(kopf: fremderKopf));

        Assert.False(ergebnis.Succeeded);
        Assert.False((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person(kopf: Guid.NewGuid()))).Succeeded);
    }

    [Fact]
    public async Task Familie_HauptmitgliedLoeschen_LeertDieVerweiseDerAngehoerigen()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        var kind = await AnlegenAsync(w, Person("Kim", "Klein", kopf: kopf));

        Assert.True((await w.Dienst.DeleteRecordAsync(w.Verwaltung, w.Verein.Id, kopf)).Succeeded);

        var rest = await w.Db.ClubMemberRecords.SingleAsync();
        Assert.Equal(kind, rest.Id);
        Assert.Null(rest.FamilyHeadId);
        Assert.Equal((0, null), ((await ListeAsync(w)).Single(i => i.FirstName == "Kim").FamilySize, (await ListeAsync(w)).Single(i => i.FirstName == "Kim").FamilyHeadName));
    }

    // ------------------------------------------------------------ Zuordnen

    [Fact]
    public async Task Zuordnen_LeertDenNamen_BehaeltDieAngabenUndDieFamilie()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        var satz = await AnlegenAsync(w, Person("Max", "Mustermann", "0815", new DateOnly(2010, 1, 1), kopf: kopf));

        var ergebnis = await w.Dienst.LinkAsync(w.Verwaltung, w.Verein.Id, satz, new LinkClubMemberRecordRequest(w.Max));

        Assert.True(ergebnis.Succeeded);
        var zeile = await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == satz);
        Assert.Equal((w.Max, null, null, "0815", kopf), (zeile.UserId, zeile.FirstName, zeile.LastName, zeile.MemberNumber, zeile.FamilyHeadId));
        var liste = await ListeAsync(w);
        Assert.Single(liste, i => i.DisplayName == "Max Mustermann");
        Assert.Equal(4, liste.Count);
    }

    [Fact]
    public async Task Zuordnen_409BeiVorhandenemDatensatz_NurFreigegebeneMitglieder_NurPersonenOhneKonto()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w, Person("Karl", "Klein"));
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var offen = Guid.NewGuid();
        w.Nutzer.Register(offen, "o@example.org", "Olga", "Offen");
        w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = offen, Status = ClubMembershipStatus.Pending });
        await w.Db.SaveChangesAsync();

        var doppelt = await w.Dienst.LinkAsync(w.Verwaltung, w.Verein.Id, karl, new LinkClubMemberRecordRequest(w.Max));
        var nichtFreigegeben = await w.Dienst.LinkAsync(w.Verwaltung, w.Verein.Id, karl, new LinkClubMemberRecordRequest(offen));
        var mitKonto = await w.Dienst.LinkAsync(w.Verwaltung, w.Verein.Id, maxSatz, new LinkClubMemberRecordRequest(w.Anna));

        Assert.True(doppelt.IsConflict);
        Assert.False(doppelt.IsNotFound);
        Assert.NotEmpty(doppelt.Errors.Single());
        Assert.False(nichtFreigegeben.Succeeded);
        Assert.False(mitKonto.Succeeded);
        // Nichts hat sich geändert.
        var karlsSatz = await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == karl);
        Assert.Equal((null, "Karl"), (karlsSatz.UserId, karlsSatz.FirstName));
    }

    // ------------------------------------------------------------ Ende der Mitgliedschaft

    [Fact]
    public async Task Austritt_ausDemVerein_LoeschtDenDatensatz_UndLeertFamilienverweise()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var annaSatz = await KontoAnlegenAsync(w, w.Anna);
        var kind = await AnlegenAsync(w, Person("Mia", "Mustermann", kopf: maxSatz));

        Assert.True((await Vereine(w).LeaveClubAsync(w.Max, w.Verein.Id)).Succeeded);

        var saetze = await w.Db.ClubMemberRecords.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(new[] { annaSatz, kind }.Order(), saetze.Select(s => s.Id).Order());
        Assert.Null(saetze.Single(s => s.Id == kind).FamilyHeadId);
    }

    [Fact]
    public async Task Entfernen_durchDieMitgliederverwaltung_LoeschtDenDatensatz()
    {
        var w = await AufbauenAsync();
        await KontoAnlegenAsync(w, w.Max);
        var annaSatz = await KontoAnlegenAsync(w, w.Anna);

        Assert.True((await Vereine(w).RemoveClubMemberAsync(w.Verwaltung, w.Verein.Id, w.Max)).Succeeded);

        Assert.Equal(annaSatz, (await w.Db.ClubMemberRecords.IgnoreQueryFilters().SingleAsync()).Id);
    }

    [Fact]
    public async Task Entfernen_ueberDenAdminWeg_LoeschtDenDatensatz()
    {
        var w = await AufbauenAsync();
        await KontoAnlegenAsync(w, w.Max);

        Assert.True((await Vereine(w).RemoveMemberAsync(w.Verein.Id, w.Max)).Succeeded);

        Assert.Equal(0, await w.Db.ClubMemberRecords.IgnoreQueryFilters().CountAsync());
    }

    [Fact]
    public async Task KontoLoeschen_LoeschtDenDatensatz_LeertFamilienverweise_UndDenVerweisAufDieAnlegendePerson()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var kind = await AnlegenAsync(w, Person("Mia", "Mustermann", kopf: maxSatz));
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);

        Assert.True((await konto.PurgeAsync(w.Max)).Succeeded);

        var rest = await w.Db.ClubMemberRecords.IgnoreQueryFilters().SingleAsync();
        Assert.Equal(kind, rest.Id);
        Assert.Null(rest.FamilyHeadId);

        // Die Verwaltung geht: Die Person ohne Konto bleibt, nur der Verweis auf sie nicht.
        Assert.Equal(w.Verwaltung, rest.CreatedByUserId);
        Assert.True((await konto.PurgeAsync(w.Verwaltung)).Succeeded);
        var danach = await w.Db.ClubMemberRecords.IgnoreQueryFilters().SingleAsync();
        Assert.Equal(kind, danach.Id);
        Assert.Null(danach.CreatedByUserId);
    }

    [Fact]
    public async Task AufraeumenVerwaisterDaten_LoestDenDatensatzEinesGeloeschtenKontos()
    {
        var w = await AufbauenAsync();
        var weg = Guid.NewGuid();
        w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = weg, Status = ClubMembershipStatus.Approved });
        w.Db.ClubMemberRecords.Add(new ClubMemberRecord { ClubId = w.Verein.Id, UserId = weg, MemberNumber = "7" });
        await w.Db.SaveChangesAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max);

        await new CommunityOrphanCleanup(w.Db, w.Nutzer, w.Meldungen).CleanupAsync();

        Assert.Equal(maxSatz, (await w.Db.ClubMemberRecords.IgnoreQueryFilters().SingleAsync()).Id);
    }

    // ------------------------------------------------------------ Aufbewahrung

    [Fact]
    public async Task Aufbewahrung_LoeschtPersonenOhneKontoMitAustrittVorDerGrenze_NichtDieJuengerenUndKeineKonten()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var kopf = new ClubMemberRecord { ClubId = w.Verein.Id, FirstName = "Alt", LastName = "Kopf", LeftOn = new DateOnly(2023, 12, 31) };
        var kindImAlter = new ClubMemberRecord { ClubId = w.Verein.Id, FirstName = "Kind", LastName = "Kopf", FamilyHeadId = kopf.Id };
        var gerade = new ClubMemberRecord { ClubId = w.Verein.Id, FirstName = "Gerade", LastName = "Noch", LeftOn = new DateOnly(2024, 1, 1) };
        var ohneAustritt = new ClubMemberRecord { ClubId = w.Verein.Id, FirstName = "Immer", LastName = "Dabei" };
        w.Db.ClubMemberRecords.AddRange(kopf, kindImAlter, gerade, ohneAustritt);
        // Ein Konto-Mitglied mit altem Austrittsdatum bleibt, solange es Mitglied ist.
        (await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == maxSatz)).LeftOn = new DateOnly(2020, 1, 1);
        await w.Db.SaveChangesAsync();

        await new ClubWorkRetention(w.Db).CleanupAsync(Jetzt);

        var uebrig = await w.Db.ClubMemberRecords.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(new[] { maxSatz, kindImAlter.Id, gerade.Id, ohneAustritt.Id }.Order(), uebrig.Select(r => r.Id).Order());
        Assert.Null(uebrig.Single(r => r.Id == kindImAlter.Id).FamilyHeadId);
    }

    // ------------------------------------------------------------ Rolle ohne Mitgliedschaft

    private static async Task<Guid> NurRolleAsync(Welt w, ClubRole rolle = ClubRole.Vorstand)
    {
        var id = Guid.NewGuid();
        w.Nutzer.Register(id, "rolle@example.org", "Rita", "Rolle");
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = w.Verein.Id, UserId = id, Role = rolle });
        await w.Db.SaveChangesAsync();
        return id;
    }

    [Fact]
    public async Task Rolleninhaberin_OhneMitgliedschaft_StehtInDerListe_UndBekommtStammdaten()
    {
        var w = await AufbauenAsync();
        var rita = await NurRolleAsync(w);

        Assert.Contains(await ListeAsync(w), i => i.UserId == rita && i.HasAccount && i.RecordId is null);
        var ergebnis = await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, rita, Angaben("9"));

        Assert.True(ergebnis.Succeeded, string.Join(";", ergebnis.Errors));
        Assert.Equal("9", (await ListeAsync(w)).Single(i => i.UserId == rita).MemberNumber);
    }

    [Fact]
    public async Task Rollenentzug_DerLaufLoeschtDenDatensatz_UndLeertFamilienverweise()
    {
        var w = await AufbauenAsync();
        var rita = await NurRolleAsync(w);
        var ritaSatz = await KontoAnlegenAsync(w, rita);
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var kind = await AnlegenAsync(w, Person("Rolf", "Rolle", kopf: ritaSatz));

        // Solange die Rolle besteht, bleibt alles.
        await new ClubWorkRetention(w.Db).CleanupAsync(Jetzt);
        Assert.Equal(3, await w.Db.ClubMemberRecords.CountAsync());

        Assert.True((await Vereine(w).RemoveTrainerAsync(w.Verwaltung, false, w.Verein.Id, rita)).Succeeded);
        Assert.DoesNotContain(await ListeAsync(w), i => i.UserId == rita);
        await new ClubWorkRetention(w.Db).CleanupAsync(Jetzt);

        var rest = await w.Db.ClubMemberRecords.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(new[] { maxSatz, kind }.Order(), rest.Select(r => r.Id).Order());
        Assert.Null(rest.Single(r => r.Id == kind).FamilyHeadId);
    }

    [Fact]
    public async Task Kursteilnehmende_NurGruppenmitglied_StehenNichtInDerListe()
    {
        var w = await AufbauenAsync();
        var gast = Guid.NewGuid();
        w.Nutzer.Register(gast, "kurs@example.org", "Kurt", "Kurs");
        var gruppe = new Group { Name = "Welpenkurs", ClubId = w.Verein.Id, TrainerId = w.Verwaltung };
        w.Db.Groups.Add(gruppe);
        w.Db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = gast, Status = GroupMemberStatus.Active });
        await w.Db.SaveChangesAsync();

        Assert.DoesNotContain(await ListeAsync(w), i => i.UserId == gast);
        Assert.True((await w.Dienst.SetAccountAsync(w.Verwaltung, w.Verein.Id, gast, Angaben("9"))).IsNotFound);
    }

    // ------------------------------------------------------------ Auskunft

    [Fact]
    public async Task Export_EnthaeltDenEigenenDatensatzJeVerein_NichtDenAnderer()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max, Angaben("0815", new DateOnly(2015, 5, 5), new DateOnly(2027, 12, 31)));
        await AnlegenAsync(w, Person("Mia", "Mustermann", kopf: maxSatz));
        await KontoAnlegenAsync(w, w.Anna, Angaben("0816"));
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);

        var max = (await konto.ExportAsync(w.Max)).Value!.Mitgliedsdaten!.Single();
        var anna = (await konto.ExportAsync(w.Anna)).Value!.Mitgliedsdaten!.Single();

        Assert.Equal(("Hundesportverein Nord", "0815", new DateOnly(2015, 5, 5), new DateOnly(2027, 12, 31), "Hauptmitglied"),
            (max.Verein, max.Mitgliedsnummer, max.Eintritt, max.Austritt, max.Familie));
        Assert.Equal(("0816", null), (anna.Mitgliedsnummer, anna.Familie));
        Assert.Empty((await konto.ExportAsync(w.Verwaltung)).Value!.Mitgliedsdaten!);
    }

    [Fact]
    public async Task Export_AngehoerigeMitKonto_NennenDenNamenDesHauptmitglieds()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        await KontoAnlegenAsync(w, w.Max, Angaben("5", kopf: kopf));
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);

        var max = (await konto.ExportAsync(w.Max)).Value!.Mitgliedsdaten!.Single();

        Assert.Equal("Karl Klein", max.Familie);
    }

    // ------------------------------------------------------------ Teil B: Notiz

    [Fact]
    public async Task Notiz_SchreibenVerwaltungLesenAuchVorstand_LeereWirdNull()
    {
        var w = await AufbauenAsync();
        var vorstand = await NurRolleAsync(w);
        var satz = await AnlegenAsync(w, Person() with { Note = " Zahlt in Raten. " });
        var konto = await KontoAnlegenAsync(w, w.Max, Angaben("1") with { Note = "Ehrenmitglied" });

        var liste = (await w.Dienst.GetListAsync(vorstand, w.Verein.Id)).Value!;
        Assert.Equal("Zahlt in Raten.", liste.Single(i => i.RecordId == satz).Note);
        Assert.Equal("Ehrenmitglied", liste.Single(i => i.RecordId == konto).Note);

        // Der Vorstand liest nur.
        Assert.True((await w.Dienst.UpdateRecordAsync(vorstand, w.Verein.Id, satz, Person() with { Note = "Neu" })).IsNotFound);
        Assert.True((await w.Dienst.SetAccountAsync(vorstand, w.Verein.Id, w.Max, Angaben() with { Note = "Neu" })).IsNotFound);
        Assert.Equal("Zahlt in Raten.", (await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == satz)).Note);

        var leer = await w.Dienst.UpdateRecordAsync(w.Verwaltung, w.Verein.Id, satz, Person() with { Note = "  " });
        Assert.Null(leer.Value!.Note);
    }

    [Fact]
    public async Task Notiz_Hoechstens1000Zeichen()
    {
        var w = await AufbauenAsync();
        Assert.True((await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person() with { Note = new string('x', 1000) })).Succeeded);
        var zuLang = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, Person("Lisa", "Lang") with { Note = new string('x', 1001) });
        Assert.False(zuLang.Succeeded);
        Assert.False(zuLang.IsNotFound);
        Assert.Equal(1, await w.Db.ClubMemberRecords.CountAsync());
    }

    // ------------------------------------------------------------ Teil B: Beitrag

    private static async Task<IReadOnlyList<ClubMemberListItemDto>> ListeAsync(Welt w, int jahr) =>
        (await w.Dienst.GetListAsync(w.Verwaltung, w.Verein.Id, jahr)).Value!;

    [Fact]
    public async Task Beitrag_SetzenUndZuruecknehmen_JeJahr()
    {
        var w = await AufbauenAsync();
        var satz = await AnlegenAsync(w);
        Assert.Equal("open", (await ListeAsync(w)).Single(i => i.RecordId == satz).FeeStatus);

        var bezahlt = await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, 2026);
        Assert.Equal("paid", bezahlt.Value!.FeeStatus);
        // Zweimal ist dasselbe.
        Assert.True((await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, 2026)).Succeeded);
        var zeile = await w.Db.ClubMemberFees.SingleAsync();
        Assert.Equal((satz, 2026, w.Verwaltung, Jetzt), (zeile.RecordId, zeile.Year, zeile.MarkedByUserId, zeile.PaidAt));

        Assert.Equal("paid", (await ListeAsync(w)).Single(i => i.RecordId == satz).FeeStatus);
        Assert.Equal("paid", (await ListeAsync(w, 2026)).Single(i => i.RecordId == satz).FeeStatus);
        Assert.Equal("open", (await ListeAsync(w, 2025)).Single(i => i.RecordId == satz).FeeStatus);

        var offen = await w.Dienst.RemoveFeeAsync(w.Verwaltung, w.Verein.Id, satz, 2026);
        Assert.Equal("open", offen.Value!.FeeStatus);
        Assert.Equal(0, await w.Db.ClubMemberFees.IgnoreQueryFilters().CountAsync());
        Assert.True((await w.Dienst.RemoveFeeAsync(w.Verwaltung, w.Verein.Id, satz, 2026)).Succeeded);
    }

    [Fact]
    public async Task Beitrag_JahrVon2000BisNaechstesJahr()
    {
        var w = await AufbauenAsync();
        var satz = await AnlegenAsync(w);

        foreach (var jahr in new[] { 1999, 2028 })
        {
            var gesetzt = await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, jahr);
            Assert.False(gesetzt.Succeeded);
            Assert.False(gesetzt.IsNotFound);
            Assert.False((await w.Dienst.GetListAsync(w.Verwaltung, w.Verein.Id, jahr)).Succeeded);
            Assert.False((await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, w.Max, jahr)).Succeeded);
        }
        // Weder ein Haken noch ein Datensatz für das Konto ist entstanden.
        Assert.Equal(0, await w.Db.ClubMemberFees.CountAsync());
        Assert.Equal(1, await w.Db.ClubMemberRecords.CountAsync());
        Assert.True((await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, 2000)).Succeeded);
        Assert.True((await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, 2027)).Succeeded);
    }

    [Fact]
    public async Task Beitrag_Familie_AngehoerigeBekommenKeinenHaken_ZeigenUeberDasHauptmitglied()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        var kind = await AnlegenAsync(w, Person("Kim", "Klein", kopf: kopf));

        var abgelehnt = await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, kind, 2026);
        Assert.False(abgelehnt.Succeeded);
        Assert.False(abgelehnt.IsNotFound);
        Assert.Equal(0, await w.Db.ClubMemberFees.CountAsync());
        var status = (await ListeAsync(w)).Where(i => i.RecordId is not null).ToDictionary(i => i.DisplayName, i => i.FeeStatus);
        Assert.Equal(("open", "viaFamily"), (status["Karl Klein"], status["Kim Klein"]));

        await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, kopf, 2026);
        status = (await ListeAsync(w)).Where(i => i.RecordId is not null).ToDictionary(i => i.DisplayName, i => i.FeeStatus);
        Assert.Equal(("paid", "viaFamily"), (status["Karl Klein"], status["Kim Klein"]));
    }

    [Fact]
    public async Task Beitrag_NichtAktiv_EintrittNachDemJahr_AustrittVorDemJahr_OhneDatenGiltAktiv()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Karl", "Klein"));
        await AnlegenAsync(w, Person("Spaet", "Eintritt", ein: new DateOnly(2027, 1, 1)));
        await AnlegenAsync(w, Person("Zum", "Jahresende", ein: new DateOnly(2026, 12, 31)));
        await AnlegenAsync(w, Person("Frueh", "Austritt", aus: new DateOnly(2025, 12, 31)));
        await AnlegenAsync(w, Person("Zum", "Jahresanfang", aus: new DateOnly(2026, 1, 1)));
        // Angehörige, die im Jahr nicht dabei sind, zeigen "nicht aktiv" statt "über Familie".
        await AnlegenAsync(w, Person("Kim", "Klein", kopf: kopf, ein: new DateOnly(2027, 3, 1)));

        var status = (await ListeAsync(w)).ToDictionary(i => i.DisplayName, i => i.FeeStatus);

        Assert.Equal("open", status["Karl Klein"]);
        Assert.Equal("notActive", status["Spaet Eintritt"]);
        Assert.Equal("open", status["Zum Jahresende"]);
        Assert.Equal("notActive", status["Frueh Austritt"]);
        Assert.Equal("open", status["Zum Jahresanfang"]);
        Assert.Equal("notActive", status["Kim Klein"]);
        // Ein Jahr später ist der spät Eingetretene dabei und der zum 1.1.2026 Ausgetretene nicht mehr.
        var danach = (await ListeAsync(w, 2027)).ToDictionary(i => i.DisplayName, i => i.FeeStatus);
        Assert.Equal("open", danach["Spaet Eintritt"]);
        Assert.Equal("notActive", danach["Zum Jahresanfang"]);
    }

    [Fact]
    public async Task Beitrag_KontoOhneDatensatz_LegtDenDatensatzAn_NurFuerMitglieder()
    {
        var w = await AufbauenAsync();
        Assert.Null((await ListeAsync(w)).Single(i => i.UserId == w.Max).RecordId);

        var ergebnis = await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, w.Max, 2026);

        Assert.Equal("paid", ergebnis.Value!.FeeStatus);
        var satz = await w.Db.ClubMemberRecords.SingleAsync();
        Assert.Equal((w.Max, null, w.Verwaltung), (satz.UserId, satz.FirstName, satz.CreatedByUserId));
        Assert.Equal(satz.Id, (await w.Db.ClubMemberFees.SingleAsync()).RecordId);
        Assert.Equal(satz.Id, ergebnis.Value.RecordId);

        // Mit vorhandenem Datensatz wird kein zweiter angelegt.
        Assert.True((await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, w.Max, 2025)).Succeeded);
        Assert.Equal(1, await w.Db.ClubMemberRecords.CountAsync());

        var fremd = Guid.NewGuid();
        w.Nutzer.Register(fremd, "fremd@example.org", "Franz", "Fremd");
        Assert.True((await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, fremd, 2026)).IsNotFound);
    }

    [Fact]
    public async Task Beitrag_NurSchreibende_VorstandUndMitgliedBekommen404()
    {
        var w = await AufbauenAsync();
        var vorstand = await NurRolleAsync(w);
        var satz = await AnlegenAsync(w);
        await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, satz, 2026);

        foreach (var wer in new[] { vorstand, w.Anna })
        {
            Assert.True((await w.Dienst.SetFeePaidAsync(wer, w.Verein.Id, satz, 2025)).IsNotFound);
            Assert.True((await w.Dienst.RemoveFeeAsync(wer, w.Verein.Id, satz, 2026)).IsNotFound);
            Assert.True((await w.Dienst.SetAccountFeePaidAsync(wer, w.Verein.Id, w.Max, 2026)).IsNotFound);
        }
        Assert.Equal(2026, (await w.Db.ClubMemberFees.SingleAsync()).Year);
        // Lesen darf der Vorstand die Zahlen.
        Assert.Equal("paid", (await w.Dienst.GetListAsync(vorstand, w.Verein.Id)).Value!.Single(i => i.RecordId == satz).FeeStatus);

        var fremderVerein = new Club { Name = "Anderer Verein" };
        var fremdeVerwaltung = Guid.NewGuid();
        w.Db.Clubs.Add(fremderVerein);
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = fremderVerein.Id, UserId = fremdeVerwaltung, Role = ClubRole.Verwaltung });
        await w.Db.SaveChangesAsync();
        Assert.True((await w.Dienst.SetFeePaidAsync(fremdeVerwaltung, fremderVerein.Id, satz, 2026)).IsNotFound);
    }

    [Fact]
    public async Task Beitrag_GehtMitDemDatensatzUnter_BeiAustrittEntfernenLoeschenKontoUndAufbewahrung()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max);
        var annaSatz = await KontoAnlegenAsync(w, w.Anna);
        var person = await AnlegenAsync(w, Person("Karl", "Klein"));
        var alt = new ClubMemberRecord { ClubId = w.Verein.Id, FirstName = "Alt", LastName = "Austritt", LeftOn = new DateOnly(2023, 12, 31) };
        var gast = await AnlegenAsync(w, Person("Gina", "Gast"));
        w.Db.ClubMemberRecords.Add(alt);
        await w.Db.SaveChangesAsync();
        foreach (var id in new[] { maxSatz, annaSatz, person, alt.Id, gast })
            w.Db.ClubMemberFees.Add(new ClubMemberFee { RecordId = id, Year = 2026, PaidAt = Jetzt, MarkedByUserId = w.Verwaltung });
        await w.Db.SaveChangesAsync();
        async Task<List<Guid>> Haken() => (await w.Db.ClubMemberFees.IgnoreQueryFilters().ToListAsync()).Select(f => f.RecordId).ToList();

        Assert.True((await Vereine(w).LeaveClubAsync(w.Max, w.Verein.Id)).Succeeded);
        Assert.DoesNotContain(maxSatz, await Haken());

        Assert.True((await w.Dienst.DeleteRecordAsync(w.Verwaltung, w.Verein.Id, person)).Succeeded);
        Assert.DoesNotContain(person, await Haken());

        await new ClubWorkRetention(w.Db).CleanupAsync(Jetzt);
        Assert.DoesNotContain(alt.Id, await Haken());
        Assert.Equal(new[] { annaSatz, gast }.Order(), (await Haken()).Order());

        // Die vermerkende Person geht: Der Haken bleibt, nur der Verweis auf sie nicht.
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);
        Assert.True((await konto.PurgeAsync(w.Verwaltung)).Succeeded);
        Assert.All(await w.Db.ClubMemberFees.IgnoreQueryFilters().ToListAsync(), f => Assert.Null(f.MarkedByUserId));
        Assert.Equal(2, await w.Db.ClubMemberFees.IgnoreQueryFilters().CountAsync());

        Assert.True((await konto.PurgeAsync(w.Anna)).Succeeded);
        Assert.Equal([gast], await Haken());
    }

    [Fact]
    public async Task Entfernen_durchDieMitgliederverwaltung_LoeschtAuchDieBeitraege()
    {
        var w = await AufbauenAsync();
        await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, w.Max, 2026);

        Assert.True((await Vereine(w).RemoveClubMemberAsync(w.Verwaltung, w.Verein.Id, w.Max)).Succeeded);

        Assert.Equal(0, await w.Db.ClubMemberFees.IgnoreQueryFilters().CountAsync());
    }

    [Fact]
    public async Task Export_EnthaeltNotizUndBezahlteJahre_NurDieEigenen()
    {
        var w = await AufbauenAsync();
        var maxSatz = await KontoAnlegenAsync(w, w.Max, Angaben("0815") with { Note = "Zahlt per Lastschrift" });
        await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, maxSatz, 2026);
        await w.Dienst.SetFeePaidAsync(w.Verwaltung, w.Verein.Id, maxSatz, 2024);
        await w.Dienst.SetAccountFeePaidAsync(w.Verwaltung, w.Verein.Id, w.Anna, 2025);
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);

        var max = (await konto.ExportAsync(w.Max)).Value!.Mitgliedsdaten!.Single();
        var anna = (await konto.ExportAsync(w.Anna)).Value!.Mitgliedsdaten!.Single();

        Assert.Equal("Zahlt per Lastschrift", max.Notiz);
        Assert.Equal([2024, 2026], max.BeitragBezahltJahre);
        Assert.Null(anna.Notiz);
        Assert.Equal([2025], anna.BeitragBezahltJahre);
    }

    // ------------------------------------------------------------ Teil B: Import

    private static ImportClubMemberRow Z(string nachname, string vorname, string? nummer = null, DateOnly? ein = null, DateOnly? aus = null) =>
        new(nachname, vorname, nummer, ein, aus);

    private static async Task<ImportClubMembersResultDto> ImportAsync(Welt w, bool dryRun, params ImportClubMemberRow[] zeilen)
    {
        var ergebnis = await w.Dienst.ImportAsync(w.Verwaltung, w.Verein.Id, new ImportClubMembersRequest(zeilen, dryRun));
        Assert.True(ergebnis.Succeeded, string.Join(";", ergebnis.Errors));
        return ergebnis.Value!;
    }

    private static string[] Status(ImportClubMembersResultDto e) => e.Rows.Select(r => r.Status).ToArray();

    [Fact]
    public async Task Import_NeuePerson_OhneKonto_MitSummen()
    {
        var w = await AufbauenAsync();

        var e = await ImportAsync(w, false, Z(" Klein ", "Karl", " A-12 ", new DateOnly(2015, 5, 5), new DateOnly(2027, 12, 31)), Z("Lang", "Lisa"));

        Assert.Equal(["new", "new"], Status(e));
        Assert.Equal((2, 0, 0, 0, 0), (e.New, e.Updated, e.Account, e.Unchanged, e.Errors));
        var karl = await w.Db.ClubMemberRecords.SingleAsync(r => r.LastName == "Klein");
        Assert.Equal(("Karl", null, "A-12", new DateOnly(2015, 5, 5), new DateOnly(2027, 12, 31), w.Verwaltung),
            (karl.FirstName, karl.UserId, karl.MemberNumber, karl.JoinedOn, karl.LeftOn, karl.CreatedByUserId));
    }

    [Fact]
    public async Task Import_Abgleich1_GleicheNummer_AuchOhneGrossKleinUndBeiKonten_NamenDerKontenBleiben()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w, Person("Karl", "Klein", "A-12"));
        var maxSatz = await KontoAnlegenAsync(w, w.Max, Angaben("7"));

        var e = await ImportAsync(w, false, Z("Kleiner", "Karla", "a-12", new DateOnly(2010, 1, 1)), Z("Ganz Anders", "Name", "7", aus: new DateOnly(2027, 1, 1)));

        Assert.Equal(["updated", "updated"], Status(e));
        var satz = await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == karl);
        Assert.Equal(("Karla", "Kleiner", new DateOnly(2010, 1, 1)), (satz.FirstName, satz.LastName, satz.JoinedOn));
        var konto = await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == maxSatz);
        Assert.Equal((null, null, new DateOnly(2027, 1, 1)), (konto.FirstName, konto.LastName, konto.LeftOn));
        Assert.Equal(2, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Import_Abgleich2_GleicherNameBeiGenauEinerPersonOhneKonto_Mehrdeutig_ist_ein_Fehler()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w, Person("Karl", "Klein"));
        await AnlegenAsync(w, Person("Lisa", "Lang"));
        await AnlegenAsync(w, Person("Lisa", "Lang"));

        var e = await ImportAsync(w, false, Z("klein ", " KARL", "9"), Z("Lang", "Lisa", "10"));

        Assert.Equal(["updated", "error"], Status(e));
        Assert.Equal("Name mehrfach vorhanden – bitte mit Nummer.", e.Rows[1].Message);
        Assert.Equal("9", (await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == karl)).MemberNumber);
        Assert.Equal(3, await w.Db.ClubMemberRecords.CountAsync());
        Assert.Equal((1, 0, 0, 0, 1), (e.Updated, e.New, e.Account, e.Unchanged, e.Errors));
    }

    [Fact]
    public async Task Import_Abgleich3_GleicherNameBeiGenauEinemKonto_LegtDenDatensatzAn()
    {
        var w = await AufbauenAsync();

        var e = await ImportAsync(w, false, Z("Mustermann", "max", "7", new DateOnly(2012, 3, 4)));

        Assert.Equal(["account"], Status(e));
        var satz = await w.Db.ClubMemberRecords.SingleAsync();
        Assert.Equal((w.Max, null, null, "7"), (satz.UserId, satz.FirstName, satz.LastName, satz.MemberNumber));
        // Dieselbe Datei noch einmal: nichts Neues, kein Duplikat ohne Konto.
        var nochmal = await ImportAsync(w, false, Z("Mustermann", "Max", "7", new DateOnly(2012, 3, 4)));
        Assert.Equal(["unchanged"], Status(nochmal));
        var ohneNummer = await ImportAsync(w, false, Z("Mustermann", "Max", null, new DateOnly(2012, 3, 4)));
        Assert.Equal(["unchanged"], Status(ohneNummer));
        Assert.Equal(1, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Import_Abgleich3_KontoOhneAngaben_BleibtOhneDatensatz_ZweiKontenGleichenNamens_Fehler()
    {
        var w = await AufbauenAsync();

        var leer = await ImportAsync(w, false, Z("Abel", "Anna"));
        Assert.Equal(["unchanged"], Status(leer));
        Assert.Equal(0, await w.Db.ClubMemberRecords.CountAsync());

        var zweiter = Guid.NewGuid();
        w.Nutzer.Register(zweiter, "max2@example.org", "Max", "Mustermann");
        w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = zweiter, Status = ClubMembershipStatus.Approved });
        await w.Db.SaveChangesAsync();

        var e = await ImportAsync(w, false, Z("Mustermann", "Max", "7"));
        Assert.Equal(["error"], Status(e));
        Assert.Equal(0, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Import_Abgleich3_NurFreigegebeneMitglieder_Eingeladene_WerdenNeuePersonenOhneKonto()
    {
        var w = await AufbauenAsync();
        var eingeladen = Guid.NewGuid();
        w.Nutzer.Register(eingeladen, "i@example.org", "Ida", "Eingeladen");
        w.Db.ClubMemberships.Add(new ClubMembership { ClubId = w.Verein.Id, UserId = eingeladen, Status = ClubMembershipStatus.Invited });
        await w.Db.SaveChangesAsync();

        var e = await ImportAsync(w, false, Z("Eingeladen", "Ida", "3"));

        Assert.Equal(["new"], Status(e));
        Assert.Null((await w.Db.ClubMemberRecords.SingleAsync()).UserId);
    }

    [Fact]
    public async Task Import_LeereZellen_LassenDieBisherigenWerteStehen_FamilieUndNotizBleibenErhalten()
    {
        var w = await AufbauenAsync();
        var kopf = await AnlegenAsync(w, Person("Hans", "Haupt"));
        var kind = await AnlegenAsync(w, Person("Kim", "Haupt", "5", new DateOnly(2014, 2, 2), new DateOnly(2027, 6, 30), kopf) with { Note = "Notiz" });

        var e = await ImportAsync(w, false, Z("Haupt", "Kim", "5", ein: new DateOnly(2013, 1, 1)));

        Assert.Equal(["updated"], Status(e));
        var satz = await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == kind);
        Assert.Equal(("5", new DateOnly(2013, 1, 1), new DateOnly(2027, 6, 30), kopf, "Notiz"), (satz.MemberNumber, satz.JoinedOn, satz.LeftOn, satz.FamilyHeadId, satz.Note));

        var gleich = await ImportAsync(w, false, Z("Haupt", "Kim", "5"));
        Assert.Equal(["unchanged"], Status(gleich));
    }

    [Fact]
    public async Task Import_Pruefungen_NummerDoppeltInDerDatei_UndImVerein_AustrittVorEintritt_Aufbewahrung_Namen_Laengen()
    {
        var w = await AufbauenAsync();
        await AnlegenAsync(w, Person("Karl", "Klein", "1"));

        var e = await ImportAsync(w, false,
            Z("Neu", "Nina", "2"),
            Z("Doppelt", "Dora", "2"),                       // Nummer kam eine Zeile vorher schon in der Datei vor
            Z("Anders", "Arne", "A"),
            Z("Nummer", "Neo", " a "),                       // gleiche Nummer wie die Zeile davor (ohne Groß/Klein)
            Z("Zeit", "Zoe", "3", new DateOnly(2020, 1, 1), new DateOnly(2019, 1, 1)),
            Z("Alt", "Anton", "4", aus: new DateOnly(2023, 12, 31)),
            Z("", "Ohne"),
            Z("Ohne", ""),
            Z("Lang", new string('v', 101)),
            Z("Lang", "Lena", new string('9', 21)));

        Assert.Equal(["new", "error", "new", "error", "error", "error", "error", "error", "error", "error"], Status(e));
        Assert.Equal(3, await w.Db.ClubMemberRecords.CountAsync());
        Assert.All(e.Rows.Where(r => r.Status == "error"), r => Assert.False(string.IsNullOrWhiteSpace(r.Message)));
    }

    [Fact]
    public async Task Import_NamensgleicheZeilenInDerDatei_WerdenEigenePersonen_ZweimalDieselbeNummerNicht()
    {
        var w = await AufbauenAsync();

        var e = await ImportAsync(w, false, Z("Klein", "Karl", "1"), Z("Klein", "Karl", "2"), Z("Klein", "Karl", "1"));

        Assert.Equal(["new", "new", "error"], Status(e));
        Assert.Equal(2, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Import_DryRun_SpeichertNichts_UndSagtDasselbeWieDasUebernehmen()
    {
        var w = await AufbauenAsync();
        var karl = await AnlegenAsync(w, Person("Karl", "Klein", "1"));
        var zeilen = new[] { Z("Klein", "Karl", "1", new DateOnly(2010, 1, 1)), Z("Mustermann", "Max", "2"), Z("Neu", "Nina", "3"), Z("Neu", "Nina", "3") };

        var vorschau = await ImportAsync(w, true, zeilen);

        Assert.Equal(["updated", "account", "new", "error"], Status(vorschau));
        w.Db.ChangeTracker.Clear();
        Assert.Equal(1, await w.Db.ClubMemberRecords.CountAsync());
        Assert.Null((await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == karl)).JoinedOn);

        var echt = await ImportAsync(w, false, zeilen);

        Assert.Equal(Status(vorschau), Status(echt));
        Assert.Equal(3, await w.Db.ClubMemberRecords.CountAsync());
        Assert.Equal(new DateOnly(2010, 1, 1), (await w.Db.ClubMemberRecords.SingleAsync(r => r.Id == karl)).JoinedOn);
    }

    [Fact]
    public async Task Import_Grenze2000Zeilen_UndLeereDatei()
    {
        var w = await AufbauenAsync();
        var viele = Enumerable.Range(0, ClubMemberRecordService.MaxImportZeilen + 1).Select(i => Z("Nach" + i, "Vor")).ToArray();

        var zuViele = await w.Dienst.ImportAsync(w.Verwaltung, w.Verein.Id, new ImportClubMembersRequest(viele, false));
        Assert.False(zuViele.Succeeded);
        Assert.False(zuViele.IsNotFound);
        Assert.False((await w.Dienst.ImportAsync(w.Verwaltung, w.Verein.Id, new ImportClubMembersRequest([], false))).Succeeded);
        Assert.False((await w.Dienst.ImportAsync(w.Verwaltung, w.Verein.Id, new ImportClubMembersRequest(null, false))).Succeeded);

        var genau = await w.Dienst.ImportAsync(w.Verwaltung, w.Verein.Id, new ImportClubMembersRequest(viele.Take(ClubMemberRecordService.MaxImportZeilen).ToArray(), false));
        Assert.True(genau.Succeeded);
        Assert.Equal(ClubMemberRecordService.MaxImportZeilen, genau.Value!.New);
        Assert.Equal(ClubMemberRecordService.MaxImportZeilen, await w.Db.ClubMemberRecords.CountAsync());
    }

    [Fact]
    public async Task Import_NurSchreibende_VorstandMitgliedUndFremderVerein_404_AuchInDerVorschau()
    {
        var w = await AufbauenAsync();
        var vorstand = await NurRolleAsync(w);
        var fremderVerein = new Club { Name = "Anderer Verein" };
        var fremdeVerwaltung = Guid.NewGuid();
        w.Db.Clubs.Add(fremderVerein);
        w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = fremderVerein.Id, UserId = fremdeVerwaltung, Role = ClubRole.Verwaltung });
        await w.Db.SaveChangesAsync();
        var anfrage = new ImportClubMembersRequest([Z("Neu", "Nina")], false);

        Assert.True((await w.Dienst.ImportAsync(vorstand, w.Verein.Id, anfrage)).IsNotFound);
        Assert.True((await w.Dienst.ImportAsync(w.Anna, w.Verein.Id, anfrage)).IsNotFound);
        Assert.True((await w.Dienst.ImportAsync(w.Verwaltung, fremderVerein.Id, anfrage)).IsNotFound);
        Assert.True((await w.Dienst.ImportAsync(fremdeVerwaltung, w.Verein.Id, anfrage with { DryRun = true })).IsNotFound);
        Assert.Equal(0, await w.Db.ClubMemberRecords.CountAsync());
    }

    // ------------------------------------------------------------ Vorschau-Schalter

    [Fact]
    public void SchalterAus_DerControllerAntwortetMit404()
    {
        Assert.NotEmpty(typeof(ClubMemberRecordsController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
        // Die Endpunkte der Teile A und B stehen im selben Controller.
        var methoden = typeof(ClubMemberRecordsController).GetMethods().Select(m => m.Name).ToList();
        Assert.All(new[] { "SetFeePaid", "SetAccountFeePaid", "RemoveFee", "Import" }, name => Assert.Contains(name, methoden));
    }
}
