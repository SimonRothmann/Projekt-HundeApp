using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Planning;
using Dogity.Application.Stats;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Planning;
using Dogity.Domain.Sports;
using Dogity.Domain.Training;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Planning;

/// <summary>Regressionstests zu Fehlern im Trainingskern (Plan, Wiedervorlage, Statistik, Export, Löschung).</summary>
public class TrainingskernFehlerTests
{
    private static readonly DateOnly Heute = DateOnly.FromDateTime(DateTime.UtcNow);

    private readonly ApplicationDbContext db = InMemoryDbContext.Create();
    private readonly Guid ich = Guid.NewGuid();
    private readonly Guid sportId = Guid.NewGuid();
    private readonly FakeUserLookupService lookup = new();

    private GoalService Ziele() => new(db, TimeProvider.System, new FakeNotificationService(), new ExerciseMasteryService(db));
    private TrainingService Trainings() => new(db, new FakeNotificationService(), lookup, new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
    private StatsService Statistik() => new(db, TimeProvider.System);
    private AccountDataService Konto() => new(db, lookup, new FakeNotificationService());

    private Dog Hund(string name = "Bello")
    {
        var hund = new Dog { Name = name };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = ich, Role = DogOwnerRole.Owner });
        return hund;
    }

    private Exercise Uebung(string name)
    {
        var uebung = new Exercise { Name = name, SportId = sportId, Difficulty = ExerciseDifficulty.Beginner };
        db.Exercises.Add(uebung);
        return uebung;
    }

    private Goal Ziel(Guid hund, params (int Woche, Exercise Uebung)[] eintraege)
    {
        var ziel = new Goal { DogId = hund, SportId = sportId, TargetDate = Heute.AddMonths(2), Status = GoalStatus.Active, WeeklyExerciseCount = 4, TrainingDaysPerWeek = 1 };
        var plan = new TrainingPlan { GoalId = ziel.Id, Goal = ziel };
        foreach (var (woche, uebung) in eintraege)
            plan.Items.Add(new TrainingPlanItem { TrainingPlanId = plan.Id, WeekNumber = woche, ExerciseId = uebung.Id, RepetitionsTarget = 1 });
        ziel.TrainingPlan = plan;
        db.Goals.Add(ziel);
        return ziel;
    }

    private TrainingSession Einheit(Guid hund, DateOnly tag, params TrainingExercise[] uebungen)
    {
        var einheit = new TrainingSession { DogId = hund, UserId = ich, Date = tag, DurationMinutes = 30 };
        foreach (var u in uebungen) einheit.Exercises.Add(u);
        db.TrainingSessions.Add(einheit);
        return einheit;
    }

    [Fact] // 1
    public async Task Kontoloeschung_LaesstBetreuungDesGemeinsamenHundesStehen()
    {
        var andere = Guid.NewGuid();
        var gemeinsam = Hund();
        db.DogOwners.Add(new DogOwner { DogId = gemeinsam.Id, UserId = andere, Role = DogOwnerRole.Owner });
        var allein = Hund("Rex");
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = gemeinsam.Id, MemberId = andere, TrainerId = Guid.NewGuid() });
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = allein.Id, MemberId = Guid.NewGuid(), TrainerId = Guid.NewGuid() });
        await db.SaveChangesAsync();

        Assert.True((await Konto().PurgeAsync(ich)).Succeeded);

        Assert.Equal(gemeinsam.Id, Assert.Single(await db.TrainerAssignments.IgnoreQueryFilters().ToListAsync()).DogId);
    }

    [Fact] // 2
    public async Task VonHandEntfernteUebung_KommtInDieserWocheNichtZurueck()
    {
        var hund = Hund();
        var a = Uebung("A");
        Uebung("B");
        var ziel = Ziel(hund.Id, (1, a));
        await db.SaveChangesAsync();
        var dienst = Ziele();

        await dienst.RemovePlanItemAsync(ich, ziel.Id, ziel.TrainingPlan!.Items.Single().Id);
        var plan = (await dienst.RegenerateWeekAsync(ich, ziel.Id, 1)).Value!.TrainingPlan!;

        Assert.Equal(["B"], plan.Items.Select(i => i.ExerciseName));
    }

    [Fact] // 2
    public async Task NeuesZielMitPlan_WirdNichtSofortNeuGebaut()
    {
        var hund = Hund();
        Uebung("A");
        db.Sports.Add(new Sport { Id = sportId, Name = "Sport" });
        await db.SaveChangesAsync();
        var dienst = Ziele();

        Assert.True((await dienst.CreateAsync(ich, new CreateGoalRequest(hund.Id, sportId, null, Heute.AddMonths(2), null, false))).Succeeded);

        Assert.Equal(0, await dienst.RegenerateDuePlansAsync());
    }

    [Theory] // 3
    [InlineData(true)]
    [InlineData(false)]
    public async Task GeloeschteUndArchivierteHunde_WerdenNichtNeuGeplant(bool archiviert)
    {
        var hund = Hund();
        if (archiviert) hund.ArchivedAt = DateTimeOffset.UtcNow;
        else hund.DeletedAt = DateTimeOffset.UtcNow;
        var a = Uebung("A");
        Ziel(hund.Id, (2, a));
        await db.SaveChangesAsync();

        Assert.Equal(0, await Ziele().RegenerateDuePlansAsync());
    }

    [Theory] // 5
    [InlineData(true)]
    [InlineData(false)]
    public async Task NachgetragenesAltesTraining_SetztDieWiedervorlageNichtZurueck(bool anTagAnhaengen)
    {
        var hund = Hund();
        var a = Uebung("A");
        var alt = Heute.AddDays(-20);
        if (anTagAnhaengen) Einheit(hund.Id, alt);
        await db.SaveChangesAsync();
        var dienst = Trainings();
        CreateTrainingSessionRequest Anfrage(DateOnly tag) =>
            new(hund.Id, tag, 10, null, [new CreateTrainingExerciseRequest(a.Id, 5, ExerciseDifficulty.Beginner, true, null)]);

        Assert.True((await dienst.CreateAsync(ich, Anfrage(Heute))).Succeeded);
        Assert.True((await dienst.CreateAsync(ich, Anfrage(alt))).Succeeded);

        var stand = await db.ExerciseMasteries.SingleAsync();
        Assert.Equal(Heute, DateOnly.FromDateTime(stand.LastTrainedAt!.Value.UtcDateTime));
        Assert.Equal(2, stand.SessionCount);
        Assert.Equal(3, stand.Box);
    }

    [Fact] // 6
    public async Task Planziele_ZaehlenNurGelungeneAusNichtGeloeschtenTrainings()
    {
        var hund = Hund();
        var a = Uebung("A");
        var b = Uebung("B");
        var ziel = Ziel(hund.Id, (1, a), (1, b));
        var items = ziel.TrainingPlan!.Items.ToList();
        Einheit(hund.Id, Heute, new TrainingExercise { ExerciseId = a.Id, Rating = 2, Success = false, TrainingPlanItemId = items[0].Id });
        Einheit(hund.Id, Heute, new TrainingExercise { ExerciseId = b.Id, Rating = 5, Success = true, TrainingPlanItemId = items[1].Id })
            .DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        Assert.Equal(0, Assert.Single((await Statistik().GetDashboardAsync(ich)).Value!.PerDog).PlanItemsCompleted);

        // Der Eintrag aus dem gelöschten Training hält den Plan-Platz nicht fest.
        await Ziele().RegenerateWeekAsync(ich, ziel.Id, 1);
        Assert.NotNull((await db.TrainingPlanItems.IgnoreQueryFilters().SingleAsync(i => i.Id == items[1].Id)).DeletedAt);
    }

    [Fact] // 7
    public async Task GeloeschteUebung_BehaeltIhrenNamen()
    {
        var hund = Hund();
        var weg = Uebung("Weg");
        weg.NameEn = "Gone";
        weg.DeletedAt = DateTimeOffset.UtcNow;
        var einheit = Einheit(hund.Id, Heute, new TrainingExercise { ExerciseId = weg.Id, Rating = 3 });
        var trainerin = Guid.NewGuid();
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = hund.Id, MemberId = ich, TrainerId = trainerin });
        db.TrainingNotes.Add(new TrainingNote { DogId = hund.Id, UserId = ich, ExerciseId = weg.Id, Text = "Notiz" });
        lookup.Register(ich, "ich@test.de", "Max", "Muster");
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var dienst = Trainings();

        Assert.Equal("Weg", (await dienst.GetByDogAsync(ich, hund.Id)).Value!.Single().Exercises.Single().ExerciseName);
        var einzeln = (await dienst.GetByIdAsync(ich, einheit.Id)).Value!.Exercises.Single();
        Assert.Equal(("Weg", "Gone"), (einzeln.ExerciseName, einzeln.ExerciseNameEn));
        Assert.Equal("Weg", (await dienst.GetSessionsToRateAsync(trainerin)).Value!.Single().Exercises.Single().ExerciseName);
        Assert.Equal("Weg", (await Statistik().GetDogExerciseStatsAsync(ich, hund.Id)).Value!.Single().ExerciseName);
        var export = (await Konto().ExportAsync(ich)).Value!;
        Assert.Equal("Weg", export.Trainings.Single().Uebungen.Single().Uebung);
        Assert.Equal("Weg", export.Merkzettel!.Single().Uebung);
    }

    [Fact] // 8
    public async Task Export_EnthaeltZielnamenVerfassungAntraegeUndBetreuungen()
    {
        var hund = Hund();
        lookup.Register(ich, "ich@test.de", "Max", "Muster");
        var sport = new Sport { Id = sportId, Name = "IGP" };
        var ordnung = new Regulation { SportId = sportId, Name = "IGP 1" };
        db.Sports.Add(sport);
        db.Regulations.Add(ordnung);
        db.Goals.Add(new Goal { DogId = hund.Id, SportId = sportId, RegulationId = ordnung.Id, TargetDate = Heute });
        Einheit(hund.Id, Heute).Condition = DogCondition.Tired;
        db.ClubRegistrations.Add(new ClubRegistration { Name = "HSV Neu", RequestedByUserId = ich });
        var gruppe = new Group { Name = "Welpen", TrainerId = Guid.NewGuid() };
        db.Groups.Add(gruppe);
        db.GroupTrainers.Add(new GroupTrainer { GroupId = gruppe.Id, UserId = ich });
        db.Groups.Add(new Group { Name = "Junghunde", TrainerId = ich });
        var fremderHund = Guid.NewGuid();
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = fremderHund, MemberId = Guid.NewGuid(), TrainerId = ich, StartDate = Heute });
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = hund.Id, MemberId = ich, TrainerId = Guid.NewGuid(), StartDate = Heute });
        db.TrainerAssignments.Add(new TrainerAssignment { DogId = Guid.NewGuid(), MemberId = Guid.NewGuid(), TrainerId = Guid.NewGuid() });
        await db.SaveChangesAsync();

        var export = (await Konto().ExportAsync(ich)).Value!;

        var ziel = Assert.Single(export.Ziele);
        Assert.Equal(("IGP", "IGP 1"), (ziel.Sportart, ziel.Pruefungsordnung));
        Assert.Equal("müde", Assert.Single(export.Trainings).VerfassungDesHundes);
        Assert.Equal("HSV Neu", Assert.Single(export.Vereinsantraege!).Name);
        Assert.Equal(
            [("Junghunde", "Hauptverantwortlich"), ("Welpen", "Trainer:in")],
            export.Gruppentrainer!.Select(g => (g.Gruppe, g.Rolle)).OrderBy(g => g.Gruppe));
        Assert.Equal(
            [("Mitglied", hund.Id), ("Trainer:in", fremderHund)],
            export.Betreuungen!.Select(b => (b.MeineRolle, b.HundId)).OrderBy(b => b.MeineRolle));
    }

    [Fact] // 9
    public async Task Wochendiagramm_OhneGeloeschteHunde()
    {
        var weg = Hund();
        weg.DeletedAt = DateTimeOffset.UtcNow;
        var archiviert = Hund("Rex");
        archiviert.ArchivedAt = DateTimeOffset.UtcNow;
        Einheit(weg.Id, Heute);
        Einheit(archiviert.Id, Heute);
        await db.SaveChangesAsync();

        var stats = (await Statistik().GetDashboardAsync(ich)).Value!;

        Assert.Equal(1, stats.WeeklyActivity.Sum(w => w.Count));
    }

    [Fact] // 10
    public async Task GewichteteWahluebung_KommtInDenPlan()
    {
        var hund = Hund();
        var pflicht = Uebung("Pflicht");
        var wahl = Uebung("Wahl");
        var ohne = Uebung("Ohne");
        var ordnung = new Regulation { SportId = sportId, Name = "Ordnung" };
        var fassung = new RegulationVersion { RegulationId = ordnung.Id, VersionLabel = "1", ValidFrom = new DateOnly(2020, 1, 1) };
        db.Regulations.Add(ordnung);
        db.RegulationVersions.Add(fassung);
        db.RegulationExercises.Add(new RegulationExercise { RegulationVersionId = fassung.Id, ExerciseId = pflicht.Id, IsMandatory = true });
        db.RegulationExercises.Add(new RegulationExercise { RegulationVersionId = fassung.Id, ExerciseId = wahl.Id, IsMandatory = false });
        db.RegulationExercises.Add(new RegulationExercise { RegulationVersionId = fassung.Id, ExerciseId = ohne.Id, IsMandatory = false });
        db.ExerciseMasteries.Add(new ExerciseMastery { DogId = hund.Id, ExerciseId = wahl.Id, ManualPriority = 1 });
        var ziel = Ziel(hund.Id);
        ziel.RegulationId = ordnung.Id;
        await db.SaveChangesAsync();

        var plan = (await Ziele().RegenerateWeekAsync(ich, ziel.Id, 1)).Value!.TrainingPlan!;

        Assert.Equal(["Pflicht", "Wahl"], plan.Items.Select(i => i.ExerciseName).Order());
    }

    [Fact] // 11
    public async Task Pruefungsreife_NimmtDenGespeichertenTag_AuchWestlichVonUtc()
    {
        var inNewYork = Ortszeit.Tag(DateTimeOffset.UtcNow, TimeZoneInfo.FindSystemTimeZoneById("America/New_York"));
        var hund = Hund();
        var a = Uebung("A");
        var ordnung = new Regulation { SportId = sportId, Name = "Ordnung" };
        var fassung = new RegulationVersion { RegulationId = ordnung.Id, VersionLabel = "1", ValidFrom = new DateOnly(2020, 1, 1) };
        db.Regulations.Add(ordnung);
        db.RegulationVersions.Add(fassung);
        db.RegulationExercises.Add(new RegulationExercise { RegulationVersionId = fassung.Id, ExerciseId = a.Id, IsMandatory = true, MaxPoints = 10 });
        db.ExerciseMasteries.Add(new ExerciseMastery
        {
            DogId = hund.Id, ExerciseId = a.Id, SessionCount = 1, Box = 2, RecentAvgRating = 3,
            LastTrainedAt = new DateTimeOffset(inNewYork.AddDays(-5).ToDateTime(TimeOnly.MinValue), TimeSpan.Zero),
        });
        var ziel = Ziel(hund.Id);
        ziel.RegulationId = ordnung.Id;
        db.UserPreferences.Add(new Domain.Preferences.UserPreference { UserId = ich, TimeZone = "America/New_York" });
        await db.SaveChangesAsync();

        var reife = (await Ziele().GetPruefungsreifeAsync(ich, ziel.Id)).Value!;

        Assert.Equal(5, reife.Uebungen.Single().TageSeit);
    }
}
