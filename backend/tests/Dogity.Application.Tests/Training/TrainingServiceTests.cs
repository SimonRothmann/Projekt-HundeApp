using Dogity.Application.Planning;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Planning;
using Dogity.Domain.Sports;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Training;

/// <summary>
/// Testet die Plan-Ziel-Verknüpfung beim Anlegen von Tagebucheinträgen
/// (TrainingService.CreateAsync + ValidatePlanItemsAsync) - insbesondere den
/// Freitext-Fall: Ein Freitext-Plan-Ziel muss sich per Schnelleintrag
/// abschließen lassen (Bug: "Eintragen" tat bei Freitext-Übungen nichts),
/// eine Pausenwoche dagegen nie (hat wie Freitext ExerciseId null).
/// </summary>
public class TrainingServiceTests
{
    private static TrainingService MakeService(out Dogity.Infrastructure.Persistence.ApplicationDbContext db)
    {
        db = InMemoryDbContext.Create();
        return new TrainingService(db, new FakeNotificationService(), new FakeUserLookupService(), new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
    }

    private sealed record Setup(Guid UserId, Guid DogId, Guid CatalogExerciseId, Guid CatalogItemId, Guid FreeTextItemId, Guid RestWeekItemId);

    private static async Task<Setup> SetupPlanAsync(Dogity.Infrastructure.Persistence.ApplicationDbContext db)
    {
        var userId = Guid.NewGuid();
        var dog = new Dog { Name = "Bello" };
        db.Dogs.Add(dog);
        db.DogOwners.Add(new DogOwner { DogId = dog.Id, UserId = userId, Role = DogOwnerRole.Owner });

        var sport = new Sport { Code = "TEST", Name = "Testsport" };
        var exercise = new Exercise { SportId = sport.Id, Name = "Sitz" };
        db.Sports.Add(sport);
        db.Exercises.Add(exercise);

        var goal = new Goal { DogId = dog.Id, SportId = sport.Id, TargetDate = DateOnly.FromDateTime(DateTime.Today.AddMonths(3)) };
        var plan = new TrainingPlan { GoalId = goal.Id };
        var catalogItem = new TrainingPlanItem { TrainingPlanId = plan.Id, WeekNumber = 1, ExerciseId = exercise.Id, RepetitionsTarget = 3 };
        var freeTextItem = new TrainingPlanItem { TrainingPlanId = plan.Id, WeekNumber = 1, FreeTextLabel = "Kopfarbeit ausprobieren", RepetitionsTarget = 2 };
        var restWeekItem = new TrainingPlanItem { TrainingPlanId = plan.Id, WeekNumber = 2, IsRestWeek = true };
        db.Goals.Add(goal);
        db.TrainingPlans.Add(plan);
        db.TrainingPlanItems.AddRange(catalogItem, freeTextItem, restWeekItem);
        await db.SaveChangesAsync();

        return new Setup(userId, dog.Id, exercise.Id, catalogItem.Id, freeTextItem.Id, restWeekItem.Id);
    }

    private static CreateTrainingSessionRequest MakeRequest(Guid dogId, CreateTrainingExerciseRequest exercise) => new(
        dogId,
        DateOnly.FromDateTime(DateTime.Today),
        10,
        null,
        [exercise]);

    [Fact]
    public async Task Create_FreeTextExercise_LinkedToFreeTextPlanItem_Succeeds()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(null, 5, ExerciseDifficulty.Beginner, true, null, setup.FreeTextItemId, "Kopfarbeit ausprobieren")));

        Assert.True(result.Succeeded);
        var saved = Assert.Single(result.Value!.Exercises);
        Assert.Equal(setup.FreeTextItemId, saved.TrainingPlanItemId);
        Assert.Equal("Kopfarbeit ausprobieren", saved.ExerciseName);
    }

    [Fact]
    public async Task Create_FreeTextExercise_LinkedToCatalogPlanItem_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(null, 5, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId, "Irgendwas")));

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Create_CatalogExercise_LinkedToFreeTextPlanItem_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 5, ExerciseDifficulty.Beginner, true, null, setup.FreeTextItemId)));

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Create_FreeTextExercise_LinkedToRestWeek_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(null, 5, ExerciseDifficulty.Beginner, true, null, setup.RestWeekItemId, "Trotzdem trainiert")));

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task GetByDog_WithDateRange_ReturnsOnlySessionsInRange()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        foreach (var daysAgo in new[] { 0, 10, 40 })
        {
            db.TrainingSessions.Add(new Dogity.Domain.Training.TrainingSession
            {
                UserId = setup.UserId,
                DogId = setup.DogId,
                Date = today.AddDays(-daysAgo),
                DurationMinutes = 30,
            });
        }
        await db.SaveChangesAsync();

        var all = await service.GetByDogAsync(setup.UserId, setup.DogId);
        var lastMonth = await service.GetByDogAsync(setup.UserId, setup.DogId, from: today.AddDays(-30), to: today);

        Assert.Equal(3, all.Value!.Count);
        Assert.Equal(2, lastMonth.Value!.Count);
        Assert.All(lastMonth.Value, s => Assert.True(s.Date >= today.AddDays(-30)));
    }

    [Fact]
    public async Task GetByDog_SetsHasGpsTrackOnlyForSessionsWithTrack()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var withTrack = new Dogity.Domain.Training.TrainingSession { UserId = setup.UserId, DogId = setup.DogId, Date = today, DurationMinutes = 30 };
        var withoutTrack = new Dogity.Domain.Training.TrainingSession { UserId = setup.UserId, DogId = setup.DogId, Date = today.AddDays(-1), DurationMinutes = 30 };
        db.TrainingSessions.AddRange(withTrack, withoutTrack);
        db.GpsTracks.Add(new Dogity.Domain.Tracking.GpsTrack { TrainingSessionId = withTrack.Id });
        await db.SaveChangesAsync();

        var result = await service.GetByDogAsync(setup.UserId, setup.DogId);

        Assert.True(result.Value!.Single(s => s.Id == withTrack.Id).HasGpsTrack);
        Assert.False(result.Value!.Single(s => s.Id == withoutTrack.Id).HasGpsTrack);
    }

    [Fact]
    public async Task GetByDog_ReturnsLengthAndSurfaceOfFirstTrack()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var withTrack = new Dogity.Domain.Training.TrainingSession { UserId = setup.UserId, DogId = setup.DogId, Date = today, DurationMinutes = 30 };
        var withoutTrack = new Dogity.Domain.Training.TrainingSession { UserId = setup.UserId, DogId = setup.DogId, Date = today.AddDays(-1), DurationMinutes = 30 };
        db.TrainingSessions.AddRange(withTrack, withoutTrack);
        db.GpsTracks.AddRange(
            new Dogity.Domain.Tracking.GpsTrack { TrainingSessionId = withTrack.Id, LengthMeters = 400, Surface = "Wiese", CreatedAt = DateTimeOffset.UtcNow.AddHours(-2) },
            new Dogity.Domain.Tracking.GpsTrack { TrainingSessionId = withTrack.Id, LengthMeters = 150, Surface = "Wald", CreatedAt = DateTimeOffset.UtcNow.AddHours(-1) });
        await db.SaveChangesAsync();

        var result = await service.GetByDogAsync(setup.UserId, setup.DogId);

        var mit = result.Value!.Single(s => s.Id == withTrack.Id);
        Assert.Equal(400, mit.TrackLengthMeters);
        Assert.Equal("Wiese", mit.TrackSurface);
        Assert.Equal(2, mit.TrackCount);
        var ohne = result.Value!.Single(s => s.Id == withoutTrack.Id);
        Assert.Null(ohne.TrackLengthMeters);
        Assert.Null(ohne.TrackSurface);
        Assert.Equal(0, ohne.TrackCount);
    }

    [Fact]
    public async Task Create_SameDayWithoutClientId_MergesIntoExistingSession()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var first = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));
        var second = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(null, 5, ExerciseDifficulty.Beginner, true, null, setup.FreeTextItemId, "Kopfarbeit ausprobieren")));

        // Zweiter Eintrag am selben Tag hängt sich an die bestehende Einheit
        // an (Tagebuch: EIN Feld pro Trainingstag), statt eine neue anzulegen.
        Assert.Equal(first.Value!.Id, second.Value!.Id);
        Assert.Equal(2, second.Value!.Exercises.Count);
        Assert.Equal(20, second.Value!.DurationMinutes); // 10 + 10 summiert
        Assert.Equal([4, 5], second.Value!.Exercises.Select(e => e.Rating)); // in der Reihenfolge des Eintragens

        var all = await service.GetByDogAsync(setup.UserId, setup.DogId);
        Assert.Single(all.Value!);
    }

    [Fact]
    public async Task Create_SameDayWithClientId_KeepsSeparateSession()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));
        // FahrteRecorder-Pfad: client-generierte Id (Offline-Idempotenz, der
        // GPS-Track referenziert genau diese Id) - darf NICHT gemergt werden.
        var withId = new CreateTrainingSessionRequest(
            setup.DogId, DateOnly.FromDateTime(DateTime.Today), 5, "Fährtenaufnahme", [], Id: Guid.NewGuid());
        var second = await service.CreateAsync(setup.UserId, withId);

        Assert.True(second.Succeeded);
        var all = await service.GetByDogAsync(setup.UserId, setup.DogId);
        Assert.Equal(2, all.Value!.Count);
    }

    [Fact]
    public async Task Create_SameDay_MergesNotes()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        await service.CreateAsync(setup.UserId, new CreateTrainingSessionRequest(
            setup.DogId, DateOnly.FromDateTime(DateTime.Today), 10, "Morgens gut drauf",
            [new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)]));
        var second = await service.CreateAsync(setup.UserId, new CreateTrainingSessionRequest(
            setup.DogId, DateOnly.FromDateTime(DateTime.Today), 10, "Abends müde",
            [new CreateTrainingExerciseRequest(null, 3, ExerciseDifficulty.Beginner, false, null, null, "Spaziergang")]));

        Assert.Equal("Morgens gut drauf\nAbends müde", second.Value!.Notes);
    }

    [Fact]
    public async Task UpdateSessionNotes_ByOwner_ChangesDayComment()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));

        var result = await service.UpdateSessionNotesAsync(setup.UserId, created.Value!.Id, "  Guter Tag  ");

        Assert.True(result.Succeeded);
        var reloaded = await service.GetByIdAsync(setup.UserId, created.Value!.Id);
        Assert.Equal("Guter Tag", reloaded.Value!.Notes);
    }

    [Fact]
    public async Task UpdateSessionNotes_ByOtherUser_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));

        var result = await service.UpdateSessionNotesAsync(Guid.NewGuid(), created.Value!.Id, "fremd");

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task UpdateExerciseNotes_ByOwner_ChangesNote()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, "alte Notiz", setup.CatalogItemId)));
        var exerciseId = Assert.Single(created.Value!.Exercises).Id;

        var result = await service.UpdateExerciseNotesAsync(setup.UserId, exerciseId, "  neue Notiz  ");

        Assert.True(result.Succeeded);
        var reloaded = await service.GetByIdAsync(setup.UserId, created.Value!.Id);
        Assert.Equal("neue Notiz", Assert.Single(reloaded.Value!.Exercises).Notes);
    }

    [Fact]
    public async Task UpdateExerciseNotes_EmptyString_ClearsNote()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, "eine Notiz", setup.CatalogItemId)));
        var exerciseId = Assert.Single(created.Value!.Exercises).Id;

        await service.UpdateExerciseNotesAsync(setup.UserId, exerciseId, "   ");

        var reloaded = await service.GetByIdAsync(setup.UserId, created.Value!.Id);
        Assert.Null(Assert.Single(reloaded.Value!.Exercises).Notes);
    }

    [Fact]
    public async Task UpdateExerciseNotes_ByOtherUser_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));
        var exerciseId = Assert.Single(created.Value!.Exercises).Id;

        var result = await service.UpdateExerciseNotesAsync(Guid.NewGuid(), exerciseId, "fremd");

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Create_CatalogExercise_LinkedToMatchingPlanItem_Succeeds()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));

        Assert.True(result.Succeeded);
        Assert.Equal(setup.CatalogItemId, Assert.Single(result.Value!.Exercises).TrainingPlanItemId);
    }

    // Legt eine Übung an und weist dem Hund einen Trainer zu; gibt Trainer-Id,
    // Session-Id und Übungs-Id für die Trainer-Bewertungstests zurück.
    private static async Task<(Guid TrainerId, Guid SessionId, Guid ExerciseId)> SetupTrainerAndExerciseAsync(
        TrainingService service, Dogity.Infrastructure.Persistence.ApplicationDbContext db, Setup setup)
    {
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));
        var trainerId = Guid.NewGuid();
        db.TrainerAssignments.Add(new TrainerAssignment
        {
            DogId = setup.DogId,
            TrainerId = trainerId,
            MemberId = setup.UserId,
            StartDate = DateOnly.FromDateTime(DateTime.Today)
        });
        await db.SaveChangesAsync();
        return (trainerId, created.Value!.Id, Assert.Single(created.Value.Exercises).Id);
    }

    [Fact]
    public async Task SetExerciseTrainerRating_AssignedTrainer_SetsRatingAndTrimmedNote()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        var result = await service.SetExerciseTrainerRatingAsync(trainerId, exerciseId, 5, "  Sauber ausgeführt  ");

        Assert.True(result.Succeeded);
        var reloaded = await service.GetByIdAsync(trainerId, sessionId);
        var saved = Assert.Single(reloaded.Value!.Exercises);
        Assert.Equal(5, saved.TrainerRating);
        Assert.Equal("Sauber ausgeführt", saved.TrainerNote);
    }

    [Fact]
    public async Task SetExerciseTrainerRating_OwnerNotAssignedTrainer_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (_, _, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        // Der Besitzer selbst darf keine Trainer-Bewertung setzen (bewertet über Rating).
        var result = await service.SetExerciseTrainerRatingAsync(setup.UserId, exerciseId, 4, null);

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task SetExerciseTrainerRating_RatingOutOfRange_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, _, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        var result = await service.SetExerciseTrainerRatingAsync(trainerId, exerciseId, 6, null);

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task GetSessionsToRate_ShowsSessionWithHandlerAndExercises_UntilFeedbackAndAllRated()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var service = new TrainingService(db, new FakeNotificationService(), lookup, new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
        var setup = await SetupPlanAsync(db);
        lookup.Register(setup.UserId, "max@dogity.test", "Max", "Mustermann");
        var (trainerId, sessionId, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        var before = await service.GetSessionsToRateAsync(trainerId);
        Assert.True(before.Succeeded);
        var session = Assert.Single(before.Value!);
        Assert.Equal(sessionId, session.SessionId);
        Assert.Equal("Bello", session.DogName);
        Assert.Equal("Max Mustermann", session.HandlerName);
        Assert.Null(session.TrainerFeedback);
        var ex = Assert.Single(session.Exercises);
        Assert.Equal(exerciseId, ex.ExerciseId);
        Assert.Null(ex.TrainerRating);

        // Feedback ist freiwillig: Sind alle Übungen bewertet, ist das Training
        // erledigt, auch ohne Gesamt-Feedback.
        await service.SetExerciseTrainerRatingAsync(trainerId, exerciseId, 4, null);
        var afterRating = await service.GetSessionsToRateAsync(trainerId);
        Assert.Empty(afterRating.Value!);
    }

    [Fact]
    public async Task GetSessionsToRate_GesamtFeedbackAllein_NimmtTrainingAusDerListe()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        Assert.Single((await service.GetSessionsToRateAsync(trainerId)).Value!);

        await service.SetFeedbackAsync(trainerId, sessionId, new SetFeedbackRequest("Gut gemacht."));

        Assert.Empty((await service.GetSessionsToRateAsync(trainerId)).Value!);
    }

    // ---- "Fertig" und "Passt so" ----

    [Fact]
    public async Task MarkSessionReviewed_AssignedTrainer_SetztZeitstempelUndNimmtTrainingAusDerListe()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        var result = await service.MarkSessionReviewedAsync(trainerId, sessionId);

        Assert.True(result.Succeeded);
        Assert.Empty((await service.GetSessionsToRateAsync(trainerId)).Value!);
        var reloaded = (await service.GetByIdAsync(setup.UserId, sessionId)).Value!;
        Assert.NotNull(reloaded.TrainerReviewedAt);
        // Weder Text noch Sterne entstehen durch "Fertig".
        Assert.Null(reloaded.TrainerFeedback);
        Assert.Null(Assert.Single(reloaded.Exercises, e => e.Id == exerciseId).TrainerRating);
    }

    [Fact]
    public async Task MarkSessionReviewed_ZweitesMal_BehaeltErstenZeitpunkt()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        await service.MarkSessionReviewedAsync(trainerId, sessionId);
        var erster = (await service.GetByIdAsync(setup.UserId, sessionId)).Value!.TrainerReviewedAt;

        await service.MarkSessionReviewedAsync(trainerId, sessionId);

        Assert.Equal(erster, (await service.GetByIdAsync(setup.UserId, sessionId)).Value!.TrainerReviewedAt);
    }

    [Fact]
    public async Task MarkSessionReviewed_Besitzerin_Fremder_Trainer_Und_Unbekanntes_Training_Scheitern()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (_, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);

        Assert.False((await service.MarkSessionReviewedAsync(setup.UserId, sessionId)).Succeeded);
        Assert.False((await service.MarkSessionReviewedAsync(Guid.NewGuid(), sessionId)).Succeeded);
        Assert.False((await service.MarkSessionReviewedAsync(Guid.NewGuid(), Guid.NewGuid())).Succeeded);
        Assert.Null((await service.GetByIdAsync(setup.UserId, sessionId)).Value!.TrainerReviewedAt);
    }

    [Fact]
    public async Task UnmarkSessionReviewed_NimmtAbhakenZurueck_UndTrainingIstWiederOffen()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        await service.MarkSessionReviewedAsync(trainerId, sessionId);

        var result = await service.UnmarkSessionReviewedAsync(trainerId, sessionId);

        Assert.True(result.Succeeded);
        Assert.Single((await service.GetSessionsToRateAsync(trainerId)).Value!);
        Assert.Null((await service.GetByIdAsync(setup.UserId, sessionId)).Value!.TrainerReviewedAt);
    }

    [Fact]
    public async Task UnmarkSessionReviewed_Besitzerin_Und_Fremder_Trainer_Scheitern()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        await service.MarkSessionReviewedAsync(trainerId, sessionId);

        Assert.False((await service.UnmarkSessionReviewedAsync(setup.UserId, sessionId)).Succeeded);
        Assert.False((await service.UnmarkSessionReviewedAsync(Guid.NewGuid(), sessionId)).Succeeded);
        Assert.NotNull((await service.GetByIdAsync(setup.UserId, sessionId)).Value!.TrainerReviewedAt);
    }

    [Fact]
    public async Task AcceptSelfRatings_UebernimmtSelbsteinschaetzung_ButUeberschreibtNichts()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, firstExerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);
        // Zweite Übung (Selbsteinschätzung 5), die die Trainer:in bereits anders bewertet hat.
        db.TrainingExercises.Add(new Dogity.Domain.Training.TrainingExercise
        {
            TrainingSessionId = sessionId, FreeTextLabel = "Platz", Rating = 5, TrainerRating = 2, TrainerNote = "Zu langsam",
        });
        await db.SaveChangesAsync();

        var result = await service.AcceptSelfRatingsAsync(trainerId, sessionId);

        Assert.True(result.Succeeded);
        var reloaded = (await service.GetByIdAsync(setup.UserId, sessionId)).Value!;
        Assert.Equal(3, reloaded.Exercises.Single(e => e.Id == firstExerciseId).TrainerRating);
        var vorhanden = reloaded.Exercises.Single(e => e.Id != firstExerciseId);
        Assert.Equal(2, vorhanden.TrainerRating);
        Assert.Equal("Zu langsam", vorhanden.TrainerNote);
        Assert.NotNull(reloaded.TrainerReviewedAt);
        Assert.Empty((await service.GetSessionsToRateAsync(trainerId)).Value!);
    }

    [Fact]
    public async Task AcceptSelfRatings_UebungOhneSelbsteinschaetzung_BleibtUnbewertet_TrainingTrotzdemAbgehakt()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        db.TrainingExercises.Add(new Dogity.Domain.Training.TrainingExercise
        {
            TrainingSessionId = sessionId, FreeTextLabel = "Fährte", Rating = 0,
        });
        await db.SaveChangesAsync();

        await service.AcceptSelfRatingsAsync(trainerId, sessionId);

        var reloaded = (await service.GetByIdAsync(setup.UserId, sessionId)).Value!;
        Assert.Null(reloaded.Exercises.Single(e => e.ExerciseName == "Fährte").TrainerRating);
        Assert.NotNull(reloaded.TrainerReviewedAt);
    }

    [Fact]
    public async Task AcceptSelfRatings_OhneUebungen_HaktNurAb()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (trainerId, _, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        var faehrte = new Dogity.Domain.Training.TrainingSession
        {
            UserId = setup.UserId, DogId = setup.DogId, Date = DateOnly.FromDateTime(DateTime.Today), DurationMinutes = 15,
        };
        db.TrainingSessions.Add(faehrte);
        await db.SaveChangesAsync();

        var result = await service.AcceptSelfRatingsAsync(trainerId, faehrte.Id);

        Assert.True(result.Succeeded);
        Assert.NotNull((await service.GetByIdAsync(setup.UserId, faehrte.Id)).Value!.TrainerReviewedAt);
    }

    [Fact]
    public async Task AcceptSelfRatings_LoestKeineBenachrichtigungAus_WieDasNormaleBewerten()
    {
        var db = InMemoryDbContext.Create();
        var notifications = new FakeNotificationService();
        var service = new TrainingService(db, notifications, new FakeUserLookupService(), new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
        var setup = await SetupPlanAsync(db);
        var (trainerId, sessionId, _) = await SetupTrainerAndExerciseAsync(service, db, setup);
        // Die Übung bleibt unbewertet, damit "Passt so" wirklich Sterne kopiert -
        // nur dieser Pfad könnte eine Benachrichtigung auslösen.
        var vorher = notifications.Created.Count;

        var result = await service.AcceptSelfRatingsAsync(trainerId, sessionId);

        Assert.True(result.Succeeded);
        var reloaded = (await service.GetByIdAsync(trainerId, sessionId)).Value!;
        Assert.Equal(3, Assert.Single(reloaded.Exercises).TrainerRating);
        Assert.Equal(vorher, notifications.Created.Count);
    }

    [Fact]
    public async Task AcceptSelfRatings_Besitzerin_Und_Fremder_Trainer_Scheitern_OhneAenderung()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var (_, sessionId, exerciseId) = await SetupTrainerAndExerciseAsync(service, db, setup);

        Assert.False((await service.AcceptSelfRatingsAsync(setup.UserId, sessionId)).Succeeded);
        Assert.False((await service.AcceptSelfRatingsAsync(Guid.NewGuid(), sessionId)).Succeeded);
        Assert.False((await service.AcceptSelfRatingsAsync(Guid.NewGuid(), Guid.NewGuid())).Succeeded);

        var reloaded = (await service.GetByIdAsync(setup.UserId, sessionId)).Value!;
        Assert.Null(reloaded.TrainerReviewedAt);
        Assert.Null(Assert.Single(reloaded.Exercises, e => e.Id == exerciseId).TrainerRating);
    }

    [Fact]
    public async Task GetSessionsToRate_ExcludesDogsWithoutTrainerAssignment()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        // Training anlegen, aber KEINE TrainerAssignment für den anfragenden Trainer.
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null, setup.CatalogItemId)));

        var result = await service.GetSessionsToRateAsync(Guid.NewGuid());

        Assert.True(result.Succeeded);
        Assert.Empty(result.Value!);
    }

    // ---- Trainingstag verschieben (MoveTrainingDayAsync) ----

    private static async Task<Guid> CreateSessionOnAsync(TrainingService service, Setup setup, DateOnly date)
    {
        var result = await service.CreateAsync(setup.UserId, new CreateTrainingSessionRequest(
            setup.DogId, date, 30, null,
            [new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null)]));
        Assert.True(result.Succeeded);
        return result.Value!.Id;
    }

    [Fact]
    public async Task MoveTrainingDay_MovesSessionToNewDay()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var sessionId = await CreateSessionOnAsync(service, setup, today);

        var moved = await service.MoveTrainingDayAsync(setup.UserId, sessionId, today.AddDays(-2));

        Assert.True(moved.Succeeded);
        Assert.Equal(today.AddDays(-2), moved.Value!.Date);
        // Übungen ziehen mit - verschoben wird das Training, nicht sein Inhalt.
        Assert.Single(moved.Value!.Exercises);

        var reloaded = await service.GetByIdAsync(setup.UserId, sessionId);
        Assert.Equal(today.AddDays(-2), reloaded.Value!.Date);
    }

    /// <summary>
    /// Der gespeicherte Wetterwert gehörte zum ALTEN Tag. Bliebe er stehen,
    /// zeigte das Tagebuch die Temperatur eines Tages, an dem gar nicht
    /// trainiert wurde - schlimmer als gar kein Wert.
    /// </summary>
    [Fact]
    public async Task MoveTrainingDay_DiscardsWeatherOfOldDay()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var sessionId = await CreateSessionOnAsync(service, setup, today);

        var stored = await db.TrainingSessions.FirstAsync(s => s.Id == sessionId);
        stored.TemperatureC = 21.5;
        stored.WeatherCode = 3;
        stored.WeatherFetchedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        var moved = await service.MoveTrainingDayAsync(setup.UserId, sessionId, today.AddDays(-5));

        Assert.True(moved.Succeeded);
        Assert.Null(moved.Value!.TemperatureC);
        Assert.Null(moved.Value!.WeatherCode);
    }

    /// <summary>
    /// Auf einem Tag, an dem schon trainiert wurde, dürfen beide Einheiten
    /// bestehen bleiben: das Tagebuch fasst sie in EINER Tages-Karte zusammen,
    /// ein Verschmelzen wäre dagegen nicht rückgängig zu machen.
    /// </summary>
    [Fact]
    public async Task MoveTrainingDay_OntoDayWithExistingSession_KeepsBoth()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var target = today.AddDays(-1);
        var existingId = await CreateSessionOnAsync(service, setup, target);
        var movedId = await CreateSessionOnAsync(service, setup, today);

        var moved = await service.MoveTrainingDayAsync(setup.UserId, movedId, target);

        Assert.True(moved.Succeeded);
        var all = await service.GetByDogAsync(setup.UserId, setup.DogId);
        Assert.Equal(2, all.Value!.Count);
        Assert.All(all.Value!, s => Assert.Equal(target, s.Date));
        Assert.Contains(all.Value!, s => s.Id == existingId);
    }

    /// <summary>
    /// An einem Tag mit Fährte liegen zwei Einheiten (Fährtenaufnahmen bekommen
    /// wegen der Offline-Warteschlange eine eigene, siehe CreateAsync
    /// "Tages-Zusammenfassung"). Bliebe eine davon liegen, wäre der
    /// Trainingstag auseinandergerissen.
    /// </summary>
    [Fact]
    public async Task MoveTrainingDay_TakesEverySessionOfThatDayAlong()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);

        var sessionId = await CreateSessionOnAsync(service, setup, today);
        // Zweite Einheit am selben Tag - mit eigener Id, wie eine Fährtenaufnahme.
        var trackSession = await service.CreateAsync(setup.UserId, new CreateTrainingSessionRequest(
            setup.DogId, today, 20, null,
            [new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null)],
            Id: Guid.NewGuid()));
        Assert.True(trackSession.Succeeded);

        var moved = await service.MoveTrainingDayAsync(setup.UserId, sessionId, today.AddDays(-3));

        Assert.True(moved.Succeeded);
        var all = await service.GetByDogAsync(setup.UserId, setup.DogId);
        Assert.Equal(2, all.Value!.Count);
        Assert.All(all.Value!, s => Assert.Equal(today.AddDays(-3), s.Date));
    }

    [Fact]
    public async Task MoveTrainingDay_RejectsEmptyDateAndForeignSession()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var sessionId = await CreateSessionOnAsync(service, setup, DateOnly.FromDateTime(DateTime.Today));

        var empty = await service.MoveTrainingDayAsync(setup.UserId, sessionId, default);
        Assert.False(empty.Succeeded);

        // Fremder Nutzer ohne Zugriff auf den Hund.
        var foreign = await service.MoveTrainingDayAsync(Guid.NewGuid(), sessionId, DateOnly.FromDateTime(DateTime.Today.AddDays(-1)));
        Assert.False(foreign.Succeeded);
    }

    // ---- Dauer des Trainingstags (SetDayDurationAsync) ----

    private static async Task<Guid> CreateSecondSessionAsync(TrainingService service, Setup setup, DateOnly date, int minuten)
    {
        // Zweite Einheit am selben Tag - mit eigener Id, wie eine Fährtenaufnahme.
        var result = await service.CreateAsync(setup.UserId, new CreateTrainingSessionRequest(
            setup.DogId, date, minuten, null, [], Id: Guid.NewGuid()));
        Assert.True(result.Succeeded);
        return result.Value!.Id;
    }

    [Fact]
    public async Task SetDayDuration_OneSession_TakesNewDuration()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var sessionId = await CreateSessionOnAsync(service, setup, DateOnly.FromDateTime(DateTime.Today));

        var result = await service.SetDayDurationAsync(setup.UserId, sessionId, 45);

        Assert.True(result.Succeeded);
        Assert.Equal(45, result.Value!.DurationMinutes);
        Assert.Equal(45, (await service.GetByIdAsync(setup.UserId, sessionId)).Value!.DurationMinutes);
    }

    /// <summary>
    /// Die Tagessumme ist das, was man sieht: die andere Einheit behält ihre
    /// 20 Minuten, die angesprochene bekommt den Rest.
    /// </summary>
    [Fact]
    public async Task SetDayDuration_TwoSessions_KeepsSplitAndHitsSum()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var sessionId = await CreateSessionOnAsync(service, setup, today);
        var otherId = await CreateSecondSessionAsync(service, setup, today, 20);

        var result = await service.SetDayDurationAsync(setup.UserId, sessionId, 50);

        Assert.True(result.Succeeded);
        Assert.Equal(30, result.Value!.DurationMinutes);
        var all = (await service.GetByDogAsync(setup.UserId, setup.DogId)).Value!;
        Assert.Equal(20, all.Single(s => s.Id == otherId).DurationMinutes);
        Assert.Equal(50, all.Sum(s => s.DurationMinutes));
    }

    [Fact]
    public async Task SetDayDuration_RestBelowOne_FallsBackToZeroForOthers()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var today = DateOnly.FromDateTime(DateTime.Today);
        var sessionId = await CreateSessionOnAsync(service, setup, today);
        var otherId = await CreateSecondSessionAsync(service, setup, today, 20);

        // 15 < 20 der anderen Einheit: sie geht auf 0, die angesprochene trägt alles.
        var result = await service.SetDayDurationAsync(setup.UserId, sessionId, 15);

        Assert.True(result.Succeeded);
        Assert.Equal(15, result.Value!.DurationMinutes);
        var all = (await service.GetByDogAsync(setup.UserId, setup.DogId)).Value!;
        Assert.Equal(0, all.Single(s => s.Id == otherId).DurationMinutes);
        Assert.Equal(15, all.Sum(s => s.DurationMinutes));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-5)]
    [InlineData(601)]
    public async Task SetDayDuration_OutOfRange_IsRejectedAndChangesNothing(int minuten)
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var sessionId = await CreateSessionOnAsync(service, setup, DateOnly.FromDateTime(DateTime.Today));

        var result = await service.SetDayDurationAsync(setup.UserId, sessionId, minuten);

        Assert.False(result.Succeeded);
        Assert.False(result.IsNotFound);
        Assert.Equal(30, (await service.GetByIdAsync(setup.UserId, sessionId)).Value!.DurationMinutes);
    }

    [Fact]
    public async Task SetDayDuration_Limits_AreAccepted()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var sessionId = await CreateSessionOnAsync(service, setup, DateOnly.FromDateTime(DateTime.Today));

        Assert.True((await service.SetDayDurationAsync(setup.UserId, sessionId, 1)).Succeeded);
        Assert.True((await service.SetDayDurationAsync(setup.UserId, sessionId, TrainingService.MaxDauerMinuten)).Succeeded);
    }

    [Fact]
    public async Task SetDayDuration_ForeignUser_GetsNotFound()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var sessionId = await CreateSessionOnAsync(service, setup, DateOnly.FromDateTime(DateTime.Today));

        var result = await service.SetDayDurationAsync(Guid.NewGuid(), sessionId, 10);

        Assert.True(result.IsNotFound);
        Assert.Equal(30, (await service.GetByIdAsync(setup.UserId, sessionId)).Value!.DurationMinutes);
    }

    // --- Nachträgliches Korrigieren einer erfassten Übung -----------------
    // Bis dahin ließ sich nur die Notiz ändern; ein Vertipper in der Bewertung
    // bedeutete: ganzen Trainingstag löschen und neu erfassen.

    [Fact]
    public async Task UpdateExercise_ChangesRatingSuccessAndNotes()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var created = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 2, ExerciseDifficulty.Beginner, false, "erster Versuch")));
        var exerciseId = created.Value!.Exercises.Single().Id;

        var result = await service.UpdateExerciseAsync(setup.UserId, exerciseId,
            new UpdateTrainingExerciseRequest(5, true, "doch geklappt"));

        Assert.True(result.Succeeded);
        var updated = result.Value!.Exercises.Single();
        Assert.Equal(5, updated.Rating);
        Assert.True(updated.Success);
        Assert.Equal("doch geklappt", updated.Notes);
    }

    [Fact]
    public async Task UpdateExercise_RecomputesMasteryInsteadOfDoubleCounting()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 2, ExerciseDifficulty.Beginner, false, null)));
        var exerciseId = (await db.TrainingExercises.SingleAsync()).Id;

        await service.UpdateExerciseAsync(setup.UserId, exerciseId,
            new UpdateTrainingExerciseRequest(5, true, null));

        // Genau EIN Training in der Historie - der Zustand muss aussehen, als
        // wäre von Anfang an eine 5 eingetragen worden. Würde die Korrektur
        // einfach oben draufgerechnet, stünde hier SessionCount 2.
        var mastery = await db.ExerciseMasteries.SingleAsync(m => m.ExerciseId == setup.CatalogExerciseId);
        Assert.Equal(1, mastery.SessionCount);
        Assert.Equal(5, mastery.RecentAvgRating);
        Assert.Equal(2, mastery.Box);
    }

    [Fact]
    public async Task UpdateExercise_KeepsManualPriority()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null)));
        var mastery = await db.ExerciseMasteries.SingleAsync();
        mastery.ManualPriority = 2;
        await db.SaveChangesAsync();
        var exerciseId = (await db.TrainingExercises.SingleAsync()).Id;

        await service.UpdateExerciseAsync(setup.UserId, exerciseId,
            new UpdateTrainingExerciseRequest(1, false, null));

        // "Diese Übung mehr üben" ist eine Entscheidung des Nutzers und darf
        // durch eine Korrektur der Bewertung nicht verlorengehen.
        Assert.Equal(2, (await db.ExerciseMasteries.SingleAsync()).ManualPriority);
    }

    [Fact]
    public async Task UpdateExercise_InvalidRating_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null)));
        var exerciseId = (await db.TrainingExercises.SingleAsync()).Id;

        var result = await service.UpdateExerciseAsync(setup.UserId, exerciseId,
            new UpdateTrainingExerciseRequest(6, true, null));

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task UpdateExercise_WithoutDogAccess_Fails()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 3, ExerciseDifficulty.Beginner, true, null)));
        var exerciseId = (await db.TrainingExercises.SingleAsync()).Id;

        var result = await service.UpdateExerciseAsync(Guid.NewGuid(), exerciseId,
            new UpdateTrainingExerciseRequest(5, true, null));

        Assert.False(result.Succeeded);
    }

    [Fact]
    public async Task Create_WithStartTimeAndLocation_StoresThem()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        // Ort und Uhrzeit gleich beim Erfassen - das Formular bot das vorher
        // nicht an, der Server nimmt es seit jeher entgegen.
        var request = new CreateTrainingSessionRequest(
            setup.DogId,
            DateOnly.FromDateTime(DateTime.Today),
            10,
            null,
            [new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, "sauber")],
            StartTime: new TimeOnly(17, 30),
            Latitude: 53.55,
            Longitude: 9.99,
            LocationName: "Hundeplatz Nord");

        var result = await service.CreateAsync(setup.UserId, request);

        Assert.True(result.Succeeded);
        var session = result.Value!;
        Assert.Equal(new TimeOnly(17, 30), session.StartTime);
        Assert.Equal("Hundeplatz Nord", session.LocationName);
        Assert.Equal("sauber", session.Exercises.Single().Notes);
    }

    // --- Zu lange Texte (Prüfung 2026-09-28) --------------------------------

    [Fact]
    public async Task Create_ZuLangerKommentarZurUebung_WirdMitMeldungAbgelehnt()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, new string('x', 2001))));

        Assert.False(result.Succeeded);
        Assert.Contains("zu lang", result.Errors[0]);
        Assert.Empty(db.TrainingSessions);
    }

    [Fact]
    public async Task Create_TagesKommentarWuerdeZusammenZuLang_LegtEigeneEinheitAnStattAbzulehnen()
    {
        // Jeder Teil passt für sich, zusammen am selben Tag nicht mehr. Eine
        // Ablehnung wäre für einen Eintrag aus der Offline-Warteschlange
        // endgültig - das ganze Training wäre weg.
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        Assert.True((await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with { Notes = new string('a', 3000) })).Succeeded);

        var result = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with { Notes = new string('b', 1500) });

        Assert.True(result.Succeeded);
        var einheiten = db.TrainingSessions.OrderBy(s => s.CreatedAt).ToList();
        Assert.Equal(2, einheiten.Count);
        Assert.Equal(new string('a', 3000), einheiten[0].Notes);
        Assert.Equal(new string('b', 1500), einheiten[1].Notes);
        Assert.Single(db.TrainingExercises.Where(e => e.TrainingSessionId == einheiten[1].Id));
    }

    [Fact]
    public async Task Create_TagesKommentarPasstZusammen_WirdWieBisherAngehaengt()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with { Notes = "morgens" });

        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with { Notes = "abends" });

        Assert.Equal("morgens\nabends", db.TrainingSessions.Single().Notes);
    }

    [Fact]
    public async Task UpdateSessionNotes_ZuLang_WirdAbgelehnt()
    {
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        var angelegt = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId,
            new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null)));

        var result = await service.UpdateSessionNotesAsync(setup.UserId, angelegt.Value!.Id, new string('x', 4001));

        Assert.False(result.Succeeded);
        Assert.True((await service.UpdateSessionNotesAsync(setup.UserId, angelegt.Value!.Id, "  " + new string('x', 4000) + "  ")).Succeeded);
    }
    /// <summary>Merkt sich, für welche Einheiten das Wetter angefordert wurde.</summary>
    private sealed class MerkendeWetterAnreicherung : Dogity.Application.Weather.IWeatherEnrichmentService
    {
        public List<(Guid SessionId, double? Lat, TimeOnly? Zeit)> Aufrufe { get; } = [];

        public Task EnqueueTrackAsync(Dogity.Domain.Tracking.GpsTrack track, CancellationToken ct = default) => Task.CompletedTask;

        public Task EnrichTrackAsync(Dogity.Domain.Tracking.GpsTrack track, CancellationToken ct = default) => Task.CompletedTask;

        public void EnqueueSession(Dogity.Domain.Training.TrainingSession session)
        {
            Aufrufe.Add((session.Id, session.Latitude, session.StartTime));
        }
    }

    private static TrainingService MakeServiceMitWetter(out Dogity.Infrastructure.Persistence.ApplicationDbContext db, out MerkendeWetterAnreicherung wetter)
    {
        db = InMemoryDbContext.Create();
        wetter = new MerkendeWetterAnreicherung();
        return new TrainingService(db, new FakeNotificationService(), new FakeUserLookupService(), new ExerciseMasteryService(db), wetter, TimeProvider.System);
    }

    [Fact]
    public async Task Create_SameDay_TagOhneOrt_BekommtOrtZeitUndKoordinatenUndWetter()
    {
        // Fehlerbild: Der Tag begann mit einer Einheit ohne Ort (z.B. durch
        // eine gelegte Fährte); das Training mit Ort und Zeit wurde angehängt,
        // Ort/Zeit gingen verloren und damit auch das Wetter.
        var service = MakeServiceMitWetter(out var db, out var wetter);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        var erste = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung));
        wetter.Aufrufe.Clear(); // der Neu-Anlegen-Zweig fragt immer an; die Anreicherung selbst prüft Ort+Zeit

        var zweite = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(18, 30),
            Latitude = 52.5,
            Longitude = 13.4,
            LocationName = "  Hundewiese  "
        });

        Assert.Equal(erste.Value!.Id, zweite.Value!.Id);
        Assert.Equal(new TimeOnly(18, 30), zweite.Value!.StartTime);
        Assert.Equal(52.5, zweite.Value!.Latitude);
        Assert.Equal(13.4, zweite.Value!.Longitude);
        Assert.Equal("Hundewiese", zweite.Value!.LocationName);
        var aufruf = Assert.Single(wetter.Aufrufe);
        Assert.Equal(erste.Value!.Id, aufruf.SessionId);
        Assert.Equal(52.5, aufruf.Lat);
        Assert.Equal(new TimeOnly(18, 30), aufruf.Zeit);
    }

    [Fact]
    public async Task Create_SameDay_TagMitOrtUndZeit_BehaeltSeineWerteUndFordertKeinWetterAn()
    {
        var service = MakeServiceMitWetter(out var db, out var wetter);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(8, 0),
            Latitude = 48.1,
            Longitude = 11.5,
            LocationName = "Waldweg"
        });
        wetter.Aufrufe.Clear();

        var zweite = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(19, 0),
            Latitude = 52.5,
            Longitude = 13.4,
            LocationName = "Hundewiese"
        });

        Assert.Equal(new TimeOnly(8, 0), zweite.Value!.StartTime);
        Assert.Equal(48.1, zweite.Value!.Latitude);
        Assert.Equal(11.5, zweite.Value!.Longitude);
        Assert.Equal("Waldweg", zweite.Value!.LocationName);
        Assert.Empty(wetter.Aufrufe);
    }

    [Fact]
    public async Task Create_SameDay_TagMitOrtAberOhneZeit_UebernimmtNurDieZeitUndHaeltDenOrt()
    {
        var service = MakeServiceMitWetter(out var db, out var wetter);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            Latitude = 48.1,
            Longitude = 11.5,
            LocationName = "Waldweg"
        });
        wetter.Aufrufe.Clear();

        var zweite = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(19, 0),
            Latitude = 52.5,
            Longitude = 13.4,
            LocationName = "Hundewiese"
        });

        Assert.Equal(new TimeOnly(19, 0), zweite.Value!.StartTime);
        Assert.Equal("Waldweg", zweite.Value!.LocationName);
        Assert.Equal(48.1, zweite.Value!.Latitude);
        // Erstmals Ort UND Zeit zusammen -> Wetter wird angefordert.
        Assert.Single(wetter.Aufrufe);
    }

    [Fact]
    public async Task Create_SameDay_TagMitNamenAberOhneKoordinaten_BekommtKoordinatenUndWetterUndHaeltDenNamen()
    {
        // Mischfall: Der Tag kennt nur einen Ortsnamen. Die Koordinaten der
        // Anfrage müssen trotzdem übernommen werden, sonst fehlt das Wetter.
        var service = MakeServiceMitWetter(out var db, out var wetter);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(8, 0),
            LocationName = "Waldweg"
        });
        wetter.Aufrufe.Clear();

        var zweite = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            Latitude = 52.5,
            Longitude = 13.4,
            LocationName = "Hundewiese"
        });

        Assert.Equal("Waldweg", zweite.Value!.LocationName);
        Assert.Equal(new TimeOnly(8, 0), zweite.Value!.StartTime);
        Assert.Equal(52.5, zweite.Value!.Latitude);
        Assert.Equal(13.4, zweite.Value!.Longitude);
        var aufruf = Assert.Single(wetter.Aufrufe);
        Assert.Equal(52.5, aufruf.Lat);
    }

    [Fact]
    public async Task Create_SameDay_TagMitKoordinatenAberOhneNamen_BekommtNamenUndHaeltKoordinaten()
    {
        var service = MakeServiceMitWetter(out var db, out var wetter);
        var setup = await SetupPlanAsync(db);
        var uebung = new CreateTrainingExerciseRequest(setup.CatalogExerciseId, 4, ExerciseDifficulty.Beginner, true, null);
        await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            StartTime = new TimeOnly(8, 0),
            Latitude = 48.1,
            Longitude = 11.5
        });
        wetter.Aufrufe.Clear();

        var zweite = await service.CreateAsync(setup.UserId, MakeRequest(setup.DogId, uebung) with
        {
            Latitude = 52.5,
            Longitude = 13.4,
            LocationName = " Hundewiese "
        });

        Assert.Equal("Hundewiese", zweite.Value!.LocationName);
        Assert.Equal(48.1, zweite.Value!.Latitude);
        Assert.Equal(11.5, zweite.Value!.Longitude);
        // Nur der Name kam neu dazu - am Wetter ändert das nichts.
        Assert.Empty(wetter.Aufrufe);
    }

    [Fact]
    public async Task GetOpenFeedback_FremderHundImAufruf_LiefertNichts()
    {
        // Die übergebenen Ids sind keine Berechtigung: Wer nicht Besitzer:in
        // des Hundes ist, sieht dessen Feedback auch dann nicht, wenn er die
        // Id mitschickt.
        var service = MakeService(out var db);
        var setup = await SetupPlanAsync(db);
        db.TrainingSessions.Add(new Dogity.Domain.Training.TrainingSession
        {
            UserId = setup.UserId, DogId = setup.DogId, Date = DateOnly.FromDateTime(DateTime.Today), DurationMinutes = 10,
            TrainerFeedback = "Schön gearbeitet.", FeedbackByTrainerId = Guid.NewGuid(), FeedbackAt = DateTimeOffset.UtcNow
        });
        await db.SaveChangesAsync();

        var fremd = await service.GetOpenFeedbackAsync(Guid.NewGuid(), [setup.DogId]);
        var eigen = await service.GetOpenFeedbackAsync(setup.UserId, [setup.DogId]);

        Assert.True(fremd.Succeeded);
        Assert.Empty(fremd.Value!);
        Assert.Single(eigen.Value!);
    }
}
