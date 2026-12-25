using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Serie als Ganzes, Abwechslung im Mix-Generator und Gruppenplan (Vereinsleben VL6, hinter dem Vorschau-Schalter;
/// die Abwechslung im Generator gilt auch ohne ihn).
/// </summary>
public class GroupTrainingSerieTests
{
    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required FakeNotificationService Meldungen { get; init; }
        public required GroupTrainingScheduleService Termine { get; init; }
        public required GroupTrainingPlanService Plan { get; init; }
        public required Club Verein { get; init; }
        public required Group Gruppe { get; init; }
        public required Guid Verwaltung { get; init; }
        public required Guid Anna { get; init; }
        public required Guid Bea { get; init; }
        public required Guid Fremde { get; init; }
        public List<Guid> Empfaenger => Meldungen.Created.Select(c => c.UserId).ToList();
    }

    /// <summary>Verwaltung leitet die Gruppe; Anna und Bea sind aktive Mitglieder; Fremde verwaltet einen anderen Verein.</summary>
    private static async Task<Szene> AufbauenAsync(bool schalter)
    {
        var db = InMemoryDbContext.Create();
        var meldungen = new FakeNotificationService();
        var vorschau = new Vorschau(schalter);
        var verein = new Club { Name = "Verein" };
        var anderer = new Club { Name = "Anderer" };
        db.Clubs.AddRange(verein, anderer);
        var verwaltung = Guid.NewGuid();
        var fremde = Guid.NewGuid();
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        db.ClubTrainers.Add(new ClubTrainer { ClubId = anderer.Id, UserId = fremde, Role = ClubRole.Verwaltung });
        var gruppe = new Group { Name = "Dienstagsgruppe", TrainerId = verwaltung, ClubId = verein.Id };
        db.Groups.Add(gruppe);
        var anna = Guid.NewGuid();
        var bea = Guid.NewGuid();
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = anna, Status = GroupMemberStatus.Active });
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = bea, Status = GroupMemberStatus.Active });
        // Vereinsmitglieder: Nur sie bekommen den Link in den Vereinskalender.
        foreach (var id in new[] { anna, bea })
            db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
        await db.SaveChangesAsync();
        return new Szene
        {
            Db = db, Meldungen = meldungen, Verein = verein, Gruppe = gruppe, Verwaltung = verwaltung, Anna = anna, Bea = bea, Fremde = fremde,
            Termine = new GroupTrainingScheduleService(db, new FakeUserLookupService(), meldungen, vorschau),
            Plan = new GroupTrainingPlanService(db, vorschau),
        };
    }

    private static DateTimeOffset InTagen(int tage, int stunde = 18) =>
        Vereinszeit.TagesBeginn(Vereinszeit.Heute().AddDays(tage)).AddHours(stunde);

    private static GenerateSeriesRequest SerieAus(Szene s, params DateTimeOffset[] starts) =>
        new(s.Gruppe.Id, GroupTrainingCategory.Basis, starts, 60, "Platz", [], []);

    /// <summary>Eine Serie mit vier wöchentlichen Terminen ab morgen; Hinweise des Anlegens verworfen.</summary>
    private static async Task<List<GroupTrainingSessionDto>> SerieAnlegenAsync(Szene s, int termine = 4)
    {
        var starts = Enumerable.Range(0, termine).Select(i => InTagen(1 + 7 * i)).ToArray();
        var liste = (await s.Termine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id, SerieAus(s, starts))).Value!.ToList();
        s.Meldungen.Created.Clear();
        return liste;
    }

    private static async Task<List<GroupTrainingSession>> LadeAsync(Szene s, Guid serie) =>
        await s.Db.GroupTrainingSessions.AsNoTracking().Where(x => x.SeriesId == serie).OrderBy(x => x.StartsAt).ToListAsync();

    // ---- Teil 1: Serie als Ganzes ----

    [Fact]
    public async Task Serie_ErzeugenVergibtEineGemeinsameId_EinzeltermineKeine()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s);
        var einzel = (await s.Termine.CreateSessionAsync(s.Verwaltung, s.Verein.Id,
            new CreateSessionRequest(s.Gruppe.Id, GroupTrainingCategory.Basis, InTagen(3), 60, null, null, [], []))).Value!;

        Assert.NotNull(liste[0].SeriesId);
        Assert.All(liste, t => Assert.Equal(liste[0].SeriesId, t.SeriesId));
        Assert.Equal([3, 2, 1, 0], liste.Select(t => t.SeriesFollowingCount));
        Assert.Null(einzel.SeriesId);
        Assert.Equal(0, einzel.SeriesFollowingCount);
    }

    [Fact]
    public async Task Serie_SchalterAus_DtoOhneSerienangaben()
    {
        var s = await AufbauenAsync(false);
        var liste = (await s.Termine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id, SerieAus(s, InTagen(1), InTagen(8)))).Value!;

        Assert.All(liste, t => { Assert.Null(t.SeriesId); Assert.Equal(0, t.SeriesFollowingCount); });
        // Die Id wird trotzdem vergeben - sie ist die Grundlage, falls der Schalter später an ist.
        Assert.All(await s.Db.GroupTrainingSessions.ToListAsync(), t => Assert.NotNull(t.SeriesId));
    }

    [Fact]
    public async Task SerieAendern_NurGeplanteAbBeginn_GleichesDatumNeueUhrzeit()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s);
        var serie = liste[0].SeriesId!.Value;
        // Der dritte Termin ist abgesagt: bleibt unberührt.
        (await s.Db.GroupTrainingSessions.FirstAsync(x => x.Id == liste[2].Id)).Status = GroupTrainingSessionStatus.Cancelled;
        await s.Db.SaveChangesAsync();

        var ergebnis = await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, new UpdateSeriesRequest(liste[1].Id, StartTime: "18:30"));

        Assert.True(ergebnis.Succeeded);
        var db = await LadeAsync(s, serie);
        Assert.Equal(liste[0].StartsAt, db[0].StartsAt);
        Assert.Equal(Vereinszeit.Zeitpunkt(Vereinszeit.Tag(liste[1].StartsAt), new TimeOnly(18, 30)), db[1].StartsAt);
        Assert.Equal(liste[2].StartsAt, db[2].StartsAt);
        Assert.Equal(Vereinszeit.Zeitpunkt(Vereinszeit.Tag(liste[3].StartsAt), new TimeOnly(18, 30)), db[3].StartsAt);
    }

    [Fact]
    public async Task SerieAendern_UhrzeitBleibtUeberDieZeitumstellungDieselbeWanduhr()
    {
        var s = await AufbauenAsync(true);
        // Zwei Termine beiderseits der nächsten Zeitumstellung (der UTC-Abstand ändert sich, die Wanduhr nicht).
        var tag = Vereinszeit.Heute().AddDays(3);
        while (Vereinszeit.Zone.GetUtcOffset(Vereinszeit.Zeitpunkt(tag, new TimeOnly(12, 0))) == Vereinszeit.Zone.GetUtcOffset(Vereinszeit.Zeitpunkt(tag.AddDays(7), new TimeOnly(12, 0))))
            tag = tag.AddDays(1);
        var liste = (await s.Termine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id,
            SerieAus(s, Vereinszeit.Zeitpunkt(tag, new TimeOnly(18, 0)), Vereinszeit.Zeitpunkt(tag.AddDays(7), new TimeOnly(18, 0))))).Value!;

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, liste[0].SeriesId!.Value, new UpdateSeriesRequest(liste[0].Id, StartTime: "18:30"));

        var db = await LadeAsync(s, liste[0].SeriesId!.Value);
        Assert.Equal(new TimeOnly(18, 30), TimeOnly.FromDateTime(Vereinszeit.Lokal(db[0].StartsAt)));
        Assert.Equal(new TimeOnly(18, 30), TimeOnly.FromDateTime(Vereinszeit.Lokal(db[1].StartsAt)));
        Assert.NotEqual(db[0].StartsAt.TimeOfDay, db[1].StartsAt.TimeOfDay);
    }

    [Fact]
    public async Task SerieAendern_OrtLeerEntfernt_NichtGesendetLaesstUnveraendert()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s, 2);
        var serie = liste[0].SeriesId!.Value;

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, new UpdateSeriesRequest(liste[0].Id, DurationMinutes: 90));
        Assert.All(await LadeAsync(s, serie), t => { Assert.Equal("Platz", t.Location); Assert.Equal(90, t.DurationMinutes); });

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, new UpdateSeriesRequest(liste[1].Id, Location: "  "));
        var db = await LadeAsync(s, serie);
        Assert.Equal("Platz", db[0].Location);
        Assert.Null(db[1].Location);
    }

    [Fact]
    public async Task SerieAendern_InhaltTrainerUndZusagenBleiben()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s, 2);
        var ex = new GroupTrainingExercise { ClubId = s.Verein.Id, Title = "LF", Category = GroupTrainingCategory.Basis };
        s.Db.GroupTrainingExercises.Add(ex);
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = liste[1].Id, GroupTrainingExerciseId = ex.Id });
        s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = liste[1].Id, UserId = s.Anna, IsAttending = true });
        await s.Db.SaveChangesAsync();

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, liste[0].SeriesId!.Value, new UpdateSeriesRequest(liste[0].Id, StartTime: "19:00"));

        Assert.Single(await s.Db.GroupTrainingSessionItems.Where(i => i.GroupTrainingSessionId == liste[1].Id).ToListAsync());
        Assert.True((await s.Db.GroupTrainingSessionResponses.SingleAsync()).IsAttending);
    }

    [Fact]
    public async Task SerieAendern_EinHinweisJeMitgliedMitAnzahl_KeineEinzelHinweise()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s);

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, liste[0].SeriesId!.Value, new UpdateSeriesRequest(liste[1].Id, StartTime: "19:15", Location: "Wald"));

        Assert.Equal(2, s.Meldungen.Created.Count);
        Assert.Equivalent(new[] { s.Anna, s.Bea }, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Dienstagsgruppe: 3 Termine ab ", c.Message);
            Assert.EndsWith(" jetzt um 19:15.", c.Message);
            Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", c.LinkPath);
        });
    }

    [Fact]
    public async Task SerieAendern_NurOrt_UndOrtEntfernt_HabenEigeneTexte()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s, 3);
        var serie = liste[0].SeriesId!.Value;

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, new UpdateSeriesRequest(liste[0].Id, Location: "Wald"));
        Assert.All(s.Meldungen.Created, c => Assert.EndsWith(" an neuem Ort: Wald.", c.Message));

        s.Meldungen.Created.Clear();
        await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, new UpdateSeriesRequest(liste[0].Id, Location: ""));
        Assert.Equal(2, s.Meldungen.Created.Count);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Dienstagsgruppe: ab ", c.Message);
            Assert.EndsWith(" ist für 3 Termine kein Ort mehr eingetragen.", c.Message);
        });
    }

    [Fact]
    public async Task SerieAendern_NurDauer_KeinHinweis()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s);

        await s.Termine.UpdateSeriesAsync(s.Verwaltung, liste[0].SeriesId!.Value, new UpdateSeriesRequest(liste[0].Id, DurationMinutes: 45));

        Assert.Empty(s.Meldungen.Created);
        Assert.All(await LadeAsync(s, liste[0].SeriesId!.Value), t => Assert.Equal(45, t.DurationMinutes));
    }

    [Fact]
    public async Task SerieAendern_OhneRecht_FremdeSerie_FalscherStartterminUndSchalterAus_SindNotFound()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s, 2);
        var serie = liste[0].SeriesId!.Value;
        var anfrage = new UpdateSeriesRequest(liste[0].Id, StartTime: "19:00");

        Assert.True((await s.Termine.UpdateSeriesAsync(s.Anna, serie, anfrage)).IsNotFound);
        Assert.True((await s.Termine.UpdateSeriesAsync(s.Fremde, serie, anfrage)).IsNotFound);
        Assert.True((await s.Termine.UpdateSeriesAsync(s.Verwaltung, Guid.NewGuid(), anfrage)).IsNotFound);
        Assert.True((await s.Termine.UpdateSeriesAsync(s.Verwaltung, serie, anfrage with { FromSessionId = Guid.NewGuid() })).IsNotFound);
        Assert.True((await s.Termine.CancelSeriesAsync(s.Anna, serie, new CancelSeriesRequest(liste[0].Id))).IsNotFound);
        Assert.Equal(liste.Select(t => t.StartsAt), (await LadeAsync(s, serie)).Select(t => t.StartsAt));

        var aus = await AufbauenAsync(false);
        var l2 = (await aus.Termine.GenerateSeriesAsync(aus.Verwaltung, aus.Verein.Id, SerieAus(aus, InTagen(1), InTagen(8)))).Value!;
        var serie2 = (await aus.Db.GroupTrainingSessions.FirstAsync(x => x.Id == l2[0].Id)).SeriesId!.Value;
        Assert.True((await aus.Termine.UpdateSeriesAsync(aus.Verwaltung, serie2, new UpdateSeriesRequest(l2[0].Id, StartTime: "19:00"))).IsNotFound);
        Assert.True((await aus.Termine.CancelSeriesAsync(aus.Verwaltung, serie2, new CancelSeriesRequest(l2[0].Id))).IsNotFound);
    }

    [Fact]
    public async Task SerieAendern_UngueltigeUhrzeit_IstEinFehler()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s, 2);
        var ergebnis = await s.Termine.UpdateSeriesAsync(s.Verwaltung, liste[0].SeriesId!.Value, new UpdateSeriesRequest(liste[0].Id, StartTime: "25:99"));
        Assert.False(ergebnis.Succeeded);
        Assert.False(ergebnis.IsNotFound);
    }

    [Fact]
    public async Task SerieAbsagen_AbTermin_NurGeplante_EinHinweisOhneKomplettAbgesagte()
    {
        var s = await AufbauenAsync(true);
        var liste = await SerieAnlegenAsync(s);
        var serie = liste[0].SeriesId!.Value;
        // Anna hat die drei betroffenen Termine alle abgesagt, Bea nur einen.
        foreach (var t in liste.Skip(1))
            s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = t.Id, UserId = s.Anna, IsAttending = false });
        s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = liste[1].Id, UserId = s.Bea, IsAttending = false });
        await s.Db.SaveChangesAsync();

        var ergebnis = await s.Termine.CancelSeriesAsync(s.Verwaltung, serie, new CancelSeriesRequest(liste[1].Id));

        Assert.True(ergebnis.Succeeded);
        Assert.Equal([GroupTrainingSessionStatus.Planned, GroupTrainingSessionStatus.Cancelled, GroupTrainingSessionStatus.Cancelled, GroupTrainingSessionStatus.Cancelled],
            (await LadeAsync(s, serie)).Select(t => t.Status));
        var hinweis = Assert.Single(s.Meldungen.Created);
        Assert.Equal(s.Bea, hinweis.UserId);
        Assert.StartsWith("Dienstagsgruppe: 3 Termine ab ", hinweis.Message);
        Assert.EndsWith(" fallen aus.", hinweis.Message);
        Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", hinweis.LinkPath);
    }

    // ---- Teil 2.1: Abwechslung ----

    private static List<GroupTrainingExercise> Pool(params (string Fokus, string Titel)[] e) =>
        e.Select(x => new GroupTrainingExercise { ClubId = Guid.NewGuid(), Title = x.Titel, Focus = x.Fokus, Category = GroupTrainingCategory.Puppy }).ToList();

    [Fact]
    public void Generator_BevorzugtNichtKuerzlichGenutzte_ProSlot()
    {
        var pool = Pool(("Ankommen", "A1"), ("Ankommen", "A2"), ("Entspannung", "E1"), ("Entspannung", "E2"), ("Spielen", "S1"), ("Spielen", "S2"));
        var kuerzlich = pool.Where(e => e.Title.EndsWith('1')).Select(e => e.Id).ToHashSet();

        for (var seed = 0; seed < 25; seed++)
        {
            var gewaehlt = GroupTrainingMixGenerator.Generate(GroupTrainingCategory.Puppy, pool, new Random(seed), kuerzlich);
            Assert.Equal(["A2", "E2", "S2"], gewaehlt.Select(e => e.Title));
        }
    }

    [Fact]
    public void Generator_FaelltAufKuerzlichGenutzteZurueck_UndBleibtOhneMengeWieBisher()
    {
        var pool = Pool(("Ankommen", "A1"), ("Entspannung", "E1"), ("Spielen", "S1"));
        var alle = pool.Select(e => e.Id).ToHashSet();

        var mit = GroupTrainingMixGenerator.Generate(GroupTrainingCategory.Puppy, pool, new Random(3), alle);
        Assert.Equal(["A1", "E1", "S1"], mit.Select(e => e.Title));

        var grosser = Pool(("Ankommen", "A1"), ("Ankommen", "A2"), ("Ankommen", "A3"), ("Entspannung", "E1"), ("Entspannung", "E2"), ("Spielen", "S1"));
        Assert.Equal(
            GroupTrainingMixGenerator.Generate(GroupTrainingCategory.Puppy, grosser, new Random(7)).Select(e => e.Title),
            GroupTrainingMixGenerator.Generate(GroupTrainingCategory.Puppy, grosser, new Random(7), new HashSet<Guid>()).Select(e => e.Title));
    }

    [Fact]
    public async Task SerieMitMix_JederTerminBekommtAndereBausteine()
    {
        var s = await AufbauenAsync(true);
        var b = GroupTrainingCategory.Basis;
        foreach (var n in Enumerable.Range(1, 4)) s.Db.GroupTrainingExercises.Add(new GroupTrainingExercise { ClubId = s.Verein.Id, Category = b, Title = $"LF{n}", Focus = "Leinenführigkeit" });
        foreach (var n in Enumerable.Range(1, 6)) s.Db.GroupTrainingExercises.Add(new GroupTrainingExercise { ClubId = s.Verein.Id, Category = b, Title = $"AB{n}", Focus = "Ablenkung" });
        await s.Db.SaveChangesAsync();

        var liste = (await s.Termine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id,
            new GenerateSeriesRequest(s.Gruppe.Id, b, [InTagen(1), InTagen(8)], 60, null, [], [], AutoGenerateContent: true))).Value!;

        var erster = liste[0].Items.Select(i => i.ExerciseId).ToList();
        var zweiter = liste[1].Items.Select(i => i.ExerciseId).ToList();
        Assert.Equal(4, erster.Count);
        Assert.Empty(erster.Intersect(zweiter));
    }

    [Fact]
    public async Task GenerateContent_MitGruppe_MeidetWasDieGruppeZuletztGeuebtHat_UndOhneRechtNicht()
    {
        var s = await AufbauenAsync(false);
        var p = GroupTrainingCategory.Puppy;
        var a1 = new GroupTrainingExercise { ClubId = s.Verein.Id, Category = p, Title = "A1", Focus = "Ankommen" };
        var a2 = new GroupTrainingExercise { ClubId = s.Verein.Id, Category = p, Title = "A2", Focus = "Ankommen" };
        s.Db.GroupTrainingExercises.AddRange(a1, a2);
        var gestern = new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, Category = p, StartsAt = DateTimeOffset.UtcNow.AddDays(-7) };
        s.Db.GroupTrainingSessions.Add(gestern);
        s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = gestern.Id, GroupTrainingExerciseId = a1.Id });
        await s.Db.SaveChangesAsync();

        for (var i = 0; i < 15; i++)
        {
            var mitGruppe = await s.Termine.GenerateContentAsync(s.Verwaltung, s.Verein.Id, p, groupId: s.Gruppe.Id);
            Assert.Equal("A2", mitGruppe.Value!.Single(e => e.Focus == "Ankommen").Title);
        }
        // Wer die Gruppe nicht planen darf, bekommt den Entwurf ohne Abwechslung (kein Blick in den Gruppenverlauf).
        var ohneRecht = new HashSet<string>();
        for (var i = 0; i < 40; i++)
            ohneRecht.Add((await s.Termine.GenerateContentAsync(s.Anna, s.Verein.Id, p, groupId: s.Gruppe.Id)).Value?.FirstOrDefault()?.Title ?? "-");
        Assert.Equal(["-"], ohneRecht);
    }

    // ---- Teil 2.2: Gruppenplan ----

    private static DateOnly MontagDieserWoche()
    {
        var heute = Vereinszeit.Heute();
        return heute.AddDays(-(((int)heute.DayOfWeek + 6) % 7));
    }

    private static async Task<GroupTrainingSession> TerminAsync(Szene s, DateTimeOffset beginn, GroupTrainingCategory kat = GroupTrainingCategory.Basis,
        GroupTrainingSessionStatus status = GroupTrainingSessionStatus.Planned, params GroupTrainingExercise[] bausteine)
    {
        var t = new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, Category = kat, StartsAt = beginn, Status = status };
        s.Db.GroupTrainingSessions.Add(t);
        var pos = 0;
        foreach (var e in bausteine)
            s.Db.GroupTrainingSessionItems.Add(new GroupTrainingSessionItem { GroupTrainingSessionId = t.Id, GroupTrainingExerciseId = e.Id, SortOrder = pos++ });
        await s.Db.SaveChangesAsync();
        return t;
    }

    private static GroupTrainingExercise Baustein(Szene s, string titel, string? fokus, GroupTrainingCategory kat = GroupTrainingCategory.Basis)
    {
        var e = new GroupTrainingExercise { ClubId = s.Verein.Id, Category = kat, Title = titel, Focus = fokus };
        s.Db.GroupTrainingExercises.Add(e);
        return e;
    }

    [Fact]
    public async Task Gruppenplan_NeunWochenMitWochengrenzenInVereinszeit()
    {
        var s = await AufbauenAsync(true);
        var montag = MontagDieserWoche();
        var sonntagSpaet = await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(-1), new TimeOnly(23, 30)));
        var montagFrueh = await TerminAsync(s, Vereinszeit.Zeitpunkt(montag, new TimeOnly(0, 30)));
        var zuWeit = await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(7 * 5), new TimeOnly(10, 0)));
        var zuAlt = await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(-7 * 4 - 1), new TimeOnly(10, 0)));

        var plan = (await s.Plan.GetAsync(s.Verwaltung, s.Gruppe.Id)).Value!;

        Assert.Equal(9, plan.Weeks.Count);
        Assert.Equal(montag.AddDays(-28), plan.Weeks[0].Monday);
        Assert.Equal(montag, plan.Weeks[4].Monday);
        Assert.Equal([4], plan.Weeks.Select((w, i) => w.Current ? i : -1).Where(i => i >= 0));
        Assert.Equal(sonntagSpaet.Id, Assert.Single(plan.Weeks[3].Sessions).Id);
        Assert.Equal(montagFrueh.Id, Assert.Single(plan.Weeks[4].Sessions).Id);
        var alle = plan.Weeks.SelectMany(w => w.Sessions).Select(x => x.Id).ToList();
        Assert.DoesNotContain(zuWeit.Id, alle);
        Assert.DoesNotContain(zuAlt.Id, alle);
    }

    [Fact]
    public async Task Gruppenplan_FokusZaehlungNurVierVergangeneWochen_OhneAbgesagte()
    {
        var s = await AufbauenAsync(true);
        var montag = MontagDieserWoche();
        var lf = Baustein(s, "LF", "Leinenführigkeit");
        var ab = Baustein(s, "AB", "ablenkung");
        var ab2 = Baustein(s, "AB2", "Ablenkung");
        var ohne = Baustein(s, "Ohne", null);
        await s.Db.SaveChangesAsync();
        await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(-20), new TimeOnly(18, 0)), bausteine: [lf, ab, ohne]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(-13), new TimeOnly(18, 0)), bausteine: [lf, ab2]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(-6), new TimeOnly(18, 0)), status: GroupTrainingSessionStatus.Cancelled, bausteine: [lf, lf]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(montag.AddDays(2), new TimeOnly(18, 0)), bausteine: [lf]);

        var plan = (await s.Plan.GetAsync(s.Verwaltung, s.Gruppe.Id)).Value!;

        // Schreibweisen zählen zusammen; Reihenfolge: häufigste zuerst, bei Gleichstand alphabetisch.
        Assert.Equal([2, 2], plan.FocusCounts.Select(f => f.Count));
        Assert.Equal(["ablenkung", "leinenführigkeit"], plan.FocusCounts.Select(f => f.Focus.ToLowerInvariant()));
        var abgesagt = plan.Weeks[3].Sessions.Single();
        Assert.Equal(GroupTrainingSessionStatus.Cancelled, abgesagt.Status);
        Assert.Equal(["LF", "LF"], abgesagt.Items.Select(i => i.Name));
    }

    [Fact]
    public async Task Gruppenplan_LangeNichtDran_NieGenutztZuerst_DannAmAeltesten_NurKategorieUndNichtRecent()
    {
        var s = await AufbauenAsync(true);
        var jetzt = Vereinszeit.Heute();
        var nie = Baustein(s, "B-nie", "X");
        var alt = Baustein(s, "C-alt", "X");
        var aelter = Baustein(s, "D-aelter", "X");
        var neu = Baustein(s, "E-neu", "X");
        var zukunft = Baustein(s, "F-bald", "X");
        var andere = Baustein(s, "G-welpen", "X", GroupTrainingCategory.Puppy);
        await s.Db.SaveChangesAsync();
        await TerminAsync(s, Vereinszeit.Zeitpunkt(jetzt.AddDays(-50), new TimeOnly(18, 0)), bausteine: [alt]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(jetzt.AddDays(-90), new TimeOnly(18, 0)), bausteine: [aelter]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(jetzt.AddDays(-10), new TimeOnly(18, 0)), bausteine: [neu]);
        await TerminAsync(s, Vereinszeit.Zeitpunkt(jetzt.AddDays(5), new TimeOnly(18, 0)), bausteine: [zukunft]);

        var plan = (await s.Plan.GetAsync(s.Verwaltung, s.Gruppe.Id)).Value!;

        Assert.Equal(["B-nie", "D-aelter", "C-alt"], plan.LongAgo.Select(l => l.Title));
        Assert.Null(plan.LongAgo[0].LastUsed);
        Assert.Equal(jetzt.AddDays(-90), plan.LongAgo[1].LastUsed);
        Assert.DoesNotContain(plan.LongAgo, l => l.ExerciseId == andere.Id);
    }

    [Fact]
    public async Task Gruppenplan_LangeNichtDran_HoechstensZehn()
    {
        var s = await AufbauenAsync(true);
        foreach (var n in Enumerable.Range(10, 14)) Baustein(s, $"B{n}", null);
        await s.Db.SaveChangesAsync();
        await TerminAsync(s, DateTimeOffset.UtcNow.AddDays(-100));

        Assert.Equal(10, (await s.Plan.GetAsync(s.Verwaltung, s.Gruppe.Id)).Value!.LongAgo.Count);
    }

    [Fact]
    public async Task Gruppenplan_NurFuerWerDieGruppePlanenDarf_UndNurMitSchalter()
    {
        var s = await AufbauenAsync(true);
        Assert.True((await s.Plan.GetAsync(s.Verwaltung, s.Gruppe.Id)).Succeeded);
        Assert.True((await s.Plan.GetAsync(s.Anna, s.Gruppe.Id)).IsNotFound);
        Assert.True((await s.Plan.GetAsync(s.Fremde, s.Gruppe.Id)).IsNotFound);
        Assert.True((await s.Plan.GetAsync(s.Verwaltung, Guid.NewGuid())).IsNotFound);

        var aus = await AufbauenAsync(false);
        Assert.True((await aus.Plan.GetAsync(aus.Verwaltung, aus.Gruppe.Id)).IsNotFound);
    }
}
