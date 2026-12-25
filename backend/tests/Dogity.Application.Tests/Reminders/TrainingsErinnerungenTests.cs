using Dogity.Application.Common;
using Dogity.Application.Reminders;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Notifications;
using Dogity.Domain.Planning;
using Dogity.Domain.Preferences;
using Dogity.Domain.Training;
using Dogity.Infrastructure.Persistence;
using Microsoft.Extensions.Logging.Abstractions;

namespace Dogity.Application.Tests.Reminders;

/// <summary>
/// Trainingstag, Nachfrage zum zweiten Training, Nachfrage nach einer Pause und Wochenrückblick: die Regeln ohne,
/// der Versand mit Datenbank. November 2026, in Deutschland UTC+1; der 10.11. ist ein Dienstag, der 15.11. ein Sonntag.
/// </summary>
public class TrainingsErinnerungenTests
{
    private static readonly IReadOnlySet<ErinnerungsSchluessel> Nichts = new HashSet<ErinnerungsSchluessel>();
    private const int Dienstag = 2;

    /// <summary>Tag zählt ab November und läuft in den Dezember weiter (31 = 1.12.).</summary>
    private static DateTimeOffset Utc(int tag, int stunde, int minute = 0) => new DateTimeOffset(2026, 11, 1, stunde, minute, 0, TimeSpan.Zero).AddDays(tag - 1);
    private static DateOnly Nov(int tag) => new DateOnly(2026, 11, 1).AddDays(tag - 1);
    private static string De(FaelligeErinnerung e) => Uebersetzung.Rendere(e.Meldung, null);

    // ---------------------------------------------------------------- Regeln: Trainingstag

    private static readonly Guid Person = Guid.NewGuid();

    private static TrainingstagKandidat Tag(
        string hund = "Bello", int? stunde = 18, bool erlaubt = true, bool pausiert = false, int[]? trainings = null,
        string[]? uebungen = null, DateTimeOffset[]? gruppe = null, int rhythmusSeit = -60) =>
        new(Person, Guid.NewGuid(), hund, erlaubt, pausiert, new GespeicherterRhythmus(Dienstag, stunde), Nov(rhythmusSeit),
            (trainings ?? [3]).Select(Nov).ToList(), gruppe ?? [], uebungen ?? []);

    private static IReadOnlyList<FaelligeErinnerung> Heute(DateTimeOffset jetzt, params TrainingstagKandidat[] k) =>
        Erinnerungsregeln.TrainingstagErinnerungen(jetzt, k, Nichts);

    [Fact]
    public void Trainingstag_ZweiStundenVorher_BisZumBeginn()
    {
        Assert.Empty(Heute(Utc(10, 14, 59), Tag()));   // 15:59 Uhr
        var k = Tag();
        var e = Assert.Single(Heute(Utc(10, 15), k)); // 16:00 Uhr
        Assert.Equal(new ErinnerungsSchluessel(ReminderType.TrainingDay, Person, Guid.Empty, Nov(10)), e.Schluessel);
        Assert.Equal("Heute ist Trainingstag mit Bello. Viel Spaß!", De(e));
        Assert.Equal($"/dogs/{k.HundId}/training?from=/dashboard", e.Link);
        Assert.Empty(Heute(Utc(10, 17, 1), Tag()));    // 18:01 Uhr
        Assert.Empty(Heute(Utc(11, 15), Tag()));       // Mittwoch
    }

    [Fact]
    public void Trainingstag_OhneUhrzeit_AbNeunUhr()
    {
        Assert.Empty(Heute(Utc(10, 7, 59), Tag(stunde: null)));
        Assert.Single(Heute(Utc(10, 8), Tag(stunde: null)));
        Assert.Empty(Heute(Utc(10, 21), Tag(stunde: null))); // 22 Uhr: Ruhezeit
    }

    [Fact]
    public void Trainingstag_Uebungen_EineOderZwei_FuehrtInsGefuehrteTraining()
    {
        var zwei = Tag(uebungen: ["Sitz", "Platz", "Steh"]);
        var e = Assert.Single(Heute(Utc(10, 15), zwei));
        Assert.Equal("Heute ist Trainingstag mit Bello: Sitz und Platz.", De(e));
        Assert.Equal("It's training day with Bello: Sitz and Platz.", Uebersetzung.Rendere(e.Meldung, "en"));
        Assert.Equal($"/dogs/{zwei.HundId}/training?from=/dashboard", e.Link);
        Assert.Equal("Heute ist Trainingstag mit Bello: Sitz.", De(Assert.Single(Heute(Utc(10, 15), Tag(uebungen: ["Sitz"])))));
    }

    [Fact]
    public void Trainingstag_MehrereHunde_EineMeldung_ZumFruehestenZeitpunkt()
    {
        var e = Assert.Single(Heute(Utc(10, 12), Tag("Rex", uebungen: ["Sitz"]), Tag("Bello", stunde: 15)));

        Assert.Equal("Heute ist Trainingstag mit Bello, Rex. Viel Spaß!", De(e));
        Assert.Equal("/dashboard", e.Link);
    }

    [Fact]
    public void Trainingstag_WerNichtMitzaehlt()
    {
        var jetzt = Utc(10, 15);
        Assert.Empty(Heute(jetzt, Tag(erlaubt: false)));
        Assert.Empty(Heute(jetzt, Tag(pausiert: true)));
        Assert.Empty(Heute(jetzt, Tag(trainings: [3, 10])));       // heute schon eingetragen
        Assert.Empty(Heute(jetzt, Tag(trainings: [])));            // nie
        Assert.Empty(Heute(jetzt, Tag(trainings: [10 - 21])));     // ab da fragt die Meldung zur Pause
        Assert.Single(Heute(jetzt, Tag(trainings: [10 - 20])));
        Assert.Empty(Heute(jetzt, Tag(gruppe: [Utc(10, 18)])));    // heute Gruppentermin

        var k = Tag();
        var merkzettel = new HashSet<ErinnerungsSchluessel> { new(ReminderType.TrainingNote, Person, k.HundId, Nov(10)) };
        Assert.Empty(Erinnerungsregeln.TrainingstagErinnerungen(jetzt, [k], merkzettel));
    }

    [Fact]
    public void Trainingstag_AuchOhneTraining_WennDieTageGeradeGespeichertWurden()
    {
        var jetzt = Utc(10, 15);
        Assert.Single(Heute(jetzt, Tag(trainings: [], rhythmusSeit: 10)));
        Assert.Single(Heute(jetzt, Tag(trainings: [], rhythmusSeit: 10 - 20)));
        Assert.Empty(Heute(jetzt, Tag(trainings: [], rhythmusSeit: 10 - 21)));
        Assert.Empty(Heute(jetzt, Tag(trainings: [10], rhythmusSeit: 10))); // heute schon eingetragen
    }

    // ---------------------------------------------------------------- Regeln: am Abend

    private static HundStand Hund(string name = "Bello", int tage = 1, int? letztes = 9, bool pausiert = false, int? rhythmusSeit = null, params (int Tag, int Minuten)[] woche) =>
        new(Guid.NewGuid(), name, pausiert, tage, letztes is { } l ? Nov(l) : null, woche.Select(w => (Nov(w.Tag), w.Minuten)).ToList(), rhythmusSeit is { } r ? Nov(r) : null);

    private static AbendKandidat Abend(bool tage = true, bool rueckblick = true, bool rhythmus = false, params HundStand[] hunde) =>
        new(Person, tage, rueckblick, rhythmus, hunde);

    private static IReadOnlyList<FaelligeErinnerung> AmAbend(int tag, AbendKandidat k, int stunde = 17) =>
        Erinnerungsregeln.AbendErinnerungen(Utc(tag, stunde), [k], Nichts);

    [Fact]
    public void ZweitesTraining_VierBisDreissigTageNachDemEinzigen_Abends()
    {
        var k = Abend(hunde: [Hund(letztes: 6), Hund("Rex", tage: 0, letztes: null)]);

        Assert.Empty(AmAbend(9, k));          // erst 3 Tage
        Assert.Empty(AmAbend(10, k, 16));     // 17 Uhr
        var e = Assert.Single(AmAbend(10, k));
        Assert.Equal(new ErinnerungsSchluessel(ReminderType.SecondTraining, Person, Guid.Empty, SentReminder.KeinTag), e.Schluessel);
        Assert.StartsWith("Lust auf eine zweite Runde mit Bello?", De(e));
        Assert.Single(AmAbend(36, k));
        Assert.Empty(AmAbend(37, k));         // 31 Tage
    }

    [Fact]
    public void ZweitesTraining_NichtBeiRhythmus_Pause_Abwahl_OderZweiTagen()
    {
        Assert.Empty(AmAbend(10, Abend(rhythmus: true, hunde: [Hund(letztes: 6)])));
        Assert.Empty(AmAbend(10, Abend(tage: false, hunde: [Hund(letztes: 6)])));
        Assert.Empty(AmAbend(10, Abend(hunde: [Hund(letztes: 6, pausiert: true)])));
        Assert.Empty(AmAbend(10, Abend(hunde: [Hund(tage: 2, letztes: 6)])));
        Assert.Empty(AmAbend(10, Abend(hunde: [Hund(letztes: 6), Hund("Rex", letztes: 5)])));
    }

    [Fact]
    public void Trainingspause_EinmalJePause_NurDerZuletztTrainierteHund()
    {
        var bello = Hund(tage: 2, letztes: 1);
        var k = Abend(hunde: [bello, Hund("Rex", tage: 5, letztes: -3)]);

        Assert.Empty(AmAbend(21, Abend(hunde: [bello])));   // erst 20 Tage
        var e = Assert.Single(AmAbend(22, k));
        Assert.Equal(new ErinnerungsSchluessel(ReminderType.TrainingBreak, Person, bello.HundId, Nov(1)), e.Schluessel);
        Assert.Equal("Wie läuft es mit Bello? Wenn ihr wieder trainiert, freut sich euer Tagebuch.", De(e));
        // Für diese Pause schon gefragt: auch nicht ersatzweise nach dem anderen Hund.
        Assert.Empty(Erinnerungsregeln.AbendErinnerungen(Utc(23, 17), [k], new HashSet<ErinnerungsSchluessel> { e.Schluessel }));
        Assert.Empty(AmAbend(47, Abend(hunde: [bello]))); // 46 Tage
    }

    [Fact]
    public void Trainingspause_NichtWennMitAnderemHundAktiv_EinemTag_OderPausiert()
    {
        Assert.Empty(AmAbend(23, Abend(hunde: [Hund(tage: 2, letztes: 1), Hund("Rex", letztes: 20)])));
        Assert.Empty(AmAbend(23, Abend(hunde: [Hund(tage: 1, letztes: 1), Hund("Rex", letztes: null, tage: 0)], rhythmus: true)));
        Assert.Empty(AmAbend(23, Abend(hunde: [Hund(tage: 3, letztes: 1, pausiert: true)])));
    }

    [Fact]
    public void Trainingspause_WartetSolangeTrainingstageGemeldetWerden()
    {
        // Tage erst am 20.11. gespeichert, letztes Training am 1.11.: Der Trainingstag meldet sich bis zum 10.12.
        var k = Abend(rhythmus: true, hunde: [Hund(tage: 2, letztes: 1, rhythmusSeit: 20)]);
        Assert.Empty(AmAbend(24, k));
        Assert.Empty(AmAbend(40, k));
        Assert.Single(AmAbend(41, k));
        // Alte Trainingstage: beide Hunde liegen lange zurück, bzw. Rex bekommt seinen Trainingstag noch.
        Assert.Single(AmAbend(24, Abend(rhythmus: true, hunde: [Hund(tage: 2, letztes: 1, rhythmusSeit: -30)])));
        Assert.Empty(AmAbend(24, Abend(rhythmus: true, hunde: [Hund(tage: 2, letztes: 1), Hund("Rex", letztes: 6, rhythmusSeit: -30)])));
    }

    [Fact]
    public async Task Versand_Trainingstag_NieAnGaeste()
    {
        var s = await AufbauenAsync();
        s.Nutzer.Gaeste.Add(s.Besitzerin);

        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
    }

    [Fact]
    public async Task Versand_TrainingstagUndPause_NieAmSelbenTag()
    {
        // Letztes Training am 3.11., Tage am 23.11. neu gespeichert; Dienstag, 24.11.: 16:05 und 18:05 Uhr.
        var s = await AufbauenAsync();
        s.Db.TrainingSessions.Add(new TrainingSession { UserId = s.Besitzerin, DogId = s.Hund.Id, Date = Nov(2), DurationMinutes = 20 });
        s.Db.DogTrainingRhythms.Local.Single().UpdatedAt = Utc(23, 10);
        await s.Db.SaveChangesAsync();

        s.Uhr.Jetzt = Utc(24, 15, 5);
        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        s.Uhr.Jetzt = Utc(24, 17, 5);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        Assert.StartsWith("Heute ist Trainingstag mit Bello", Assert.Single(s.Meldungen.Created).Message);
    }

    [Fact]
    public void Wochenrueckblick_SonntagAbend_MitAllenFassungen()
    {
        string Text(params HundStand[] h) => De(Assert.Single(AmAbend(15, Abend(hunde: h))));

        Assert.Equal("Eure Woche mit Bello: 1 Training, 20 Minuten. Schön!", Text(Hund(tage: 2, letztes: 9, woche: (9, 20))));
        Assert.Equal("Eure Woche mit Bello: 2 Trainings, zusammen 35 Minuten. Stark!", Text(Hund(tage: 3, letztes: 15, woche: [(8, 99), (9, 20), (15, 15)])));
        Assert.Equal("Eure Woche mit Bello, Rex: 2 Trainings. Stark!", Text(Hund("Rex", 2, 9, woche: (9, 0)), Hund(tage: 2, letztes: 10, woche: (10, 0))));
        Assert.Equal("Eure Woche mit Bello: 1 Training. Schön!", Text(Hund(tage: 2, letztes: 9, woche: (9, 0))));

        var k = Abend(hunde: [Hund(tage: 2, letztes: 9, woche: (9, 20))]);
        var e = Assert.Single(AmAbend(15, k));
        Assert.Equal(new ErinnerungsSchluessel(ReminderType.WeeklyReview, Person, Guid.Empty, Nov(15)), e.Schluessel);
        Assert.Equal("/stats", e.Link);
        Assert.Empty(AmAbend(14, k));                                                        // Samstag
        Assert.Empty(AmAbend(15, k with { RueckblickErlaubt = false }));
        Assert.Empty(AmAbend(15, Abend(hunde: [Hund(tage: 2, letztes: 8, woche: (8, 20))]))); // nur Vorwoche
    }

    [Fact]
    public void ZweitesTraining_WartetAufMontag_WennAmSonntagDerRueckblickKommt()
    {
        var k = Abend(hunde: [Hund(letztes: 10, woche: (10, 20))]);

        Assert.Equal(ReminderType.WeeklyReview, Assert.Single(AmAbend(15, k)).Schluessel.Typ);
        var rueckblick = new HashSet<ErinnerungsSchluessel> { new(ReminderType.WeeklyReview, Person, Guid.Empty, Nov(15)) };
        Assert.Empty(Erinnerungsregeln.AbendErinnerungen(Utc(15, 18), [k], rueckblick)); // auch nicht im nächsten Durchlauf
        Assert.Equal(ReminderType.SecondTraining, Assert.Single(AmAbend(16, k)).Schluessel.Typ);
        Assert.Equal(ReminderType.SecondTraining, Assert.Single(AmAbend(15, k with { RueckblickErlaubt = false })).Schluessel.Typ);
    }

    // ---------------------------------------------------------------- Versand gegen die Datenbank

    private sealed class Uhr(DateTimeOffset jetzt) : TimeProvider
    {
        public DateTimeOffset Jetzt { get; set; } = jetzt;
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    private sealed record Szene(
        ApplicationDbContext Db, FakeNotificationService Meldungen, FakeUserLookupService Nutzer, Uhr Uhr, ErinnerungService Dienst, Dog Hund, Guid Besitzerin);

    /// <summary>Bello, Dienstags 18 Uhr, zuletzt am 3.11. trainiert; Dienstag, 10.11., 16:05 Uhr.</summary>
    private static async Task<Szene> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var meldungen = new FakeNotificationService();
        var nutzer = new FakeUserLookupService();
        var uhr = new Uhr(Utc(10, 15, 5));
        var hund = new Dog { Name = "Bello", Gender = DogGender.Male };
        var besitzerin = Guid.NewGuid();
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = besitzerin, Role = DogOwnerRole.Owner, CreatedAt = Utc(1, 10).AddDays(-60) });
        db.DogTrainingRhythms.Add(new DogTrainingRhythm { DogId = hund.Id, Days = Dienstag, Hour = 18 });
        db.TrainingSessions.Add(new TrainingSession { UserId = besitzerin, DogId = hund.Id, Date = Nov(3), DurationMinutes = 20 });
        await db.SaveChangesAsync();
        return new Szene(db, meldungen, nutzer, uhr,
            new ErinnerungService(db, meldungen, uhr, nutzer, NullLogger<ErinnerungService>.Instance, new Vorschau(false)), hund, besitzerin);
    }

    [Fact]
    public async Task Versand_Trainingstag_MitOffenenUebungenDerLaufendenWoche_UndNurEinmal()
    {
        var s = await AufbauenAsync();
        var ziel = new Goal { DogId = s.Hund.Id, SportId = Guid.NewGuid(), TargetDate = new DateOnly(2027, 3, 1), CreatedAt = Utc(9, 10) };
        TrainingPlanItem Item(string name, int woche, int tag) =>
            new() { WeekNumber = woche, DayIndex = tag, FreeTextLabel = name, RepetitionsTarget = 1 };
        var erfuellt = Item("Fertig", 1, 1);
        ziel.TrainingPlan = new TrainingPlan { Items = { Item("Platz", 1, 2), erfuellt, Item("Sitz", 1, 1), Item("Später", 2, 1) } };
        s.Db.Goals.Add(ziel);
        var training = s.Db.TrainingSessions.Local.Single();
        s.Db.TrainingExercises.Add(new TrainingExercise { TrainingSessionId = training.Id, TrainingPlanItemId = erfuellt.Id, Success = true, Rating = 4, FreeTextLabel = "Fertig" });
        await s.Db.SaveChangesAsync();

        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());

        var c = Assert.Single(s.Meldungen.Created);
        Assert.Equal("Heute ist Trainingstag mit Bello: Sitz und Platz.", c.Message);
        Assert.Equal($"/dogs/{s.Hund.Id}/training?from=/dashboard", c.LinkPath);
        Assert.Empty(s.Meldungen.Wichtige);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
    }

    [Fact]
    public async Task Versand_Trainingstag_NichtNachMerkzettel()
    {
        var s = await AufbauenAsync();
        s.Db.TrainingNotes.Add(new TrainingNote { DogId = s.Hund.Id, UserId = s.Besitzerin, Text = "Fuß rückwärts", Goal = TrainingNoteGoal.NextTraining, CreatedAt = Utc(4, 10) });
        await s.Db.SaveChangesAsync();

        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        Assert.StartsWith("Heute 18:00 - gemerkt für Bello", Assert.Single(s.Meldungen.Created).Message);
    }

    [Fact]
    public async Task Versand_Trainingstag_Abgewaehlt_Archiviert_OderGruppentermin()
    {
        var aus = await AufbauenAsync();
        aus.Db.UserPreferences.Add(new UserPreference { UserId = aus.Besitzerin, ReminderTrainingDays = false });
        await aus.Db.SaveChangesAsync();
        Assert.Equal(0, await aus.Dienst.VersendeFaelligeAsync());

        var archiviert = await AufbauenAsync();
        archiviert.Hund.ArchivedAt = Utc(9, 10);
        await archiviert.Db.SaveChangesAsync();
        Assert.Equal(0, await archiviert.Dienst.VersendeFaelligeAsync());

        var gruppe = await AufbauenAsync();
        var g = new Group { Name = "Montagsgruppe" };
        gruppe.Db.Groups.Add(g);
        gruppe.Db.GroupMembers.Add(new GroupMember { GroupId = g.Id, UserId = gruppe.Besitzerin, Status = GroupMemberStatus.Active });
        gruppe.Db.GroupTrainingSessions.Add(new GroupTrainingSession { GroupId = g.Id, StartsAt = Utc(10, 17) });
        await gruppe.Db.SaveChangesAsync();
        Assert.Equal(0, await gruppe.Dienst.VersendeFaelligeAsync());
    }

    [Fact]
    public async Task Versand_Abend_ZweitesTraining_Pause_UndRueckblick_NurEinmal_NichtFuerGaeste()
    {
        // 13.11., 18:05 Uhr: ein einziges Training, aber ein Rhythmus ist gespeichert - kein zweiter Anstoß.
        var s = await AufbauenAsync();
        s.Uhr.Jetzt = Utc(13, 17, 5);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        s.Db.DogTrainingRhythms.RemoveRange(s.Db.DogTrainingRhythms);
        await s.Db.SaveChangesAsync();
        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        Assert.StartsWith("Lust auf eine zweite Runde mit Bello?", s.Meldungen.Created[^1].Message);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());

        // Sonntag, 15.11.: nichts in dieser Woche (das Training war am Dienstag davor).
        s.Uhr.Jetzt = Utc(15, 17, 5);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        s.Db.TrainingSessions.Add(new TrainingSession { UserId = s.Besitzerin, DogId = s.Hund.Id, Date = Nov(14), DurationMinutes = 25 });
        await s.Db.SaveChangesAsync();
        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        Assert.Equal("Eure Woche mit Bello: 1 Training, 25 Minuten. Schön!", s.Meldungen.Created[^1].Message);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());

        // 5.12.: 21 Tage nach dem 14.11.
        s.Uhr.Jetzt = new DateTimeOffset(2026, 12, 5, 17, 5, 0, TimeSpan.Zero);
        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        Assert.StartsWith("Wie läuft es mit Bello?", s.Meldungen.Created[^1].Message);
        s.Uhr.Jetzt = s.Uhr.Jetzt.AddDays(1); // Sonntag ohne Training, Pause schon gefragt
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());

        var gast = await AufbauenAsync();
        gast.Uhr.Jetzt = Utc(15, 17, 5);
        gast.Db.TrainingSessions.Add(new TrainingSession { UserId = gast.Besitzerin, DogId = gast.Hund.Id, Date = Nov(14), DurationMinutes = 25 });
        await gast.Db.SaveChangesAsync();
        gast.Nutzer.Gaeste.Add(gast.Besitzerin);
        Assert.Equal(0, await gast.Dienst.VersendeFaelligeAsync());
    }
}
