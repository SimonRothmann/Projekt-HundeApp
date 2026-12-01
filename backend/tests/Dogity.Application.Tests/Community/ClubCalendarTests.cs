using Dogity.Application.Common;
using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Vereinskalender (VL2): wer was sieht, wer Vereinstermine pflegt, Zu-/Absage, die Nachricht bei Absage,
/// Datenexport, Kontolöschung und Austritt.
/// </summary>
public class ClubCalendarTests
{
    private sealed class Szene
    {
        public required ClubCalendarService Dienst { get; init; }
        public required ApplicationDbContext Db { get; init; }
        public required FakeNotificationService Meldungen { get; init; }
        public required FakeUserLookupService Lookup { get; init; }
        public required Club Verein { get; init; }
        public required Guid Verwaltung { get; init; }
        public required Guid Mitglied { get; init; }
        public required Guid Gruppe { get; init; }
    }

    private static async Task<Szene> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var meldungen = new FakeNotificationService();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        var verwaltung = Guid.NewGuid();
        var mitglied = Guid.NewGuid();
        lookup.Register(verwaltung, "verwaltung@dogity.test", "Vera", "Verwaltung");
        lookup.Register(mitglied, "mitglied@dogity.test", "Max", "Mitglied");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = mitglied, Status = ClubMembershipStatus.Approved });
        // Die Gruppe des Mitglieds wird von der Verwaltung geleitet; eine zweite Gruppe gehört ihm nicht.
        var gruppe = new Group { Name = "Dienstagsgruppe", TrainerId = verwaltung, ClubId = verein.Id };
        db.Groups.Add(gruppe);
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = mitglied, Status = GroupMemberStatus.Active });
        await db.SaveChangesAsync();

        var termine = new GroupTrainingScheduleService(db, lookup, meldungen, new Vorschau(false));
        return new Szene
        {
            Dienst = new ClubCalendarService(db, termine, meldungen, new Vorschau(false)),
            Db = db, Meldungen = meldungen, Lookup = lookup, Verein = verein,
            Verwaltung = verwaltung, Mitglied = mitglied, Gruppe = gruppe.Id,
        };
    }

    private static DateTimeOffset InTagen(int tage, int stunde = 12) =>
        Vereinszeit.TagesBeginn(Vereinszeit.Heute().AddDays(tage)).AddHours(stunde);

    private static SaveClubEventRequest Termin(string titel = "Mitgliederversammlung", int tage = 10) =>
        new(titel, InTagen(tage), 120, "Vereinsheim", "Bitte pünktlich");

    private static async Task<Guid> TerminAnlegenAsync(Szene s, int tage = 10, string titel = "Mitgliederversammlung") =>
        (await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Termin(titel, tage))).Value!.Id;

    private static Guid Person(Szene s, string vorname, ClubMembershipStatus status = ClubMembershipStatus.Approved)
    {
        var id = Guid.NewGuid();
        s.Lookup.Register(id, $"{vorname.ToLowerInvariant()}@dogity.test", vorname, "Muster");
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = id, Status = status });
        s.Db.SaveChanges();
        return id;
    }

    // ---- Sichtbarkeit ----

    [Theory]
    [InlineData(ClubMembershipStatus.Invited)]
    [InlineData(ClubMembershipStatus.Pending)]
    [InlineData(ClubMembershipStatus.Rejected)]
    public async Task Kalender_WerNichtMitgliedIst_BekommtNotFound(ClubMembershipStatus status)
    {
        var s = await AufbauenAsync();
        await TerminAnlegenAsync(s);

        var ergebnis = await s.Dienst.GetAsync(Person(s, "Bea", status), s.Verein.Id, null, null);

        Assert.True(ergebnis.IsNotFound);
    }

    [Fact]
    public async Task Kalender_FremderNutzer_BekommtNotFound()
    {
        var s = await AufbauenAsync();

        Assert.True((await s.Dienst.GetAsync(Guid.NewGuid(), s.Verein.Id, null, null)).IsNotFound);
    }

    [Fact]
    public async Task Kalender_Mitglied_SiehtPruefungEinsatzUndVereinsterminNurAlsEckdaten()
    {
        var s = await AufbauenAsync();
        var bh = new Domain.Sports.Regulation { Name = "BH", SportId = Guid.NewGuid() };
        s.Db.Regulations.Add(bh);
        var pruefung = new ClubExam
        {
            ClubId = s.Verein.Id, Date = Vereinszeit.Heute().AddDays(5), StartTime = new TimeOnly(10, 0), Location = "Platz",
            JudgeName = "Richter Geheim", Note = "intern", RegistrationDeadline = Vereinszeit.Heute().AddDays(2),
        };
        s.Db.ClubExams.Add(pruefung);
        s.Db.ClubExamRegulations.Add(new ClubExamRegulation { ExamId = pruefung.Id, RegulationId = bh.Id });
        s.Db.ClubWorkEvents.Add(new ClubWorkEvent { ClubId = s.Verein.Id, Date = Vereinszeit.Heute().AddDays(7), Title = "Zaun streichen", Note = "Pinsel mitbringen", DurationMinutes = 120 });
        await s.Db.SaveChangesAsync();
        await TerminAnlegenAsync(s);

        var liste = (await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, null, null)).Value!;

        Assert.Equal([KalenderArt.Pruefung, KalenderArt.Arbeitseinsatz, KalenderArt.Vereinstermin], liste.Select(e => e.Art).ToArray());
        var p = liste[0];
        Assert.False(p.Ganztags);
        Assert.NotNull(p.StartsAt);
        Assert.Equal("Platz", p.Ort);
        Assert.Equal(Vereinszeit.Heute().AddDays(2), p.Meldeschluss);
        Assert.Equal("BH", Assert.Single(p.Ordnungen!).Name);
        Assert.Null(p.Notiz); // Bemerkung und Richter:in gehören nicht in die Eckdaten
        Assert.Null(p.MyResponse);
        var e = liste[1];
        Assert.True(e.Ganztags);
        Assert.Null(e.StartsAt);
        Assert.Equal("Zaun streichen", e.Titel);
        Assert.Equal("Pinsel mitbringen", e.Notiz);
    }

    [Fact]
    public async Task Kalender_Gruppentermine_NurDieDerEigenenGruppen()
    {
        var s = await AufbauenAsync();
        var fremdeGruppe = new Group { Name = "Fremde Gruppe", TrainerId = s.Verwaltung, ClubId = s.Verein.Id };
        s.Db.Groups.Add(fremdeGruppe);
        s.Db.GroupTrainingSessions.AddRange(
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.Gruppe, StartsAt = InTagen(3) },
            new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = fremdeGruppe.Id, StartsAt = InTagen(4) });
        await s.Db.SaveChangesAsync();

        var mitglied = (await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, null, null)).Value!;
        var ohneGruppe = (await s.Dienst.GetAsync(Person(s, "Ole"), s.Verein.Id, null, null)).Value!;
        var leitung = (await s.Dienst.GetAsync(s.Verwaltung, s.Verein.Id, null, null)).Value!;

        Assert.Equal("Dienstagsgruppe", Assert.Single(mitglied).GroupName);
        Assert.Empty(ohneGruppe);
        // Wer beide Gruppen leitet, sieht beide - jeden Termin einmal.
        Assert.Equal(2, leitung.Count(e => e.Art == KalenderArt.Gruppentermin));
        // Antworten kann nur das Gruppenmitglied; die Leitung bekommt keine Knöpfe (der Server lehnte sonst ab).
        Assert.True(Assert.Single(mitglied).KannAntworten);
        Assert.All(leitung.Where(e => e.Art == KalenderArt.Gruppentermin), e => Assert.False(e.KannAntworten));
    }

    [Fact]
    public async Task Kalender_ZeigtAbgesagteUndBeachtetDenZeitraum()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s, tage: 10);
        await TerminAnlegenAsync(s, tage: 60, titel: "Fest");
        await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, id);

        var bisHeute = (await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, Vereinszeit.Heute(), Vereinszeit.Heute().AddDays(30))).Value!;

        var termin = Assert.Single(bisHeute);
        Assert.True(termin.Abgesagt);
        Assert.Equal(2, (await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, null, null)).Value!.Count);
    }

    [Fact]
    public async Task Kalender_ZuLangerZeitraum_WirdAbgelehnt()
    {
        var s = await AufbauenAsync();
        var heute = Vereinszeit.Heute();

        Assert.False((await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, heute, heute.AddDays(ClubCalendarService.MaxTage + 1))).Succeeded);
        Assert.False((await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, heute, heute.AddDays(-1))).Succeeded);
        Assert.True((await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, heute, heute.AddDays(ClubCalendarService.MaxTage))).Succeeded);
    }

    [Fact]
    public async Task Kalender_ZusagenZahlenNurFuerDieVerwaltung()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        var bea = Person(s, "Bea");
        await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, true);
        await s.Dienst.RespondAsync(bea, s.Verein.Id, id, false);

        var mitglied = (await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, null, null)).Value!.Single();
        var verwaltung = (await s.Dienst.GetAsync(s.Verwaltung, s.Verein.Id, null, null)).Value!.Single();

        Assert.True(mitglied.MyResponse);
        Assert.Null(mitglied.Zusagen);
        Assert.Null(mitglied.Absagen);
        Assert.False(mitglied.KannVerwalten);
        Assert.Equal(1, verwaltung.Zusagen);
        Assert.Equal(1, verwaltung.Absagen);
        Assert.True(verwaltung.KannVerwalten);
    }

    // ---- Pflege ----

    [Fact]
    public async Task Anlegen_Verwaltung_Gelingt()
    {
        var s = await AufbauenAsync();

        var neu = await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Termin());

        Assert.True(neu.Succeeded);
        Assert.Equal(KalenderArt.Vereinstermin, neu.Value!.Art);
        var zeile = await s.Db.ClubEvents.SingleAsync();
        Assert.Equal(s.Verwaltung, zeile.CreatedByUserId);
        Assert.Equal("Vereinsheim", zeile.Location);
    }

    [Theory]
    [InlineData(ClubRole.Training)]
    [InlineData(ClubRole.Ausbildungswart)]
    [InlineData(ClubRole.Mitgliederverwaltung)]
    [InlineData(ClubRole.Vorstand)]
    public async Task Pflegen_NurDieVerwaltung_AndereRollenBekommenNotFound(ClubRole rolle)
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        var person = Person(s, "Rosa");
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.Verein.Id, UserId = person, Role = rolle });
        await s.Db.SaveChangesAsync();

        Assert.True((await s.Dienst.CreateEventAsync(person, s.Verein.Id, Termin())).IsNotFound);
        Assert.True((await s.Dienst.UpdateEventAsync(person, s.Verein.Id, id, Termin("Neu"))).IsNotFound);
        Assert.True((await s.Dienst.CancelEventAsync(person, s.Verein.Id, id)).IsNotFound);
        Assert.True((await s.Dienst.DeleteEventAsync(person, s.Verein.Id, id)).IsNotFound);
        Assert.Equal("Mitgliederversammlung", (await s.Db.ClubEvents.SingleAsync()).Title);
    }

    [Fact]
    public async Task Pflegen_Mitglied_BekommtNotFound()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);

        Assert.True((await s.Dienst.CreateEventAsync(s.Mitglied, s.Verein.Id, Termin())).IsNotFound);
        Assert.True((await s.Dienst.DeleteEventAsync(s.Mitglied, s.Verein.Id, id)).IsNotFound);
    }

    [Fact]
    public async Task Pflegen_VerwaltungEinesAnderenVereins_KommtNichtAnDenTerminHeran()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        var anderer = new Club { Name = "Anderer Verein" };
        var fremdeVerwaltung = Guid.NewGuid();
        s.Db.Clubs.Add(anderer);
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = anderer.Id, UserId = fremdeVerwaltung, Role = ClubRole.Verwaltung });
        await s.Db.SaveChangesAsync();

        // Weder über den eigenen Verein mit fremder Termin-Kennung ...
        Assert.True((await s.Dienst.UpdateEventAsync(fremdeVerwaltung, anderer.Id, id, Termin("Gekapert"))).IsNotFound);
        Assert.True((await s.Dienst.DeleteEventAsync(fremdeVerwaltung, anderer.Id, id)).IsNotFound);
        // ... noch über den fremden Verein.
        Assert.True((await s.Dienst.CancelEventAsync(fremdeVerwaltung, s.Verein.Id, id)).IsNotFound);
        Assert.Equal("Mitgliederversammlung", (await s.Db.ClubEvents.SingleAsync()).Title);
    }

    [Fact]
    public async Task Aendern_UebernimmtDieFelder()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);

        var geaendert = await s.Dienst.UpdateEventAsync(s.Verwaltung, s.Verein.Id, id,
            new SaveClubEventRequest("  Sommerfest ", InTagen(20), 240, " ", null));

        Assert.True(geaendert.Succeeded);
        var zeile = await s.Db.ClubEvents.SingleAsync();
        Assert.Equal("Sommerfest", zeile.Title);
        Assert.Equal(240, zeile.DurationMinutes);
        Assert.Null(zeile.Location);
        Assert.Null(zeile.Notes);
        Assert.NotNull(zeile.UpdatedAt);
    }

    [Fact]
    public async Task Loeschen_NimmtDenTerminAusDemKalender()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);

        Assert.True((await s.Dienst.DeleteEventAsync(s.Verwaltung, s.Verein.Id, id)).Succeeded);

        Assert.Empty((await s.Dienst.GetAsync(s.Mitglied, s.Verein.Id, null, null)).Value!);
        Assert.True((await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, true)).IsNotFound);
    }

    [Fact]
    public async Task Pruefung_Eingaben()
    {
        var s = await AufbauenAsync();
        string Lang(int n) => new('x', n);

        SaveClubEventRequest Mit(string? titel = "Fest", int tage = 5, int dauer = 120, string? ort = null, string? notiz = null) =>
            new(titel!, InTagen(tage), dauer, ort, notiz);

        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(titel: " "))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(titel: Lang(101)))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(ort: Lang(201)))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(notiz: Lang(2001)))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(dauer: 5))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(dauer: 721))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(tage: -2))).Succeeded);
        Assert.False((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(tage: ClubCalendarService.MaxTageVoraus + 5))).Succeeded);
        Assert.Empty(s.Db.ClubEvents);
        Assert.True((await s.Dienst.CreateEventAsync(s.Verwaltung, s.Verein.Id, Mit(titel: Lang(100), ort: Lang(200), notiz: Lang(2000)))).Succeeded);
    }

    // ---- Zu- und Absage ----

    [Fact]
    public async Task Antwort_Mitglied_SpeichertUndAendertStattZuDoppeln()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);

        var zusage = await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, true);
        var absage = await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, false);

        Assert.True(zusage.Value!.MyResponse);
        Assert.False(absage.Value!.MyResponse);
        Assert.False((await s.Db.ClubEventResponses.SingleAsync()).IsAttending);
    }

    [Fact]
    public async Task Antwort_GastwirtschaftEinesAndererVereins_UndNichtMitglieder_BekommenNotFound()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);

        Assert.True((await s.Dienst.RespondAsync(Guid.NewGuid(), s.Verein.Id, id, true)).IsNotFound);
        Assert.True((await s.Dienst.RespondAsync(Person(s, "Ina", ClubMembershipStatus.Invited), s.Verein.Id, id, true)).IsNotFound);
        Assert.True((await s.Dienst.RespondAsync(Person(s, "Pia", ClubMembershipStatus.Pending), s.Verein.Id, id, true)).IsNotFound);
        Assert.Empty(s.Db.ClubEventResponses);
    }

    [Fact]
    public async Task Antwort_AbgesagterOderBegonnenerTermin_WirdAbgelehnt()
    {
        var s = await AufbauenAsync();
        var abgesagt = await TerminAnlegenAsync(s, titel: "Abgesagt");
        await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, abgesagt);
        var vorbei = new ClubEvent { ClubId = s.Verein.Id, Title = "Gestern", StartsAt = DateTimeOffset.UtcNow.AddHours(-3) };
        s.Db.ClubEvents.Add(vorbei);
        await s.Db.SaveChangesAsync();

        var a = await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, abgesagt, true);
        var b = await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, vorbei.Id, true);

        Assert.False(a.Succeeded);
        Assert.False(a.IsNotFound);
        Assert.False(b.Succeeded);
        Assert.False(b.IsNotFound);
        Assert.Empty(s.Db.ClubEventResponses);
    }

    // ---- Absage meldet es den Zusager:innen ----

    [Fact]
    public async Task Absage_MeldetNurDenZusagerinnen()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        var zusager = s.Mitglied;
        var absager = Person(s, "Bea");
        var offen = Person(s, "Cora");
        await s.Dienst.RespondAsync(zusager, s.Verein.Id, id, true);
        await s.Dienst.RespondAsync(absager, s.Verein.Id, id, false);

        var absage = await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, id);

        Assert.True(absage.Succeeded);
        var meldung = Assert.Single(s.Meldungen.Created);
        Assert.Equal(zusager, meldung.UserId);
        Assert.Contains("Mitgliederversammlung", meldung.Message);
        Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", meldung.LinkPath);
        Assert.DoesNotContain(s.Meldungen.Created, m => m.UserId == absager || m.UserId == offen);

        // Eine zweite Absage meldet nichts mehr.
        await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, id);
        Assert.Single(s.Meldungen.Created);
    }

    [Fact]
    public async Task Absage_VergangenerTerminOderEigeneZusage_MeldetNichts()
    {
        var s = await AufbauenAsync();
        var vorbei = new ClubEvent { ClubId = s.Verein.Id, Title = "Gestern", StartsAt = DateTimeOffset.UtcNow.AddDays(-1) };
        s.Db.ClubEvents.Add(vorbei);
        s.Db.ClubEventResponses.Add(new ClubEventResponse { ClubEventId = vorbei.Id, UserId = s.Mitglied, IsAttending = true });
        await s.Db.SaveChangesAsync();
        var eigener = await TerminAnlegenAsync(s);
        await s.Dienst.RespondAsync(s.Verwaltung, s.Verein.Id, eigener, true);

        await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, vorbei.Id);
        await s.Dienst.CancelEventAsync(s.Verwaltung, s.Verein.Id, eigener);

        Assert.Empty(s.Meldungen.Created);
    }

    // ---- Schalter ----

    [Fact]
    public void Controller_TraegtDenVorschauSchalter()
    {
        Assert.NotEmpty(typeof(ClubCalendarController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    // ---- Datenexport, Kontolöschung, Austritt ----

    private static AccountDataService Konto(Szene s) => new(s.Db, s.Lookup, s.Meldungen);

    [Fact]
    public async Task Export_EnthaeltEigeneAntwortenZuVereinsterminen_NichtDieAnderer()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, true);
        await s.Dienst.RespondAsync(Person(s, "Bea"), s.Verein.Id, id, false);

        var export = (await Konto(s).ExportAsync(s.Mitglied)).Value!;

        var zeile = Assert.Single(export.Vereinstermine!);
        Assert.Equal("Verein", zeile.Verein);
        Assert.Equal("Mitgliederversammlung", zeile.Titel);
        Assert.True(zeile.Zugesagt);
    }

    [Fact]
    public async Task Kontoloeschung_EntferntAntwortenUndLoestDenVerfasserVomTermin()
    {
        var s = await AufbauenAsync();
        var id = await TerminAnlegenAsync(s);
        await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, id, true);
        var bea = Person(s, "Bea");
        await s.Dienst.RespondAsync(bea, s.Verein.Id, id, true);
        // Auch eine weich entfernte Zeile muss mit.
        (await s.Db.ClubEventResponses.FirstAsync(r => r.UserId == s.Mitglied)).DeletedAt = DateTimeOffset.UtcNow;
        await s.Db.SaveChangesAsync();
        var konto = Konto(s);

        await konto.PurgeAsync(s.Mitglied);
        await konto.PurgeAsync(s.Verwaltung);

        var rest = await s.Db.ClubEventResponses.IgnoreQueryFilters().ToListAsync();
        Assert.DoesNotContain(rest, r => r.UserId == s.Mitglied);
        Assert.Contains(rest, r => r.UserId == bea);
        var termin = await s.Db.ClubEvents.IgnoreQueryFilters().SingleAsync();
        Assert.Null(termin.CreatedByUserId);
    }

    [Fact]
    public async Task Austritt_RaeumtAntwortenZuKuenftigenVereinsterminen()
    {
        var s = await AufbauenAsync();
        var kuenftig = await TerminAnlegenAsync(s);
        var vergangen = new ClubEvent { ClubId = s.Verein.Id, Title = "Gestern", StartsAt = DateTimeOffset.UtcNow.AddDays(-1) };
        s.Db.ClubEvents.Add(vergangen);
        s.Db.ClubEventResponses.Add(new ClubEventResponse { ClubEventId = vergangen.Id, UserId = s.Mitglied, IsAttending = true });
        await s.Db.SaveChangesAsync();
        await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, kuenftig, true);
        var vereine = new ClubService(s.Db, s.Lookup, s.Meldungen, new TrainerRoleService(s.Db, s.Lookup), new Vorschau(false));

        var austritt = await vereine.LeaveClubAsync(s.Mitglied, s.Verein.Id);

        Assert.True(austritt.Succeeded);
        var rest = await s.Db.ClubEventResponses.ToListAsync();
        Assert.Equal(vergangen.Id, Assert.Single(rest).ClubEventId);
        Assert.True((await s.Dienst.RespondAsync(s.Mitglied, s.Verein.Id, kuenftig, true)).IsNotFound);
    }
}
