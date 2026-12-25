using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Planning;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Anwesenheit im Gruppentraining (Vereinsleben): Die Trainer:in hakt ab, das Mitglied übernimmt den
/// Termininhalt mit einem Tipp ins Tagebuch. Rechte, Zeitfenster, Hinweis, Übernahme, Konto.
/// </summary>
public class GroupTrainingAttendanceTests
{
    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required FakeNotificationService Meldungen { get; init; }
        public required FakeUserLookupService Lookup { get; init; }
        public required GroupTrainingAttendanceService Dienst { get; init; }
        public required Club Verein { get; init; }
        public required Group Gruppe { get; init; }
        public required Guid Trainerin { get; init; }
        public required Guid Anna { get; init; }
        public required Guid Bea { get; init; }
        public required Guid Fremde { get; init; }
        public required Guid AnnasHund { get; init; }
    }

    /// <summary>Trainerin leitet die Gruppe; Anna und Bea sind aktive Mitglieder, Anna hat einen Hund.</summary>
    private static async Task<Szene> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var meldungen = new FakeNotificationService();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        Guid Person(string vorname)
        {
            var id = Guid.NewGuid();
            lookup.Register(id, $"{vorname.ToLowerInvariant()}@dogity.test", vorname, "Muster");
            return id;
        }
        var trainerin = Person("Tina");
        var anna = Person("Anna");
        var bea = Person("Bea");
        var fremde = Person("Frieda");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = trainerin, Role = ClubRole.Training });
        var gruppe = new Group { Name = "Dienstagsgruppe", TrainerId = trainerin, ClubId = verein.Id };
        db.Groups.Add(gruppe);
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = anna, Status = GroupMemberStatus.Active });
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = bea, Status = GroupMemberStatus.Active });
        var hund = new Dog { Name = "Bello" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = anna, Role = DogOwnerRole.Owner });
        await db.SaveChangesAsync();

        var trainings = new TrainingService(db, meldungen, lookup, new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
        return new Szene
        {
            Db = db, Meldungen = meldungen, Lookup = lookup, Verein = verein, Gruppe = gruppe,
            Trainerin = trainerin, Anna = anna, Bea = bea, Fremde = fremde, AnnasHund = hund.Id,
            Dienst = new GroupTrainingAttendanceService(db, lookup, meldungen, trainings)
        };
    }

    private static async Task<GroupTrainingSession> TerminAsync(Szene s, DateTimeOffset beginn,
        GroupTrainingSessionStatus status = GroupTrainingSessionStatus.Planned, int dauer = 90, string? ort = "Wald")
    {
        var termin = new GroupTrainingSession
        {
            ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, StartsAt = beginn, DurationMinutes = dauer, Location = ort, Status = status
        };
        s.Db.GroupTrainingSessions.Add(termin);
        var baustein = new GroupTrainingExercise { ClubId = s.Verein.Id, Title = "Leinenführigkeit", Category = GroupTrainingCategory.Puppy };
        s.Db.GroupTrainingExercises.Add(baustein);
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = termin.Id, GroupTrainingExerciseId = baustein.Id, SortOrder = 0 });
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = termin.Id, FreeText = "Spielen zum Abschluss", SortOrder = 1 });
        await s.Db.SaveChangesAsync();
        return termin;
    }

    private static DateTimeOffset VorStunden(double h) => DateTimeOffset.UtcNow.AddHours(-h);

    // ---- Recht ----

    [Fact]
    public async Task Liste_NurFuerTrainerinDerGruppe_FremdeUndMitgliederBekommen404()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));

        Assert.True((await s.Dienst.GetAsync(s.Trainerin, termin.Id)).Succeeded);
        var fremd = await s.Dienst.GetAsync(s.Fremde, termin.Id);
        var mitglied = await s.Dienst.GetAsync(s.Anna, termin.Id);

        Assert.True(fremd.IsNotFound);
        Assert.True(mitglied.IsNotFound);
        Assert.True((await s.Dienst.SetAsync(s.Anna, termin.Id, [s.Anna])).IsNotFound);
        Assert.Empty(s.Db.GroupTrainingAttendances);
    }

    [Fact]
    public async Task Liste_ZeigtAktiveMitgliederMitAntwortUndAnwesenheit()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = s.Anna, IsAttending = true });
        s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = s.Bea, IsAttending = false });
        await s.Db.SaveChangesAsync();
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);

        var liste = (await s.Dienst.GetAsync(s.Trainerin, termin.Id)).Value!;

        Assert.True(liste.Saved);
        Assert.Equal(2, liste.Members.Count);
        var anna = liste.Members.Single(m => m.UserId == s.Anna);
        Assert.True(anna.Present);
        Assert.True(anna.Attending);
        Assert.Equal("Anna", anna.FirstName);
        var bea = liste.Members.Single(m => m.UserId == s.Bea);
        Assert.False(bea.Present);
        Assert.False(bea.Attending);
    }

    // ---- Zeitfenster ----

    [Fact]
    public async Task Zeitfenster_VorDemTermintagNein_AmTermintagVorBeginnJa()
    {
        var s = await AufbauenAsync();
        var morgen = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(1).AddHours(2));
        var spaeterHeute = await TerminAsync(s, DateTimeOffset.UtcNow.AddMinutes(1));

        var zuFrueh = await s.Dienst.GetAsync(s.Trainerin, morgen.Id);
        var amTag = await s.Dienst.GetAsync(s.Trainerin, spaeterHeute.Id);

        Assert.False(zuFrueh.Succeeded);
        Assert.False(zuFrueh.IsNotFound);
        Assert.NotEmpty(zuFrueh.Errors);
        // Der Termin liegt noch heute (Vereinszeit) - es sei denn, die Minute rollt über Mitternacht.
        Assert.True(amTag.Succeeded || Vereinszeit.Tag(spaeterHeute.StartsAt) != Vereinszeit.Heute());
    }

    [Fact]
    public async Task Zeitfenster_ImmerhinDreissigTageNachBeginn_DanachNein()
    {
        var s = await AufbauenAsync();
        var noch = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(-29));
        var zuSpaet = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(-31));

        Assert.True((await s.Dienst.SetAsync(s.Trainerin, noch.Id, [s.Anna])).Succeeded);
        var spaet = await s.Dienst.SetAsync(s.Trainerin, zuSpaet.Id, [s.Anna]);
        Assert.False(spaet.Succeeded);
        Assert.False(spaet.IsNotFound);
    }

    [Fact]
    public async Task Zeitfenster_AbgesagterTerminNein()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2), GroupTrainingSessionStatus.Cancelled);

        var ergebnis = await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);

        Assert.False(ergebnis.Succeeded);
        Assert.Contains("abgesagt", ergebnis.Errors[0]);
    }

    // ---- Menge setzen ----

    [Fact]
    public async Task Setzen_LegtAnUndEntferntAbgewaehlte()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));

        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Bea]);
        Assert.Equal(2, s.Db.GroupTrainingAttendances.Count());
        Assert.All(s.Db.GroupTrainingAttendances, a => Assert.Equal(s.Trainerin, a.MarkedByUserId));

        var danach = (await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Bea])).Value!;
        Assert.Equal([s.Bea], danach.Members.Where(m => m.Present).Select(m => m.UserId));
        Assert.Single(s.Db.GroupTrainingAttendances);

        var leer = (await s.Dienst.SetAsync(s.Trainerin, termin.Id, [])).Value!;
        Assert.DoesNotContain(leer.Members, m => m.Present);
        Assert.True(leer.Saved);
    }

    [Fact]
    public async Task Setzen_NichtMitgliedOderAusgetreten_IstEinFehler_UndAendertNichts()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        s.Db.GroupMembers.Single(m => m.UserId == s.Bea).Status = GroupMemberStatus.Pending;
        await s.Db.SaveChangesAsync();

        var fremd = await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Fremde]);
        var ausgetreten = await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Bea]);

        Assert.False(fremd.Succeeded);
        Assert.False(ausgetreten.Succeeded);
        Assert.Empty(s.Db.GroupTrainingAttendances);
    }

    [Fact]
    public async Task Abwaehlen_LaesstEinenUebernommenenTagebucheintragUnberuehrt_WiederAnhakenBelebtDieZeile()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;
        Assert.True((await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 4, true))).Succeeded);
        var eintrag = s.Db.GroupTrainingAttendances.Single().TrainingSessionId;

        await s.Dienst.SetAsync(s.Trainerin, termin.Id, []);
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);

        var zeile = await s.Db.GroupTrainingAttendances.IgnoreQueryFilters().SingleAsync();
        Assert.Equal(id, zeile.Id);
        Assert.Equal(eintrag, zeile.TrainingSessionId);
        Assert.NotNull(zeile.DecidedAt);
        Assert.Null(zeile.DeletedAt);
        Assert.Single(s.Db.TrainingSessions);
    }

    // ---- Hinweis ----

    [Fact]
    public async Task Hinweis_NurFuerNeuAngelegte_NichtBeimErneutenSpeichern()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));

        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var erste = s.Meldungen.Created.Where(c => c.UserId == s.Anna).ToList();
        Assert.Single(erste);
        Assert.Contains("Dienstagsgruppe", erste[0].Message);
        Assert.Contains("Training ins Tagebuch übernehmen?", erste[0].Message);
        Assert.Equal("/dashboard", erste[0].LinkPath);
        Assert.Empty(s.Meldungen.Wichtige);

        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        Assert.Single(s.Meldungen.Created);

        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Bea]);
        Assert.Equal(2, s.Meldungen.Created.Count);
        Assert.Equal(s.Bea, s.Meldungen.Created[1].UserId);
    }

    [Fact]
    public async Task Hinweis_ErstWennDerTerminBegonnenHat()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, DateTimeOffset.UtcNow.AddMinutes(30));
        // Liegt der Termin schon im nächsten Vereinstag, ist das Fenster noch zu - dann gibt es nichts zu prüfen.
        if (Vereinszeit.Tag(termin.StartsAt) != Vereinszeit.Heute()) return;

        var ergebnis = await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);

        Assert.True(ergebnis.Succeeded);
        Assert.Empty(s.Meldungen.Created);
    }

    // ---- Offene Vorschläge ----

    [Fact]
    public async Task Offene_NurEigene_NichtEntschiedene_HoechstensDreissigTageAlt()
    {
        var s = await AufbauenAsync();
        var heute = await TerminAsync(s, VorStunden(2));
        var alt = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(-20));
        var zuAlt = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(-31));
        await s.Dienst.SetAsync(s.Trainerin, heute.Id, [s.Anna, s.Bea]);
        await s.Dienst.SetAsync(s.Trainerin, alt.Id, [s.Anna]);
        // Ein zu alter Termin kann nicht mehr abgehakt werden - die Zeile gibt es nur, wenn sie früher entstand.
        s.Db.GroupTrainingAttendances.Add(new GroupTrainingAttendance { GroupTrainingSessionId = zuAlt.Id, UserId = s.Anna });
        await s.Db.SaveChangesAsync();

        var offene = (await s.Dienst.GetOpenAsync(s.Anna)).Value!;

        Assert.Equal(2, offene.Count);
        Assert.Equal(alt.Id, s.Db.GroupTrainingAttendances.Single(a => a.Id == offene[0].Id).GroupTrainingSessionId);
        var neuester = offene[1];
        Assert.Equal("Dienstagsgruppe", neuester.GroupName);
        Assert.Equal(90, neuester.DurationMinutes);
        Assert.Equal("Wald", neuester.Location);
        Assert.Equal(["Leinenführigkeit", "Spielen zum Abschluss"], neuester.Items);

        var bea = (await s.Dienst.GetOpenAsync(s.Bea)).Value!;
        Assert.Single(bea);
        Assert.Empty((await s.Dienst.GetOpenAsync(s.Trainerin)).Value!);

        await s.Dienst.DismissAsync(s.Anna, neuester.Id);
        Assert.Single((await s.Dienst.GetOpenAsync(s.Anna)).Value!);
    }

    [Fact]
    public async Task Offene_AbgesagterOderGeloeschterTerminUndAustritt_ErscheinenNicht()
    {
        var s = await AufbauenAsync();
        var abgesagt = await TerminAsync(s, VorStunden(3));
        var geloescht = await TerminAsync(s, VorStunden(4));
        var ausgetreten = await TerminAsync(s, VorStunden(5));
        foreach (var t in new[] { abgesagt, geloescht, ausgetreten })
            await s.Dienst.SetAsync(s.Trainerin, t.Id, [s.Anna]);
        Assert.Equal(3, (await s.Dienst.GetOpenAsync(s.Anna)).Value!.Count);

        s.Db.GroupTrainingSessions.Single(t => t.Id == abgesagt.Id).Status = GroupTrainingSessionStatus.Cancelled;
        s.Db.GroupTrainingSessions.Single(t => t.Id == geloescht.Id).DeletedAt = DateTimeOffset.UtcNow;
        await s.Db.SaveChangesAsync();
        Assert.Single((await s.Dienst.GetOpenAsync(s.Anna)).Value!);

        s.Db.GroupMembers.Single(m => m.UserId == s.Anna).Status = GroupMemberStatus.Pending;
        await s.Db.SaveChangesAsync();
        Assert.Empty((await s.Dienst.GetOpenAsync(s.Anna)).Value!);
    }

    // ---- Übernahme ----

    [Fact]
    public async Task Uebernahme_LegtDenTagebucheintragMitDenFeldernDesTerminsAn()
    {
        var s = await AufbauenAsync();
        var beginn = VorStunden(2);
        var termin = await TerminAsync(s, beginn);
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;

        var ergebnis = await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 5, true));

        Assert.True(ergebnis.Succeeded, string.Join(", ", ergebnis.Errors));
        var training = await s.Db.TrainingSessions.Include(t => t.Exercises).SingleAsync();
        Assert.Equal(s.Anna, training.UserId);
        Assert.Equal(s.AnnasHund, training.DogId);
        Assert.Equal(Vereinszeit.Tag(beginn), training.Date);
        Assert.Equal(TimeOnly.FromDateTime(Vereinszeit.Lokal(beginn)), training.StartTime);
        Assert.Equal(90, training.DurationMinutes);
        Assert.Equal("Wald", training.LocationName);
        Assert.Equal("Gruppentraining Dienstagsgruppe", training.Notes);
        Assert.Equal(["Leinenführigkeit", "Spielen zum Abschluss"], training.Exercises.Select(e => e.FreeTextLabel).OrderBy(n => n == "Spielen zum Abschluss"));
        Assert.All(training.Exercises, e =>
        {
            Assert.Null(e.ExerciseId);
            Assert.Equal(5, e.Rating);
            Assert.True(e.Success);
        });
        var zeile = s.Db.GroupTrainingAttendances.Single();
        Assert.Equal(training.Id, zeile.TrainingSessionId);
        Assert.NotNull(zeile.DecidedAt);
        Assert.Empty((await s.Dienst.GetOpenAsync(s.Anna)).Value!);
    }

    [Fact]
    public async Task Uebernahme_OhneInhaltKeineUebungen_LangeDauerUndNamenWerdenBegrenzt()
    {
        var s = await AufbauenAsync();
        var beginn = VorStunden(2); // für beide Termine: Zwischen "vor 2" und "vor 3 Stunden" kann Mitternacht liegen
        var termin = await TerminAsync(s, beginn, dauer: 5000);
        s.Db.GroupTrainingSessionItems.RemoveRange(s.Db.GroupTrainingSessionItems);
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = termin.Id, FreeText = new string('x', 400) });
        await s.Db.SaveChangesAsync();
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;

        Assert.True((await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 2, false))).Succeeded);

        var training = await s.Db.TrainingSessions.Include(t => t.Exercises).SingleAsync();
        Assert.Equal(TrainingService.MaxDauerMinuten, training.DurationMinutes);
        Assert.Equal(Textlaengen.EigeneUebung, training.Exercises.Single().FreeTextLabel!.Length);
        Assert.False(training.Exercises.Single().Success);

        var leer = await TerminAsync(s, beginn);
        s.Db.GroupTrainingSessionItems.RemoveRange(s.Db.GroupTrainingSessionItems.Where(i => i.GroupTrainingSessionId == leer.Id));
        await s.Db.SaveChangesAsync();
        await s.Dienst.SetAsync(s.Trainerin, leer.Id, [s.Anna]);
        var leerId = s.Db.GroupTrainingAttendances.Single(a => a.GroupTrainingSessionId == leer.Id).Id;
        Assert.True((await s.Dienst.TakeIntoDiaryAsync(s.Anna, leerId, new(s.AnnasHund, 4, true))).Succeeded);
        // Derselbe Tag und Hund: Der Eintrag ohne Inhalt wird zusammengeführt und bringt keine Übung mit.
        var tag = await s.Db.TrainingSessions.Include(t => t.Exercises).SingleAsync();
        Assert.Single(tag.Exercises);
    }

    [Fact]
    public async Task Uebernahme_ZweiterAufrufIstEinFehler_UndLegtNichtNochEinTrainingAn()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;
        await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 4, true));

        var zweite = await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 4, true));

        Assert.False(zweite.Succeeded);
        Assert.False(zweite.IsNotFound);
        Assert.Contains("übernommen", zweite.Errors[0]);
        Assert.Equal(2, (await s.Db.TrainingSessions.Include(t => t.Exercises).SingleAsync()).Exercises.Count);
    }

    [Fact]
    public async Task Uebernahme_FremderHundArchivierterHundUndFremderVorschlag_Scheitern()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Bea]);
        var annas = s.Db.GroupTrainingAttendances.Single(a => a.UserId == s.Anna).Id;
        var beas = s.Db.GroupTrainingAttendances.Single(a => a.UserId == s.Bea).Id;

        // Annas Hund gehört Bea nicht; Annas Vorschlag gehört Bea nicht.
        Assert.False((await s.Dienst.TakeIntoDiaryAsync(s.Bea, beas, new(s.AnnasHund, 4, true))).Succeeded);
        Assert.True((await s.Dienst.TakeIntoDiaryAsync(s.Bea, annas, new(s.AnnasHund, 4, true))).IsNotFound);
        Assert.True((await s.Dienst.DismissAsync(s.Bea, annas)).IsNotFound);

        s.Db.Dogs.Single(d => d.Id == s.AnnasHund).ArchivedAt = DateTimeOffset.UtcNow;
        await s.Db.SaveChangesAsync();
        Assert.False((await s.Dienst.TakeIntoDiaryAsync(s.Anna, annas, new(s.AnnasHund, 4, true))).Succeeded);

        Assert.Empty(s.Db.TrainingSessions);
        Assert.All(s.Db.GroupTrainingAttendances, a => Assert.Null(a.DecidedAt));
    }

    [Fact]
    public async Task Uebernahme_BewertungAusserhalbEinsBisFuenfWirdAbgelehnt()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;

        Assert.False((await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 9, true))).Succeeded);
        Assert.Null(s.Db.GroupTrainingAttendances.Single().DecidedAt);
    }

    [Fact]
    public async Task Verwerfen_SchliesstDenVorschlag_OhneTagebucheintrag()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna]);
        var id = s.Db.GroupTrainingAttendances.Single().Id;

        Assert.True((await s.Dienst.DismissAsync(s.Anna, id)).Succeeded);

        Assert.NotNull(s.Db.GroupTrainingAttendances.Single().DecidedAt);
        Assert.Null(s.Db.GroupTrainingAttendances.Single().TrainingSessionId);
        Assert.Empty(s.Db.TrainingSessions);
        Assert.False((await s.Dienst.DismissAsync(s.Anna, id)).Succeeded);
        Assert.False((await s.Dienst.TakeIntoDiaryAsync(s.Anna, id, new(s.AnnasHund, 4, true))).Succeeded);
    }

    // ---- Terminübersicht der Trainer:innen ----

    [Fact]
    public async Task Terminliste_ZeigtDieAnzahlNurDerTrainerinImZeitfensterUndNurMitSchalter()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        var spaeter = await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(3));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Bea]);
        var an = new GroupTrainingScheduleService(s.Db, s.Lookup, s.Meldungen, new Vorschau(true));
        var aus = new GroupTrainingScheduleService(s.Db, s.Lookup, s.Meldungen, new Vorschau(false));
        var von = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-2));

        var trainerin = (await an.GetClubScheduleAsync(s.Trainerin, s.Verein.Id, von, null, null, null, false)).Value!;
        Assert.Equal(2, trainerin.Single(t => t.Id == termin.Id).PresentCount);
        Assert.Null(trainerin.Single(t => t.Id == spaeter.Id).PresentCount);

        var mitglied = (await an.GetMemberScheduleAsync(s.Anna, von)).Value!;
        Assert.All(mitglied, t => Assert.Null(t.PresentCount));

        var ohneSchalter = (await aus.GetClubScheduleAsync(s.Trainerin, s.Verein.Id, von, null, null, null, false)).Value!;
        Assert.All(ohneSchalter, t => Assert.Null(t.PresentCount));
    }

    // ---- Schalter ----

    [Fact]
    public void Controller_TraegtDenVorschauSchalter()
    {
        Assert.NotEmpty(typeof(GroupTrainingAttendanceController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    // ---- Datenexport und Kontolöschung ----

    [Fact]
    public async Task Export_EnthaeltEigeneAnwesenheiten_MitUebernommenJaNein()
    {
        var s = await AufbauenAsync();
        var erster = await TerminAsync(s, VorStunden(2));
        var zweiter = await TerminAsync(s, VorStunden(30));
        await s.Dienst.SetAsync(s.Trainerin, erster.Id, [s.Anna, s.Bea]);
        await s.Dienst.SetAsync(s.Trainerin, zweiter.Id, [s.Anna]);
        var uebernommen = s.Db.GroupTrainingAttendances.Single(a => a.UserId == s.Anna && a.GroupTrainingSessionId == erster.Id).Id;
        await s.Dienst.TakeIntoDiaryAsync(s.Anna, uebernommen, new(s.AnnasHund, 4, true));

        var export = (await new AccountDataService(s.Db, s.Lookup, s.Meldungen).ExportAsync(s.Anna)).Value!;

        Assert.Equal(2, export.Gruppenanwesenheit!.Count);
        Assert.True(export.Gruppenanwesenheit[0].Uebernommen);
        Assert.False(export.Gruppenanwesenheit[1].Uebernommen);
        Assert.All(export.Gruppenanwesenheit, a => Assert.Equal("Dienstagsgruppe", a.Gruppe));
    }

    [Fact]
    public async Task Kontoloeschung_EntferntEigeneZeilen_UndLeertMarkiertVon()
    {
        var s = await AufbauenAsync();
        var termin = await TerminAsync(s, VorStunden(2));
        await s.Dienst.SetAsync(s.Trainerin, termin.Id, [s.Anna, s.Bea]);
        var konto = new AccountDataService(s.Db, s.Lookup, s.Meldungen);

        Assert.True((await konto.PurgeAsync(s.Anna)).Succeeded);
        var uebrig = await s.Db.GroupTrainingAttendances.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(s.Bea, Assert.Single(uebrig).UserId);
        Assert.Equal(s.Trainerin, uebrig[0].MarkedByUserId);

        Assert.True((await konto.PurgeAsync(s.Trainerin)).Succeeded);
        var danach = await s.Db.GroupTrainingAttendances.IgnoreQueryFilters().SingleAsync();
        Assert.Equal(s.Bea, danach.UserId);
        Assert.Null(danach.MarkedByUserId);
    }
}
