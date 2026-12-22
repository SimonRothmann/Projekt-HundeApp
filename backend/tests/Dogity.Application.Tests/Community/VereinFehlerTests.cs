using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Planning;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Sports;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>Fehlerbehebungen im Vereinsteil: Austritt, Leitung, Betreuungen, Termine, Hinweise, Mitteilungen, Stammdaten.</summary>
public class VereinFehlerTests
{
    private sealed class Szene
    {
        public ApplicationDbContext Db { get; } = InMemoryDbContext.Create();
        public FakeUserLookupService Lookup { get; } = new();
        public FakeNotificationService Meldungen { get; } = new();
        public Club Verein { get; } = new() { Name = "Verein" };
        public Group Gruppe { get; private set; } = null!;
        public Guid Verwaltung { get; private set; }
        public Guid Trainerin { get; private set; }
        public Guid Anna { get; private set; }

        private ClubService? _vereine;
        public ClubService Vereine => _vereine ??= new(Db, Lookup, Meldungen, new TrainerRoleService(Db, Lookup), new Vorschau(true));
        public GroupService Gruppen => new(Db, Lookup, new TrainerRoleService(Db, Lookup), Meldungen, new Vorschau(true), TimeProvider.System);
        public GroupTrainingScheduleService Termine => new(Db, Lookup, Meldungen, new Vorschau(true));
        public ClubCalendarService Kalender => new(Db, Termine, Meldungen, new Vorschau(true));
        public ClubWorkService Einsaetze => new(Db, Lookup, Meldungen, new Vorschau(true), TimeProvider.System);
        public ClubExamService Pruefungen => new(Db, Lookup, Meldungen, new GoalService(Db, TimeProvider.System, Meldungen, new ExerciseMasteryService(Db)), new Vorschau(true), TimeProvider.System);
        public ClubAnnouncementService Mitteilungen => new(Db, Lookup, Meldungen);
        public ClubMemberRecordService Stammdaten => new(Db, Lookup, TimeProvider.System);

        public Guid Person(string vorname, bool mitglied = true, ClubRole rolle = 0)
        {
            var id = Guid.NewGuid();
            Lookup.Register(id, $"{vorname.ToLowerInvariant()}@dogity.test", vorname, "Muster");
            if (mitglied) Db.ClubMemberships.Add(new ClubMembership { ClubId = Verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
            if (rolle != 0) Db.ClubTrainers.Add(new ClubTrainer { ClubId = Verein.Id, UserId = id, Role = rolle });
            return id;
        }

        /// <summary>Verwaltung (ohne Mitgliedschaft), eine Trainer:in mit Rolle Training als Leitung und Anna als Vereins- und Gruppenmitglied.</summary>
        public static async Task<Szene> AufbauenAsync()
        {
            var s = new Szene();
            s.Db.Clubs.Add(s.Verein);
            s.Verwaltung = s.Person("Vera", mitglied: false, rolle: ClubRole.Verwaltung);
            s.Trainerin = s.Person("Tina", rolle: ClubRole.Training);
            s.Anna = s.Person("Anna");
            s.Gruppe = s.NeueGruppe("Dienstag", s.Trainerin, s.Anna);
            await s.Db.SaveChangesAsync();
            return s;
        }

        public Group NeueGruppe(string name, Guid leitung, params Guid[] mitglieder)
        {
            var g = new Group { Name = name, TrainerId = leitung, ClubId = Verein.Id };
            Db.Groups.Add(g);
            foreach (var id in mitglieder) InGruppe(g, id);
            return g;
        }

        public void InGruppe(Group g, Guid id) =>
            Db.GroupMembers.Add(new GroupMember { GroupId = g.Id, UserId = id, Status = GroupMemberStatus.Active });

        public void MitTrainerin(Group g, Guid id) =>
            Db.GroupTrainers.Add(new GroupTrainer { GroupId = g.Id, UserId = id, Status = GroupTrainerStatus.Active });

        /// <summary>Hund von <paramref name="mitglied"/>, betreut von <paramref name="trainer"/>.</summary>
        public TrainerAssignment Betreuung(Guid trainer, Guid mitglied)
        {
            var hund = new Dog { Name = "Bello" };
            Db.Dogs.Add(hund);
            Db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = mitglied });
            var a = new TrainerAssignment { TrainerId = trainer, MemberId = mitglied, DogId = hund.Id };
            Db.TrainerAssignments.Add(a);
            return a;
        }

        public Task<bool> Besteht(TrainerAssignment a) => Db.TrainerAssignments.AnyAsync(x => x.Id == a.Id);
    }

    private static DateTimeOffset InTagen(int tage) => Vereinszeit.TagesBeginn(Vereinszeit.Heute().AddDays(tage)).AddHours(12);

    private static void Ok(Result r) => Assert.True(r.Succeeded, string.Join(";", r.Errors));

    // ---- 1 ----

    [Fact]
    public async Task Austritt_BeendetBetreuungenDurchLeitungUndMitTrainerinnenOhneVereinsrolle()
    {
        var s = await Szene.AufbauenAsync();
        var leitung = s.Person("Lea");
        var mit = s.Person("Mia", mitglied: false);
        var gruppe = s.NeueGruppe("Mittwoch", leitung, s.Anna);
        s.MitTrainerin(gruppe, mit);
        var durchLeitung = s.Betreuung(leitung, s.Anna);
        var durchMit = s.Betreuung(mit, s.Anna);
        // Die eigene Mit-Betreuung: Anna betreut eine Kursteilnehmerin ohne Vereinsmitgliedschaft.
        var kurs = s.Person("Kim", mitglied: false);
        s.InGruppe(gruppe, kurs);
        s.MitTrainerin(gruppe, s.Anna);
        var vonAnna = s.Betreuung(s.Anna, kurs);
        // Über eine Gruppe außerhalb des Vereins besteht die Betreuung weiter.
        var draussen = s.Person("Dora", mitglied: false);
        var fremdeGruppe = new Group { Name = "Privat", TrainerId = draussen };
        s.Db.Groups.Add(fremdeGruppe);
        s.InGruppe(fremdeGruppe, s.Anna);
        s.MitTrainerin(gruppe, draussen);
        var privat = s.Betreuung(draussen, s.Anna);
        await s.Db.SaveChangesAsync();

        Ok(await s.Vereine.LeaveClubAsync(s.Anna, s.Verein.Id));

        Assert.False(await s.Besteht(durchLeitung));
        Assert.False(await s.Besteht(durchMit));
        Assert.False(await s.Besteht(vonAnna));
        Assert.True(await s.Besteht(privat));
    }

    // ---- 2 ----

    [Fact]
    public async Task Gruppenleitung_MussDieLeitungErstAbgeben()
    {
        var s = await Szene.AufbauenAsync();

        var selbst = await s.Vereine.LeaveClubAsync(s.Trainerin, s.Verein.Id);
        var fremd = await s.Vereine.RemoveMemberAsync(s.Verein.Id, s.Trainerin);

        Assert.Equal("Du leitest noch die Gruppe „Dienstag“. Gib die Leitung zuerst ab oder löse die Gruppe auf.", Assert.Single(selbst.Errors));
        Assert.Equal("Diese Person leitet noch die Gruppe „Dienstag“. Weise die Gruppe zuerst jemand anderem zu.", Assert.Single(fremd.Errors));
        Assert.True(await s.Db.ClubMemberships.AnyAsync(m => m.UserId == s.Trainerin));
    }

    [Fact]
    public async Task LetzteRolleOhneMitgliedschaft_GehtErstNachAbgabeDerGruppe()
    {
        var s = await Szene.AufbauenAsync();
        var eva = s.Person("Eva", mitglied: false, rolle: ClubRole.Training);
        var gruppe = s.NeueGruppe("Freitag", eva);
        await s.Db.SaveChangesAsync();

        Assert.False((await s.Vereine.RemoveTrainerAsync(s.Verwaltung, false, s.Verein.Id, eva)).Succeeded);

        gruppe.TrainerId = s.Trainerin;
        await s.Db.SaveChangesAsync();
        Ok(await s.Vereine.RemoveTrainerAsync(s.Verwaltung, false, s.Verein.Id, eva));
        // Mit Mitgliedschaft bleibt die Person im Verein und darf die Gruppe behalten.
        Ok(await s.Vereine.RemoveTrainerAsync(s.Verwaltung, false, s.Verein.Id, s.Trainerin));
    }

    // ---- 3 ----

    [Fact]
    public async Task MitTrainerinEntfernt_BetreuungenBeiGruppenmitgliedernEnden_AndereBleiben()
    {
        var s = await Szene.AufbauenAsync();
        var mit = s.Person("Mia", mitglied: false);
        var bea = s.Person("Bea");
        s.MitTrainerin(s.Gruppe, mit);
        s.InGruppe(s.Gruppe, bea);
        var zweite = s.NeueGruppe("Mittwoch", s.Trainerin, bea);
        s.MitTrainerin(zweite, mit);
        var endet = s.Betreuung(mit, s.Anna);
        var bleibt = s.Betreuung(mit, bea);
        await s.Db.SaveChangesAsync();

        Ok(await s.Gruppen.RemoveGroupTrainerAsync(s.Trainerin, s.Gruppe.Id, mit));

        Assert.False(await s.Besteht(endet));
        Assert.True(await s.Besteht(bleibt));
    }

    [Fact]
    public async Task LeitungGewechselt_BetreuungenDerBisherigenEnden()
    {
        var s = await Szene.AufbauenAsync();
        var neu = s.Person("Nina", rolle: ClubRole.Training);
        var betreuung = s.Betreuung(s.Trainerin, s.Anna);
        await s.Db.SaveChangesAsync();

        Ok(await s.Gruppen.AssignGroupTrainerAsync(s.Verwaltung, s.Gruppe.Id, new AssignGroupTrainerRequest(neu)));

        Assert.False(await s.Besteht(betreuung));
    }

    // ---- 4 ----

    private static async Task<(Guid Kuenftig, Guid Vergangen)> TermineMitAsync(Szene s, params Guid[] trainer)
    {
        var ids = new List<Guid>();
        foreach (var tage in new[] { 7, -7 })
        {
            var t = new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, StartsAt = InTagen(tage) };
            s.Db.GroupTrainingSessions.Add(t);
            foreach (var id in trainer) s.Db.GroupTrainingSessionTrainers.Add(new GroupTrainingSessionTrainer { GroupTrainingSessionId = t.Id, UserId = id });
            ids.Add(t.Id);
        }
        await s.Db.SaveChangesAsync();
        return (ids[0], ids[1]);
    }

    private static Task<List<Guid>> TrainerAmAsync(Szene s, Guid termin) =>
        s.Db.GroupTrainingSessionTrainers.Where(t => t.GroupTrainingSessionId == termin).Select(t => t.UserId).ToListAsync();

    [Theory]
    [InlineData("entziehen")]
    [InlineData("herabstufen")]
    [InlineData("austreten")]
    public async Task OhneTrainerRolle_AusKuenftigenTerminenEntfernt_VergangeneBleiben(string weg)
    {
        var s = await Szene.AufbauenAsync();
        var tom = s.Person("Tom", rolle: ClubRole.Training);
        var (kuenftig, vergangen) = await TermineMitAsync(s, tom);

        Ok(weg switch
        {
            "entziehen" => await s.Vereine.RemoveTrainerAsync(s.Verwaltung, false, s.Verein.Id, tom),
            "herabstufen" => await s.Vereine.UpdateTrainerRoleAsync(s.Verwaltung, false, s.Verein.Id, tom, ClubRole.Vorstand),
            _ => await s.Vereine.LeaveClubAsync(tom, s.Verein.Id),
        });

        Assert.Empty(await TrainerAmAsync(s, kuenftig));
        Assert.Equal([tom], await TrainerAmAsync(s, vergangen));
    }

    [Fact]
    public async Task TerminBearbeiten_FruehereTrainerinFaelltStillWeg_NeueUngueltigeWirdAbgelehnt()
    {
        var s = await Szene.AufbauenAsync();
        var frueher = s.Person("Frida");
        var (termin, _) = await TermineMitAsync(s, frueher, s.Trainerin);
        UpdateSessionRequest Anfrage(params Guid[] trainer) =>
            new(GroupTrainingCategory.Puppy, InTagen(7), 60, null, null, trainer, []);

        Assert.False((await s.Termine.UpdateSessionAsync(s.Trainerin, termin, Anfrage(s.Anna))).Succeeded);
        Ok(await s.Termine.UpdateSessionAsync(s.Trainerin, termin, Anfrage(frueher, s.Trainerin)));

        Assert.Equal([s.Trainerin], await TrainerAmAsync(s, termin));
    }

    // ---- 5 ----

    [Fact]
    public async Task BausteinGeloescht_TitelBleibtAlsFreitextImTermin()
    {
        var s = await Szene.AufbauenAsync();
        var baustein = new GroupTrainingExercise { ClubId = s.Verein.Id, Title = "Rückruf" };
        s.Db.GroupTrainingExercises.Add(baustein);
        var (_, vergangen) = await TermineMitAsync(s);
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = vergangen, GroupTrainingExerciseId = baustein.Id });
        await s.Db.SaveChangesAsync();

        Ok(await new GroupTrainingService(s.Db).DeleteExerciseAsync(s.Trainerin, baustein.Id));

        var item = await s.Db.GroupTrainingSessionItems.SingleAsync();
        Assert.Null(item.GroupTrainingExerciseId);
        Assert.Equal("Rückruf", item.FreeText);
    }

    // ---- 6 ----

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task TerminHinweis_KursteilnehmendeBekommenDieStartseite(bool serie)
    {
        var s = await Szene.AufbauenAsync();
        var kim = s.Person("Kim", mitglied: false);
        s.InGruppe(s.Gruppe, kim);
        await s.Db.SaveChangesAsync();
        var beginn = InTagen(7);
        if (serie)
        {
            var angelegt = await s.Termine.GenerateSeriesAsync(s.Trainerin, s.Verein.Id,
                new GenerateSeriesRequest(s.Gruppe.Id, GroupTrainingCategory.Puppy, [beginn, beginn.AddDays(7)], 60, null, [], []));
            s.Meldungen.Created.Clear();
            Ok(await s.Termine.CancelSeriesAsync(s.Trainerin, angelegt.Value![0].SeriesId!.Value, new CancelSeriesRequest(angelegt.Value[0].Id)));
        }
        else
            Ok(await s.Termine.CreateSessionAsync(s.Trainerin, s.Verein.Id,
                new CreateSessionRequest(s.Gruppe.Id, GroupTrainingCategory.Puppy, beginn, 60, null, null, [], [])));

        Assert.Equal("/dashboard", Assert.Single(s.Meldungen.Created, m => m.UserId == kim).LinkPath);
        Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", Assert.Single(s.Meldungen.Created, m => m.UserId == s.Anna).LinkPath);
    }

    // ---- 7 ----

    [Fact]
    public async Task VereinsterminGeloescht_HinweisWieBeiDerAbsage()
    {
        var s = await Szene.AufbauenAsync();
        var termin = new ClubEvent { ClubId = s.Verein.Id, Title = "Sommerfest", StartsAt = InTagen(7) };
        s.Db.ClubEvents.Add(termin);
        s.Db.ClubEventResponses.Add(new ClubEventResponse { ClubEventId = termin.Id, UserId = s.Anna, IsAttending = true });
        await s.Db.SaveChangesAsync();

        Ok(await s.Kalender.DeleteEventAsync(s.Verwaltung, s.Verein.Id, termin.Id));

        Assert.Contains(s.Meldungen.Created, m => m.UserId == s.Anna && m.Message.Contains("Sommerfest") && m.Message.Contains("fällt aus"));
        Assert.DoesNotContain(s.Meldungen.Created, m => m.UserId == s.Verwaltung);
    }

    // ---- 8 ----

    [Fact]
    public async Task ArbeitseinsatzVerschoben_ZusagendeErfahrenEs_NieDieHandelnde()
    {
        var s = await Szene.AufbauenAsync();
        var einsatz = new ClubWorkEvent { ClubId = s.Verein.Id, Title = "Platzpflege", Date = Vereinszeit.Heute().AddDays(7), DurationMinutes = 60 };
        s.Db.ClubWorkEvents.Add(einsatz);
        foreach (var id in new[] { s.Anna, s.Verwaltung })
            s.Db.ClubWorkSignups.Add(new ClubWorkSignup { ClubWorkEventId = einsatz.Id, UserId = id, IsComing = true });
        s.Db.ClubWorkSignups.Add(new ClubWorkSignup { ClubWorkEventId = einsatz.Id, UserId = s.Trainerin, IsComing = false });
        await s.Db.SaveChangesAsync();

        Ok(await s.Einsaetze.UpdateAsync(s.Verwaltung, s.Verein.Id, einsatz.Id, new SaveClubWorkEventRequest(einsatz.Date, "Platzpflege", "neu", 60)));
        Assert.Empty(s.Meldungen.Created);
        Ok(await s.Einsaetze.UpdateAsync(s.Verwaltung, s.Verein.Id, einsatz.Id, new SaveClubWorkEventRequest(einsatz.Date.AddDays(1), "Platzpflege", null, 60)));

        var meldung = Assert.Single(s.Meldungen.Created);
        Assert.Equal(s.Anna, meldung.UserId);
        Assert.StartsWith("Verschoben: Platzpflege ist jetzt am ", meldung.Message);
    }

    [Theory]
    [InlineData(1, null)]
    [InlineData(0, 14)]
    public async Task PruefungstagVerschoben_GemeldeteTeamsErfahrenEs(int tage, int? stunde)
    {
        var s = await Szene.AufbauenAsync();
        var sport = new Sport { Code = "X", Name = "Sport X" };
        var ordnung = new Regulation { SportId = sport.Id, Name = "BH" };
        s.Db.Sports.Add(sport);
        s.Db.Regulations.Add(ordnung);
        var datum = Vereinszeit.Heute().AddDays(30);
        var tag = new ClubExam { ClubId = s.Verein.Id, Date = datum, Location = "Platz" };
        s.Db.ClubExams.Add(tag);
        s.Db.ClubExamRegulations.Add(new ClubExamRegulation { ExamId = tag.Id, RegulationId = ordnung.Id });
        // Auch der Hund der handelnden Person: sie selbst bekommt nichts.
        foreach (var besitzer in new[] { s.Anna, s.Verwaltung })
        {
            var hund = new Dog { Name = "Bello" };
            s.Db.Dogs.Add(hund);
            s.Db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = besitzer });
            s.Db.ClubExamEntries.Add(new ClubExamEntry { ExamId = tag.Id, RegulationId = ordnung.Id, DogId = hund.Id });
        }
        await s.Db.SaveChangesAsync();
        TimeOnly? beginn = stunde is { } h ? new TimeOnly(h, 0) : null;

        Ok(await s.Pruefungen.UpdateAsync(s.Verwaltung, s.Verein.Id, tag.Id,
            new SaveClubExamRequest(datum.AddDays(tage), beginn, "Platz", null, null, null, [ordnung.Id])));

        var meldung = Assert.Single(s.Meldungen.Created);
        Assert.Equal(s.Anna, meldung.UserId);
        Assert.StartsWith("Verschoben: ", meldung.Message);
    }

    // ---- 9 ----

    [Fact]
    public async Task MitTrainerinOhneVerein_SiehtNurDieMitteilungenIhrerGruppen()
    {
        var s = await Szene.AufbauenAsync();
        var mia = s.Person("Mia", mitglied: false);
        s.MitTrainerin(s.Gruppe, mia);
        var verein = new ClubAnnouncement { ClubId = s.Verein.Id, Title = "Alle", Body = "x", CreatedByUserId = mia };
        var gruppe = new ClubAnnouncement { ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, Title = "Gruppe", Body = "x", CreatedByUserId = mia };
        s.Db.ClubAnnouncements.AddRange(verein, gruppe);
        await s.Db.SaveChangesAsync();

        Assert.Equal("Gruppe", Assert.Single((await s.Mitteilungen.GetAsync(mia, s.Verein.Id)).Value!).Title);
        var ziele = (await s.Mitteilungen.GetTargetsAsync(mia, s.Verein.Id)).Value!;
        Assert.False(ziele.CanWriteClub);
        Assert.Single(ziele.Groups);
        Assert.True((await s.Mitteilungen.DeleteAsync(mia, s.Verein.Id, verein.Id)).IsNotFound);
        Ok(await s.Mitteilungen.DeleteAsync(mia, s.Verein.Id, gruppe.Id));
    }

    // ---- 10 ----

    [Fact]
    public async Task AppEinladung_NachWechselDerGruppe_WiederMoeglich_NurFuerDasselbeKonto()
    {
        var s = await Szene.AufbauenAsync();
        var paula = s.Person("Paula", mitglied: false);
        var zeile = new GroupRegistration
        {
            GroupId = s.Gruppe.Id, FirstName = "Paula", LastName = "Neu", DogName = "Bella", DogBreed = "Mix",
            DogBirthDate = Vereinszeit.Heute().AddMonths(-3), Phone = "0721 1", LinkedUserId = paula,
        };
        s.Db.GroupRegistrations.Add(zeile);
        await s.Db.SaveChangesAsync();
        var dienst = new KursEinladungService(s.Db, s.Vereine, s.Lookup, s.Meldungen);
        var liste = new GroupRegistrationService(s.Db, s.Meldungen);

        // Paula ist (noch) nicht in der jetzigen Gruppe der Anmeldung.
        Assert.False(Assert.Single((await liste.ListAsync(s.Trainerin, s.Gruppe.Id)).Value!).HasAccount);
        var link = await dienst.InviteAsync(s.Trainerin, zeile.Id);
        Ok(link);
        var code = link.Value!.Pfad["/kurs/".Length..];
        Assert.True((await dienst.AcceptAsync(s.Anna, code, false)).IsNotFound);
        Assert.True((await dienst.AcceptAsync(paula, code, false)).Succeeded);
        Assert.True(Assert.Single((await liste.ListAsync(s.Trainerin, s.Gruppe.Id)).Value!).HasAccount);
        Assert.False((await dienst.InviteAsync(s.Trainerin, zeile.Id)).Succeeded);
    }

    // ---- 11 ----

    [Fact]
    public async Task Zuordnen_ErsetztLeerenDatensatz_UndUebernimmtBeitragsjahre()
    {
        var s = await Szene.AufbauenAsync();
        var ohneKonto = new ClubMemberRecord { ClubId = s.Verein.Id, FirstName = "Anna", LastName = "Alt", MemberNumber = "7" };
        var leer = new ClubMemberRecord { ClubId = s.Verein.Id, UserId = s.Anna };
        s.Db.ClubMemberRecords.AddRange(ohneKonto, leer);
        s.Db.ClubMemberFees.AddRange(
            new ClubMemberFee { RecordId = ohneKonto.Id, Year = 2025 },
            new ClubMemberFee { RecordId = leer.Id, Year = 2025 },
            new ClubMemberFee { RecordId = leer.Id, Year = 2026 });
        await s.Db.SaveChangesAsync();

        Ok(await s.Stammdaten.LinkAsync(s.Verwaltung, s.Verein.Id, ohneKonto.Id, new LinkClubMemberRecordRequest(s.Anna)));

        var satz = await s.Db.ClubMemberRecords.SingleAsync();
        Assert.Equal((ohneKonto.Id, s.Anna, "7"), (satz.Id, satz.UserId!.Value, satz.MemberNumber));
        Assert.Equal([2025, 2026], await s.Db.ClubMemberFees.Where(f => f.RecordId == satz.Id).Select(f => f.Year).OrderBy(j => j).ToListAsync());
        Assert.Equal(2, await s.Db.ClubMemberFees.CountAsync());
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Zuordnen_AbgelehntBeiAngabenOderFamilie(bool familie)
    {
        var s = await Szene.AufbauenAsync();
        var ohneKonto = new ClubMemberRecord { ClubId = s.Verein.Id, FirstName = "Anna", LastName = "Alt" };
        var satz = new ClubMemberRecord { ClubId = s.Verein.Id, UserId = s.Anna, Note = familie ? null : "Notiz" };
        s.Db.ClubMemberRecords.AddRange(ohneKonto, satz);
        if (familie) s.Db.ClubMemberRecords.Add(new ClubMemberRecord { ClubId = s.Verein.Id, FirstName = "Kind", LastName = "Alt", FamilyHeadId = satz.Id });
        await s.Db.SaveChangesAsync();

        var ergebnis = await s.Stammdaten.LinkAsync(s.Verwaltung, s.Verein.Id, ohneKonto.Id, new LinkClubMemberRecordRequest(s.Anna));

        Assert.False(ergebnis.Succeeded);
    }

    // ---- 12 ----

    [Fact]
    public async Task Anfrage_Freigeben_RaeumtDoppelteOffeneZeilenWeg()
    {
        var s = await Szene.AufbauenAsync();
        var neu = s.Person("Nele", mitglied: false);
        var erste = new ClubMembership { ClubId = s.Verein.Id, UserId = neu };
        s.Db.ClubMemberships.AddRange(erste, new ClubMembership { ClubId = s.Verein.Id, UserId = neu });
        await s.Db.SaveChangesAsync();

        Ok(await s.Vereine.DecideJoinRequestAsync(s.Verwaltung, s.Verein.Id, erste.Id, true));

        Assert.Equal(erste.Id, (await s.Db.ClubMemberships.SingleAsync(m => m.UserId == neu)).Id);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Austritt_LoeschtAlleFreigegebenenZeilen(bool selbst)
    {
        var s = await Szene.AufbauenAsync();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = s.Anna, Status = ClubMembershipStatus.Approved });
        await s.Db.SaveChangesAsync();

        Ok(selbst ? await s.Vereine.LeaveClubAsync(s.Anna, s.Verein.Id) : await s.Vereine.RemoveMemberAsync(s.Verein.Id, s.Anna));

        Assert.False(await s.Db.ClubMemberships.AnyAsync(m => m.UserId == s.Anna));
    }
}

/// <summary>Zuordnen mit leerem Datensatz gegen echtes Postgres: Löschen und Umhängen müssen am eindeutigen Index vorbei.</summary>
public class VereinFehlerPostgresTests(PostgresDatenbank postgres) : IClassFixture<PostgresDatenbank>
{
    [PostgresFact]
    public async Task Zuordnen_ErsetztLeerenDatensatz()
    {
        await using var db = postgres.NeuerKontext();
        var lookup = new FakeUserLookupService();
        var verein = new Club { Name = "Verein" };
        var verwaltung = Guid.NewGuid();
        var anna = Guid.NewGuid();
        lookup.Register(anna, "anna@dogity.test", "Anna", "Muster");
        var ohneKonto = new ClubMemberRecord { ClubId = verein.Id, FirstName = "Anna", LastName = "Alt" };
        var leer = new ClubMemberRecord { ClubId = verein.Id, UserId = anna };
        db.Clubs.Add(verein);
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = anna, Status = ClubMembershipStatus.Approved });
        db.ClubMemberRecords.AddRange(ohneKonto, leer);
        db.ClubMemberFees.Add(new ClubMemberFee { RecordId = leer.Id, Year = 2026 });
        await db.SaveChangesAsync();

        var ergebnis = await new ClubMemberRecordService(db, lookup, TimeProvider.System)
            .LinkAsync(verwaltung, verein.Id, ohneKonto.Id, new LinkClubMemberRecordRequest(anna));

        Assert.True(ergebnis.Succeeded, string.Join(";", ergebnis.Errors));
        Assert.Equal(ohneKonto.Id, (await db.ClubMemberFees.SingleAsync(f => f.Year == 2026 && f.Record!.ClubId == verein.Id)).RecordId);
    }
}
