using Dogity.Application.Planning;
using Dogity.Application.Tests.TestSupport;
using Dogity.Application.Training;
using Dogity.Domain.Dogs;
using Dogity.Domain.Sports;
using Dogity.Domain.Training;

namespace Dogity.Application.Tests.Training;

/// <summary>Die Grundlage für "Lange nicht geübt": Tage und letzter Tag je Übung, mit den Rechten des Tagebuchs.</summary>
public class UebungsVerlaufTests
{
    [Fact]
    public async Task Verlauf_ZaehltTageJeUebung_OhneGeloeschte_NurMitZugriff()
    {
        var db = InMemoryDbContext.Create();
        var dienst = new TrainingService(db, new FakeNotificationService(), new FakeUserLookupService(), new ExerciseMasteryService(db), new FakeWeatherEnrichmentService(), TimeProvider.System);
        var userId = Guid.NewGuid();
        var hund = new Dog { Name = "Bello" };
        var sitz = new Exercise { Name = "Sitz", NameEn = "Sit" };
        var weg = new Exercise { Name = "Weg", DeletedAt = DateTimeOffset.UtcNow };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = userId });
        db.Exercises.AddRange(sitz, weg);
        void Einheit(int tag, params TrainingExercise[] uebungen)
        {
            var einheit = new TrainingSession { DogId = hund.Id, UserId = userId, Date = new DateOnly(2026, 5, tag), DurationMinutes = 30 };
            foreach (var u in uebungen)
                einheit.Exercises.Add(u);
            db.TrainingSessions.Add(einheit);
        }
        Einheit(1, new TrainingExercise { ExerciseId = sitz.Id }, new TrainingExercise { ExerciseId = weg.Id }, new TrainingExercise { FreeTextLabel = "leine" });
        Einheit(3, new TrainingExercise { ExerciseId = sitz.Id }, new TrainingExercise { ExerciseId = sitz.Id }, new TrainingExercise { FreeTextLabel = "Leine" });
        await db.SaveChangesAsync();

        var verlauf = (await dienst.GetUebungsVerlaufAsync(userId, hund.Id)).Value!;

        Assert.Equal(
            [
                new UebungsVerlaufDto(null, "Leine", null, 2, new DateOnly(2026, 5, 3)),
                new UebungsVerlaufDto(sitz.Id, "Sitz", "Sit", 2, new DateOnly(2026, 5, 3)),
            ],
            verlauf.OrderBy(u => u.Name));
        Assert.True((await dienst.GetUebungsVerlaufAsync(Guid.NewGuid(), hund.Id)).IsNotFound);
    }
}
