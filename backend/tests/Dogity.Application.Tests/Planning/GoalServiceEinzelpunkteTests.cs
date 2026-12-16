using Dogity.Application.Planning;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Dogs;
using Dogity.Domain.Planning;
using Dogity.Domain.Sports;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Planning;

/// <summary>Punkte je Übung im Prüfungsergebnis (Paket PE1): Eingabe, Summe, Rechte, Kopie vom Verein.</summary>
public class GoalServiceEinzelpunkteTests
{
    private static readonly DateTimeOffset Jetzt = new(2026, 12, 16, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Tag = new(2026, 10, 12);

    private sealed class FesteUhr : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    private sealed record Setup(Guid OwnerId, Guid DogId, Guid GoalId, Guid[] Uebungen, Guid OhnePunkte);

    private static async Task<(GoalService Service, ApplicationDbContext Db, Setup S)> AufbauAsync(int? gesamt = null)
    {
        var db = InMemoryDbContext.Create();
        var service = new GoalService(db, new FesteUhr(), new FakeNotificationService(), new ExerciseMasteryService(db));
        var ownerId = Guid.NewGuid();
        var sport = new Sport { Code = "X", Name = "Sport X" };
        var dog = new Dog { Name = "Bello" };
        var regulation = new Regulation { SportId = sport.Id, Name = "Prüfung A" };
        var version = new RegulationVersion { RegulationId = regulation.Id, VersionLabel = "v", ValidFrom = new DateOnly(2025, 1, 1) };
        db.AddRange(sport, dog, regulation, version);
        db.DogOwners.Add(new DogOwner { DogId = dog.Id, UserId = ownerId, Role = DogOwnerRole.Owner });
        var ids = new List<Guid>();
        foreach (var (name, max, order) in new[] { ("Sitz", 30, 1), ("Platz", 40, 2), ("Fuß", 30, 3), ("Teil B", 0, 4) })
        {
            var e = new Exercise { Name = name, SportId = sport.Id, Difficulty = ExerciseDifficulty.Beginner };
            var re = new RegulationExercise { RegulationVersionId = version.Id, ExerciseId = e.Id, MaxPoints = max, SortOrder = order };
            db.AddRange(e, re);
            ids.Add(re.Id);
        }
        var goal = new Goal
        {
            DogId = dog.Id, SportId = sport.Id, RegulationId = regulation.Id, TargetDate = Tag,
            Status = GoalStatus.Achieved, ExamDate = Tag, ExamScore = gesamt, CreatedAt = Jetzt.AddDays(-70),
        };
        goal.TrainingPlan = new TrainingPlan { GoalId = goal.Id, Goal = goal };
        db.Goals.Add(goal);
        await db.SaveChangesAsync();
        return (service, db, new Setup(ownerId, dog.Id, goal.Id, ids.Take(3).ToArray(), ids[3]));
    }

    [Fact]
    public async Task Get_ZeigtNurUebungenMitPunkten()
    {
        var (service, _, s) = await AufbauAsync();
        var r = await service.GetUebungsergebnisseAsync(s.OwnerId, s.GoalId);
        Assert.True(r.Succeeded);
        Assert.Equal(3, r.Value!.Uebungen.Count);
        Assert.DoesNotContain(r.Value.Uebungen, u => u.RegulationExerciseId == s.OhnePunkte);
        Assert.Equal(["Sitz", "Platz", "Fuß"], r.Value.Uebungen.Select(u => u.Name));
    }

    [Fact]
    public async Task Set_AlleEingetragenUndGesamtLeer_SetztSumme()
    {
        var (service, db, s) = await AufbauAsync();
        var r = await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId,
            new SetUebungsergebnisseRequest([new(s.Uebungen[0], 25), new(s.Uebungen[1], 30), new(s.Uebungen[2], 20)]));
        Assert.True(r.Succeeded);
        Assert.Equal(75, (await db.Goals.FindAsync(s.GoalId))!.ExamScore);
        Assert.Equal(3, await db.GoalExerciseScores.CountAsync());
    }

    [Fact]
    public async Task Set_NurTeilweiseOderGesamtVorhanden_LaesstGesamtUnberuehrt()
    {
        var (service, db, s) = await AufbauAsync();
        await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], 25)]));
        Assert.Null((await db.Goals.FindAsync(s.GoalId))!.ExamScore);

        var (service2, db2, s2) = await AufbauAsync(gesamt: 89);
        await service2.SetUebungsergebnisseAsync(s2.OwnerId, s2.GoalId,
            new SetUebungsergebnisseRequest([new(s2.Uebungen[0], 25), new(s2.Uebungen[1], 30), new(s2.Uebungen[2], 20)]));
        Assert.Equal(89, (await db2.Goals.FindAsync(s2.GoalId))!.ExamScore);
    }

    [Fact]
    public async Task Set_ErsetztUndLoeschtWeich()
    {
        var (service, db, s) = await AufbauAsync();
        await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], 25), new(s.Uebungen[1], 30)]));
        await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[1], 31)]));
        var r = await service.GetUebungsergebnisseAsync(s.OwnerId, s.GoalId);
        Assert.Equal([new UebungsPunkteDto(s.Uebungen[1], 31)], r.Value!.Punkte);
        Assert.Equal(2, await db.GoalExerciseScores.IgnoreQueryFilters().CountAsync());
    }

    [Fact]
    public async Task Set_UngueltigeEingabenWerdenAbgelehnt()
    {
        var (service, _, s) = await AufbauAsync();
        Assert.False((await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], 31)]))).Succeeded);
        Assert.False((await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], -1)]))).Succeeded);
        Assert.False((await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.OhnePunkte, 0)]))).Succeeded);
        Assert.False((await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(Guid.NewGuid(), 1)]))).Succeeded);
        Assert.False((await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], 1), new(s.Uebungen[0], 2)]))).Succeeded);
    }

    [Fact]
    public async Task Fremde_BekommenNichtGefunden()
    {
        var (service, _, s) = await AufbauAsync();
        var fremd = Guid.NewGuid();
        Assert.True((await service.GetUebungsergebnisseAsync(fremd, s.GoalId)).IsNotFound);
        Assert.False((await service.SetUebungsergebnisseAsync(fremd, s.GoalId, new SetUebungsergebnisseRequest([]))).Succeeded);
    }

    [Fact]
    public async Task Verein_KopiertNurWennFamilieNichtsGeaendertHat_UndNimmtZurueck()
    {
        var (service, db, s) = await AufbauAsync(gesamt: 80);
        var punkte = new List<UebungsPunkteDto> { new(s.Uebungen[0], 25) };

        await service.SetzeVereinsEinzelpunkteAsync(s.GoalId, s.DogId, Tag, 70, 70, punkte); // Familie hat 80 -> unberührt
        await db.SaveChangesAsync();
        Assert.Empty(await db.GoalExerciseScores.ToListAsync());

        await service.SetzeVereinsEinzelpunkteAsync(s.GoalId, s.DogId, Tag, 80, 80, punkte);
        await db.SaveChangesAsync();
        Assert.Single(await db.GoalExerciseScores.ToListAsync());

        await service.ZieheVereinsergebnisNachAsync(s.GoalId, s.DogId, new VereinsErgebnis(Tag, 80, null), null, false);
        await db.SaveChangesAsync();
        Assert.Empty(await db.GoalExerciseScores.ToListAsync());
    }

    // ------------------------------------------------------------ Plan und Prüfungsreife

    [Theory]
    [InlineData(0, 18, 30, 2)]   // 60 % -> +2
    [InlineData(0, 21, 30, 1)]   // 70 % -> +1
    [InlineData(0, 24, 30, 0)]   // 80 % -> nichts
    [InlineData(3, 18, 30, 3)]   // von Hand gesetzt gewinnt
    [InlineData(-1, 18, 30, -1)] // auch "weniger üben"
    public void Prioritaet_SchwaecheHebtAn_ManuelleGewichtungGewinnt(int manuell, int punkte, int max, int erwartet) =>
        Assert.Equal(erwartet, PruefungsEinzelpunkte.Prioritaet(manuell, new LetzteUebungsPunkte(Tag, punkte, max)));

    [Fact]
    public async Task Letzte_NimmtJuengstesErgebnisDerLetzten12Monate()
    {
        var (service, db, s) = await AufbauAsync();
        await service.SetUebungsergebnisseAsync(s.OwnerId, s.GoalId, new SetUebungsergebnisseRequest([new(s.Uebungen[0], 18)]));
        var exerciseId = (await db.RegulationExercises.SingleAsync(re => re.Id == s.Uebungen[0])).ExerciseId;

        var letzte = await PruefungsEinzelpunkte.LetzteAsync(db, [s.DogId], new DateOnly(2026, 12, 16), default);
        Assert.Equal(new LetzteUebungsPunkte(Tag, 18, 30), letzte[(s.DogId, exerciseId)]);

        Assert.Empty(await PruefungsEinzelpunkte.LetzteAsync(db, [s.DogId], new DateOnly(2027, 10, 13), default)); // Tag liegt über 12 Monate zurück
    }

    [Fact]
    public async Task Plan_SchwachesPruefungsergebnisHebtUebungAnDieWoche()
    {
        var schwach = new AdaptiveCandidate(Guid.NewGuid(), "Schwach", ExerciseDifficulty.Beginner, 5, 4.0, null,
            PruefungsEinzelpunkte.Prioritaet(0, new LetzteUebungsPunkte(Tag, 18, 30)));
        var normal = new AdaptiveCandidate(Guid.NewGuid(), "Normal", ExerciseDifficulty.Beginner, 5, 4.0, null,
            PruefungsEinzelpunkte.Prioritaet(0, null));
        var woche = AdaptivePlanGenerator.GenerateWeek(new DateOnly(2026, 12, 16), 1, [normal, schwach], new AdaptivePlanConfig(1, 1));
        Assert.Equal(schwach.ExerciseId, Assert.Single(woche).ExerciseId);
        await Task.CompletedTask;
    }

    [Fact]
    public void Pruefungsreife_TraegtLetztesPruefungsergebnisDerUebung()
    {
        var letzte = new LetzteUebungsPunkte(Tag, 18, 30);
        var dto = Pruefungsreife.Bewerte(new ReifeUebung(Guid.NewGuid(), "Sitz", null, true, 30, 5, 3, 4.0, new DateOnly(2026, 12, 10), letzte),
            new DateOnly(2026, 12, 16), []);
        Assert.Equal(letzte, dto.LetztePruefung);
        var offen = Pruefungsreife.Bewerte(new ReifeUebung(Guid.NewGuid(), "Platz", null, true, 30, 0, 1, 0, null, letzte), new DateOnly(2026, 12, 16), []);
        Assert.Equal(letzte, offen.LetztePruefung);
    }
}
