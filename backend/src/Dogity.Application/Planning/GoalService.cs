using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Dogs;
using Dogity.Application.Notifications;
using Dogity.Application.Training;
using Dogity.Domain.Dogs;
using Dogity.Domain.Planning;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Planning;

/// <summary>
/// Use Cases für die Zielplanung (siehe FEATURE_MODULE.md "Planning").
/// Erzeugt beim Anlegen eines Ziels automatisch einen Trainingsplan
/// (siehe <see cref="TrainingPlanGenerator"/>) und erlaubt ihn danach
/// manuell zu erweitern (AddPlanItemAsync/RemovePlanItemAsync). Zugriff ist
/// immer auf Ziele beschränkt, deren Hund dem aufrufenden Benutzer
/// zugeordnet ist.
/// </summary>
public class GoalService(IApplicationDbContext db, TimeProvider timeProvider, INotificationService notifications, IExerciseMasteryService mastery) : IGoalService
{
    public async Task<Result<IReadOnlyList<GoalDto>>> GetByDogAsync(Guid userId, Guid dogId, bool nurAktive = false, CancellationToken ct = default)
    {
        if (!await db.HasDogAccessAsync(userId, dogId, ct))
            return Result<IReadOnlyList<GoalDto>>.NotFound("Hund nicht gefunden.");

        var goals = await LoadGoalsQuery()
            .Where(g => g.DogId == dogId)
            .Where(g => !nurAktive || g.Status == GoalStatus.Active)
            .OrderBy(g => g.TargetDate)
            .AsNoTracking()
            .ToListAsync(ct);

        return Result<IReadOnlyList<GoalDto>>.Success(await ToDtosAsync(goals, userId, ct));
    }

    public async Task<Result<IReadOnlyList<GoalDto>>> GetActiveWithPlanByDogsAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, CancellationToken ct = default)
    {
        var goals = await LoadGoalsQuery()
            .Where(g => dogIds.Contains(g.DogId) && db.ZugaenglicheHundeIds(userId).Contains(g.DogId))
            .Where(g => g.Status == GoalStatus.Active && g.TrainingPlan != null)
            .OrderBy(g => g.TargetDate)
            .AsNoTracking()
            .ToListAsync(ct);

        return Result<IReadOnlyList<GoalDto>>.Success(await ToDtosAsync(goals, userId, ct));
    }

    public async Task<Result<GoalDto>> GetByIdAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct, track: false);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        return Result<GoalDto>.Success(await ToDtoAsync(goal, userId, ct));
    }

    public async Task<Result<GoalDto>> CreateAsync(Guid userId, CreateGoalRequest request, CancellationToken ct = default)
    {
        var today = await db.HeuteAsync(userId, timeProvider, ct);
        if (request.TargetDate <= today)
            return Result<GoalDto>.Failure("Zieldatum muss in der Zukunft liegen.");

        if (!await db.HasDogAccessAsync(userId, request.DogId, ct))
            return Result<GoalDto>.NotFound("Hund nicht gefunden.");

        var sportExists = await db.Sports.AnyAsync(s => s.Id == request.SportId, ct);
        if (!sportExists)
            return Result<GoalDto>.NotFound("Sportart nicht gefunden.");

        // Individueller Plan schließt eine Prüfungsordnung aus - Nutzer legt
        // die Wochenübungen ohnehin manuell fest.
        var regulationId = request.IsCustom ? (Guid?)null : request.RegulationId;

        // Hat die Sportart Prüfungen, gehört eine davon zum Ziel. Ohne sie zog
        // der Plan ALLE Übungen der Sportart heran (ResolvePlanCandidatesAsync)
        // - bei der UPr also auch "Steh aus der Bewegung", das es erst ab
        // Stufe 2 gibt (Rückmeldung eines Vereins, 2026-10-15). Wer ohne
        // Prüfung trainieren will, nimmt den individuellen Plan.
        if (!request.IsCustom && regulationId is null
            && await db.Regulations.AnyAsync(r => r.SportId == request.SportId, ct))
            return Result<GoalDto>.Failure("Bitte wähle die Prüfung, auf die ihr hinarbeitet - oder einen individuellen Plan ohne Prüfung.");

        if (regulationId is { } regId)
        {
            var regulationBelongsToSport = await db.Regulations.AnyAsync(r => r.Id == regId && r.SportId == request.SportId, ct);
            if (!regulationBelongsToSport)
                return Result<GoalDto>.Failure("Prüfungsordnung gehört nicht zu dieser Sportart.");
        }

        var goal = new Goal
        {
            DogId = request.DogId,
            SportId = request.SportId,
            RegulationId = regulationId,
            TargetDate = request.TargetDate,
            Notes = request.Notes,
            IsCustom = request.IsCustom
        };

        var plan = new TrainingPlan { GoalId = goal.Id, Goal = goal };
        // Individueller Plan startet leer - der Nutzer legt die Wochenübungen
        // über AddPlanItemAsync selbst an. Auto-Generieren nur bei geführten
        // Zielen mit Sport/Prüfungsordnung.
        if (!request.IsCustom)
        {
            var candidates = await ResolvePlanCandidatesAsync(request.SportId, regulationId, ct);
            foreach (var item in TrainingPlanGenerator.Generate(today, request.TargetDate, candidates))
            {
                item.TrainingPlanId = plan.Id;
                plan.Items.Add(item);
            }
            // Sonst baute schon der nächste Lauf Woche 2 um und meldete das.
            goal.LastPlanGeneratedAt = timeProvider.GetUtcNow();
        }
        goal.TrainingPlan = plan;

        db.Goals.Add(goal);
        await db.SaveChangesAsync(ct);

        var created = await GetOwnedGoalAsync(userId, goal.Id, ct, track: false);
        return Result<GoalDto>.Success(await ToDtoAsync(created!, userId, ct));
    }

    public async Task<Result<GoalDto>> UpdateStatusAsync(Guid userId, Guid goalId, GoalStatus status, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        goal.Status = status;
        goal.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        return Result<GoalDto>.Success(await ToDtoAsync(goal, userId, ct));
    }

    // Die Prüfung ist gelaufen. Rechte wie UpdateStatusAsync (GetOwnedGoalAsync):
    // Besitz, Mitbesitz oder betreuende Trainer:in, sonst "nicht gefunden". Die
    // Eingaben werden erst NACH dieser Suche geprüft, damit Fremde auch bei
    // falschen Eingaben nichts anderes erfahren als bei richtigen.
    public async Task<Result<GoalDto>> CompleteAsync(Guid userId, Guid goalId, CompleteGoalRequest request, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.Status != GoalStatus.Active)
            return Result<GoalDto>.Failure("Nur ein aktives Ziel lässt sich abschließen.");

        var today = await db.HeuteAsync(userId, timeProvider, ct);

        if (!request.Passed)
        {
            // Nicht bestanden: kein Ergebnis speichern (Leistungen sind
            // bestandene Prüfungen), das Ziel läuft mit neuem Termin weiter.
            if (request.NewTargetDate is not { } newTarget || newTarget <= today)
                return Result<GoalDto>.Failure("Das neue Prüfungsdatum muss in der Zukunft liegen.");

            await MoveTargetDateAsync(goal, newTarget, today, await db.ZoneAsync(userId, ct), ct);
            return await GetByIdAsync(userId, goalId, ct);
        }

        var maxPoints = await GetMaxPointsAsync(goal, ct);
        var note = request.Note?.Trim();
        if (ValidateExamResult(request.ExamDate, request.Score, note, maxPoints, today) is { } error)
            return Result<GoalDto>.Failure(error);

        goal.Status = GoalStatus.Achieved;
        ApplyExamResult(goal, request.ExamDate!.Value, request.Score, note);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<GoalDto>> UpdateExamResultAsync(Guid userId, Guid goalId, UpdateExamResultRequest request, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.Status != GoalStatus.Achieved)
            return Result<GoalDto>.Failure("Ein Ergebnis gibt es nur für erreichte Ziele.");

        var today = await db.HeuteAsync(userId, timeProvider, ct);
        var maxPoints = await GetMaxPointsAsync(goal, ct);
        var note = request.Note?.Trim();
        if (ValidateExamResult(request.ExamDate, request.Score, note, maxPoints, today) is { } error)
            return Result<GoalDto>.Failure(error);

        ApplyExamResult(goal, request.ExamDate!.Value, request.Score, note);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    // ---------- Prüfungen des Vereins (Paket V4) ----------
    //
    // Die Prüfungsleitung trägt das Ergebnis ein, das Ziel gehört der Familie.
    // Deshalb gibt es hier keine Rechteprüfung am Hund - die hat ClubExamService
    // über die Rolle im Verein getroffen - und kein Speichern: Der Aufrufer
    // speichert Eintrag und Ziel in EINEM Zug.

    public async Task<IReadOnlyDictionary<Guid, int>> GetHoechstpunkteAsync(IReadOnlyCollection<Guid> regulationIds, CancellationToken ct = default) =>
        regulationIds.Count == 0 ? new Dictionary<Guid, int>() : await GetMaxPointsByRegulationAsync(regulationIds, ct);

    public async Task<string?> PruefeVereinsergebnisAsync(Guid regulationId, DateOnly tag, int? punkte, string? notiz, CancellationToken ct = default)
    {
        var hoechstens = (await GetMaxPointsByRegulationAsync([regulationId], ct)).TryGetValue(regulationId, out var summe) ? summe : (int?)null;
        return ValidateExamResult(tag, punkte, notiz?.Trim(), hoechstens, Vereinszeit.Tag(timeProvider.GetUtcNow()));
    }

    public async Task<VereinsZiel> TrageVereinsergebnisAsync(Guid dogId, Guid regulationId, VereinsErgebnis ergebnis, CancellationToken ct = default)
    {
        // Das laufende Ziel zur Ordnung, das dem Prüfungstag am nächsten liegt: dasselbe, das die Familie selbst abschlösse.
        var ziel = await db.Goals
            .Where(g => g.DogId == dogId && g.RegulationId == regulationId && g.Status == GoalStatus.Active)
            .OrderBy(g => g.TargetDate).ThenBy(g => g.CreatedAt)
            .FirstOrDefaultAsync(ct);
        if (ziel is not null)
        {
            ziel.Status = GoalStatus.Achieved;
            ApplyExamResult(ziel, ergebnis.Tag, ergebnis.Punkte, ergebnis.Notiz);
            return new VereinsZiel(ziel.Id, false);
        }

        // Kein laufendes Ziel: eine Leistung, als hätte die Familie sie nachgetragen - mit leerem
        // Plan wie jedes erreichte Ziel (die Oberfläche rechnet mit einem Plan).
        var sportId = await db.Regulations.Where(r => r.Id == regulationId).Select(r => r.SportId).FirstAsync(ct);
        var neu = new Goal
        {
            DogId = dogId,
            SportId = sportId,
            RegulationId = regulationId,
            TargetDate = ergebnis.Tag,
            Status = GoalStatus.Achieved,
        };
        neu.TrainingPlan = new TrainingPlan { GoalId = neu.Id, Goal = neu };
        ApplyExamResult(neu, ergebnis.Tag, ergebnis.Punkte, ergebnis.Notiz);
        db.Goals.Add(neu);
        return new VereinsZiel(neu.Id, true);
    }

    public async Task<bool> ZieheVereinsergebnisNachAsync(
        Guid goalId, Guid dogId, VereinsErgebnis bisher, VereinsErgebnis? neu, bool neuAngelegt, CancellationToken ct = default)
    {
        var ziel = await db.Goals.FirstOrDefaultAsync(g => g.Id == goalId && g.DogId == dogId, ct);
        // Gelöscht oder von der Familie geändert (anderer Status, Tag, Punkte, Notiz): Die Familie gewinnt.
        if (ziel is null || !(ziel.Status == GoalStatus.Achieved && ziel.ExamDate == bisher.Tag && ziel.ExamScore == bisher.Punkte
                && LeerAlsNull(ziel.ExamNote) == LeerAlsNull(bisher.Notiz)))
            return false;

        if (neu is { } ergebnis)
            ApplyExamResult(ziel, ergebnis.Tag, ergebnis.Punkte, ergebnis.Notiz);
        else if (neuAngelegt)
        {
            ziel.DeletedAt = timeProvider.GetUtcNow();
            await PruefungsEinzelpunkte.ErsetzeAmZielAsync(db, timeProvider, ziel.Id, [], ct);
        }
        else
        {
            await PruefungsEinzelpunkte.ErsetzeAmZielAsync(db, timeProvider, ziel.Id, [], ct);
            ziel.Status = GoalStatus.Active;
            ziel.ExamDate = null;
            ziel.ExamScore = null;
            ziel.ExamNote = null;
            ziel.UpdatedAt = timeProvider.GetUtcNow();
        }
        return true;
    }

    // ---------- Punkte je Übung (Paket PE1) ----------

    public async Task<Result<UebungsergebnisseDto>> GetUebungsergebnisseAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct, track: false);
        if (goal is null || goal.Status != GoalStatus.Achieved || goal.RegulationId is not { } ordnung || goal.ExamDate is not { } tag)
            return Result<UebungsergebnisseDto>.NotFound("Ergebnis nicht gefunden.");

        var uebungen = (await PruefungsEinzelpunkte.UebungenAsync(db, [ordnung], tag, ct)).GetValueOrDefault(ordnung) ?? [];
        var ids = uebungen.Select(u => u.RegulationExerciseId).ToList();
        var punkte = await db.GoalExerciseScores
            .Where(s => s.GoalId == goalId && ids.Contains(s.RegulationExerciseId))
            .Select(s => new UebungsPunkteDto(s.RegulationExerciseId, s.Points))
            .AsNoTracking().ToListAsync(ct);
        return Result<UebungsergebnisseDto>.Success(new UebungsergebnisseDto(uebungen, punkte));
    }

    public async Task<Result<UebungsergebnisseDto>> SetUebungsergebnisseAsync(Guid userId, Guid goalId, SetUebungsergebnisseRequest request, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null || goal.Status != GoalStatus.Achieved || goal.RegulationId is not { } ordnung || goal.ExamDate is not { } tag)
            return Result<UebungsergebnisseDto>.NotFound("Ergebnis nicht gefunden.");

        var uebungen = (await PruefungsEinzelpunkte.UebungenAsync(db, [ordnung], tag, ct)).GetValueOrDefault(ordnung) ?? [];
        var punkte = request.Punkte ?? [];
        if (PruefungsEinzelpunkte.Pruefe(uebungen, punkte) is { } fehler)
            return Result<UebungsergebnisseDto>.Failure(fehler);

        await PruefungsEinzelpunkte.ErsetzeAmZielAsync(db, timeProvider, goal.Id, punkte, ct);
        if (goal.ExamScore is null && PruefungsEinzelpunkte.SummeWennVollstaendig(uebungen, punkte) is { } summe)
        {
            goal.ExamScore = summe;
            goal.UpdatedAt = timeProvider.GetUtcNow();
        }
        await db.SaveChangesAsync(ct);
        return Result<UebungsergebnisseDto>.Success(new UebungsergebnisseDto(uebungen, punkte));
    }

    public async Task SetzeVereinsEinzelpunkteAsync(Guid goalId, Guid dogId, DateOnly tag, int? bisherGesamt, int? neuGesamt, IReadOnlyList<UebungsPunkteDto> punkte, CancellationToken ct = default)
    {
        var ziel = await db.Goals.FirstOrDefaultAsync(g => g.Id == goalId && g.DogId == dogId, ct);
        if (ziel is null || ziel.Status != GoalStatus.Achieved || ziel.ExamDate != tag || ziel.ExamScore != bisherGesamt) return;
        if (ziel.ExamScore != neuGesamt)
        {
            ziel.ExamScore = neuGesamt;
            ziel.UpdatedAt = timeProvider.GetUtcNow();
        }
        await PruefungsEinzelpunkte.ErsetzeAmZielAsync(db, timeProvider, ziel.Id, punkte, ct);
    }

    private static string? LeerAlsNull(string? text) => string.IsNullOrEmpty(text) ? null : text;

    public async Task<Result<GoalDto>> UpdateTargetDateAsync(Guid userId, Guid goalId, DateOnly newTargetDate, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.Status != GoalStatus.Active)
            return Result<GoalDto>.Failure("Nur bei einem aktiven Ziel lässt sich das Zieldatum verschieben.");

        var zone = await db.ZoneAsync(userId, ct);
        var today = Ortszeit.Tag(timeProvider.GetUtcNow(), zone);
        if (newTargetDate <= today)
            return Result<GoalDto>.Failure("Zieldatum muss in der Zukunft liegen.");

        await MoveTargetDateAsync(goal, newTargetDate, today, zone, ct);
        return await GetByIdAsync(userId, goalId, ct);
    }

    private void ApplyExamResult(Goal goal, DateOnly examDate, int? score, string? note)
    {
        goal.ExamDate = examDate;
        goal.ExamScore = score;
        goal.ExamNote = string.IsNullOrEmpty(note) ? null : note;
        goal.UpdatedAt = timeProvider.GetUtcNow();
    }

    // Gemeinsame Regeln für "bestanden" und "Ergebnis bearbeiten". Einen Tag
    // Toleranz nach vorn, weil "heute" auf einem Gerät in einer Zeitzone östlich
    // der Vereinszeit (in der der Server rechnet) schon morgen sein kann.
    private static string? ValidateExamResult(DateOnly? examDate, int? score, string? note, int? maxPoints, DateOnly today)
    {
        if (examDate is not { } date)
            return "Bitte den Prüfungstag angeben.";
        if (date > today.AddDays(1))
            return "Der Prüfungstag darf nicht in der Zukunft liegen.";
        if (score is < 0)
            return "Die Punktzahl darf nicht negativ sein.";
        if (score is { } punkte && maxPoints is { } hoechstens && punkte > hoechstens)
            return $"Die Punktzahl darf höchstens {hoechstens} betragen.";
        return Textlaengen.ZuLang(note, Textlaengen.PruefungsNotiz, "Die Notiz");
    }

    // Ein Ziel hat bisher keinen anderen Weg, sein Zieldatum zu ändern - das
    // Formular legt es nur an. Damit sich der Plan beim neuen Termin
    // wie gewohnt anpasst, hängt er hier Wochen an, solange er das neue Datum
    // nicht abdeckt: nur bei automatisch geführten Plänen (individuelle und von
    // einer Trainer:in geführte legt die Person selbst an, siehe Goal.IsCustom
    // und PlanManagedByTrainerId), ab der laufenden Woche (vergangene Wochen
    // bleiben leer, computeCurrentWeek im Frontend kommt mit Lücken zurecht).
    private async Task MoveTargetDateAsync(Goal goal, DateOnly newTargetDate, DateOnly today, TimeZoneInfo zone, CancellationToken ct)
    {
        goal.TargetDate = newTargetDate;
        goal.UpdatedAt = timeProvider.GetUtcNow();

        if (goal.IsCustom || goal.PlanManagedByTrainerId is not null || goal.TrainingPlan is null)
        {
            await db.SaveChangesAsync(ct);
            return;
        }

        // Wochenanker wie RegenerateDuePlansAsync: Wochen seit Goal.CreatedAt,
        // ohne die Tage, an denen der Hund pausiert (siehe Trainingspausen).
        var created = Ortszeit.Tag(goal.CreatedAt, zone);
        var pausen = await PausenAsync(goal.DogId, ct);
        var currentWeek = Trainingspausen.Planwoche(created, today, pausen);
        var targetWeek = Trainingspausen.Planwoche(created, newTargetDate, Trainingspausen.Bekannte(pausen, today));
        var lastPlannedWeek = goal.TrainingPlan.Items.Count == 0 ? 0 : goal.TrainingPlan.Items.Max(i => i.WeekNumber);

        var firstNewWeek = Math.Max(lastPlannedWeek + 1, currentWeek);
        var lastNewWeek = Math.Min(targetWeek, firstNewWeek + MaxPlanExtensionWeeks - 1);
        for (var week = firstNewWeek; week <= lastNewWeek; week++)
            await RegenerateWeekCoreAsync(goal, week, zone, ct);

        await db.SaveChangesAsync(ct);
    }

    // Wie viele Wochen ein verschobenes Zieldatum höchstens nachplant - derselbe
    // Deckel wie beim Erstplan, damit ein Termin in weiter Ferne keinen Plan
    // über ein Jahr aufbläht.
    private const int MaxPlanExtensionWeeks = TrainingPlanGenerator.MaxWeeks;

    public async Task<Result<GoalDto>> UpdateConfigAsync(Guid userId, Guid goalId, int weeklyExerciseCount, int trainingDaysPerWeek, CancellationToken ct = default)
    {
        if (weeklyExerciseCount < 1 || weeklyExerciseCount > 12)
            return Result<GoalDto>.Failure("Übungen pro Woche muss zwischen 1 und 12 liegen.");
        if (trainingDaysPerWeek < 1 || trainingDaysPerWeek > 7)
            return Result<GoalDto>.Failure("Trainingstage pro Woche muss zwischen 1 und 7 liegen.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        goal.WeeklyExerciseCount = weeklyExerciseCount;
        goal.TrainingDaysPerWeek = trainingDaysPerWeek;
        goal.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<GoalDto>> UpdateWeekConfigAsync(Guid userId, Guid goalId, int weekNumber, int trainingDaysPerWeek, CancellationToken ct = default)
    {
        if (weekNumber < 1)
            return Result<GoalDto>.Failure("Wochennummer muss mindestens 1 sein.");
        if (trainingDaysPerWeek < 1 || trainingDaysPerWeek > 7)
            return Result<GoalDto>.Failure("Trainingstage pro Woche muss zwischen 1 und 7 liegen.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.TrainingPlan is null)
            return Result<GoalDto>.Failure("Dieses Ziel hat keinen Trainingsplan.");

        var config = goal.TrainingPlan.WeekConfigs.FirstOrDefault(w => w.WeekNumber == weekNumber);
        if (config is null)
        {
            // Neue Überschreibung bewusst über das DbSet anlegen (nicht die
            // getrackte Navigation), sonst würde EF sie per Collection-Fixup als
            // Modified statt Added einstufen (dokumentierter Fallstrick).
            db.TrainingPlanWeekConfigs.Add(new TrainingPlanWeekConfig
            {
                TrainingPlanId = goal.TrainingPlan.Id,
                WeekNumber = weekNumber,
                TrainingDaysPerWeek = trainingDaysPerWeek
            });
        }
        else
        {
            config.TrainingDaysPerWeek = trainingDaysPerWeek;
            config.UpdatedAt = DateTimeOffset.UtcNow;
        }

        // Übungen dieser Woche, die auf einem nun entfallenden Tag lägen, auf den
        // letzten gültigen Tag holen (statt sie unsichtbar zu machen).
        foreach (var item in goal.TrainingPlan.Items.Where(i => i.WeekNumber == weekNumber && !i.IsRestWeek && i.DayIndex > trainingDaysPerWeek))
            item.DayIndex = trainingDaysPerWeek;

        await db.SaveChangesAsync(ct);
        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result> DeleteAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result.NotFound("Ziel nicht gefunden.");

        goal.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<GoalDto>> AddPlanItemAsync(Guid userId, Guid goalId, AddTrainingPlanItemRequest request, CancellationToken ct = default)
    {
        if (request.WeekNumber < 1)
            return Result<GoalDto>.Failure("Wochennummer muss mindestens 1 sein.");
        if (request.RepetitionsTarget < 1)
            return Result<GoalDto>.Failure("Zielwert muss mindestens 1 sein.");

        var hasExercise = request.ExerciseId is not null;
        var hasFreeText = !string.IsNullOrWhiteSpace(request.FreeTextLabel);
        if (hasExercise == hasFreeText)
            return Result<GoalDto>.Failure("Entweder eine Übung ODER einen Freitext angeben.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.TrainingPlan is null)
            return Result<GoalDto>.Failure("Dieses Ziel hat keinen Trainingsplan.");

        if (request.ExerciseId is { } exerciseId)
        {
            // Nur bei zielbezogenem Plan die Sport-Zugehörigkeit prüfen;
            // Freitext hat keinen Sport-Bezug.
            var exerciseBelongsToSport = await db.Exercises.AnyAsync(e => e.Id == exerciseId && e.SportId == goal.SportId, ct);
            if (!exerciseBelongsToSport)
                return Result<GoalDto>.Failure("Übung gehört nicht zur Sportart dieses Ziels.");
        }

        // Reinen Pausenwochen-Platzhalter ersetzen, sobald die Woche eine
        // echte Übung bekommt - sonst stünden "Pause" und eine echte Übung
        // gleichzeitig in derselben Woche (siehe goals-section.tsx, das pro
        // Woche entweder "Pause" ODER die Liste der Übungen anzeigt).
        RemoveRestPlaceholders(goal, request.WeekNumber);

        db.TrainingPlanItems.Add(new TrainingPlanItem
        {
            TrainingPlanId = goal.TrainingPlan.Id,
            WeekNumber = request.WeekNumber,
            ExerciseId = request.ExerciseId,
            FreeTextLabel = hasFreeText ? request.FreeTextLabel!.Trim() : null,
            RepetitionsTarget = request.RepetitionsTarget,
            IsRestWeek = false,
            DayIndex = Math.Clamp(request.DayIndex, 1, EffectiveDaysForWeek(goal, request.WeekNumber)),
            Source = await MarkPlanEditorAsync(userId, goal, ct)
        });
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<GoalDto>> UpdatePlanItemAsync(Guid userId, Guid goalId, Guid itemId, UpdateTrainingPlanItemRequest request, CancellationToken ct = default)
    {
        if (request.WeekNumber < 1)
            return Result<GoalDto>.Failure("Wochennummer muss mindestens 1 sein.");
        if (request.RepetitionsTarget < 1)
            return Result<GoalDto>.Failure("Zielwert muss mindestens 1 sein.");

        var hasExercise = request.ExerciseId is not null;
        var hasFreeText = !string.IsNullOrWhiteSpace(request.FreeTextLabel);
        if (hasExercise == hasFreeText)
            return Result<GoalDto>.Failure("Entweder eine Übung ODER einen Freitext angeben.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        var item = goal.TrainingPlan?.Items.FirstOrDefault(i => i.Id == itemId);
        if (item is null)
            return Result<GoalDto>.NotFound("Plan-Ziel nicht gefunden.");
        if (item.IsRestWeek)
            return Result<GoalDto>.Failure("Eine Pausenwoche kann nicht bearbeitet werden.");

        if (request.ExerciseId is { } exerciseId)
        {
            // Zielsport-Konsistenz nur bei Katalog-Übung; Freitext hat keinen
            // Sport-Bezug.
            var exerciseBelongsToSport = await db.Exercises.AnyAsync(e => e.Id == exerciseId && e.SportId == goal.SportId, ct);
            if (!exerciseBelongsToSport)
                return Result<GoalDto>.Failure("Übung gehört nicht zur Sportart dieses Ziels.");
        }

        item.WeekNumber = request.WeekNumber;
        item.RepetitionsTarget = request.RepetitionsTarget;
        item.ExerciseId = request.ExerciseId;
        item.FreeTextLabel = hasFreeText ? request.FreeTextLabel!.Trim() : null;
        item.DayIndex = Math.Clamp(request.DayIndex, 1, EffectiveDaysForWeek(goal, request.WeekNumber));
        // Eine bearbeitete Übung gilt als festgelegt und wird bei der
        // Wochen-Neugenerierung nicht mehr überschrieben.
        item.Source = await MarkPlanEditorAsync(userId, goal, ct);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<GoalDto>> RemovePlanItemAsync(Guid userId, Guid goalId, Guid itemId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        var item = goal.TrainingPlan?.Items.FirstOrDefault(i => i.Id == itemId);
        if (item is null)
            return Result<GoalDto>.NotFound("Plan-Ziel nicht gefunden.");

        item.DeletedAt = DateTimeOffset.UtcNow;
        // Auch das Streichen ist eine Planentscheidung: Die Herkunft bleibt an der gelöschten Zeile stehen,
        // damit der Generator die Übung in dieser Woche nicht wieder hineinstellt.
        item.Source = await MarkPlanEditorAsync(userId, goal, ct);
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<GoalDto>> RegenerateWeekAsync(Guid userId, Guid goalId, int weekNumber, CancellationToken ct = default)
    {
        if (weekNumber < 1)
            return Result<GoalDto>.Failure("Wochennummer muss mindestens 1 sein.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");
        if (goal.TrainingPlan is null)
            return Result<GoalDto>.Failure("Dieses Ziel hat keinen Trainingsplan.");
        // Individuelle Pläne legt der Nutzer bewusst komplett manuell an - hier
        // wird nichts automatisch generiert (siehe Goal.IsCustom).
        if (goal.IsCustom)
            return Result<GoalDto>.Failure("Ein individueller Plan wird nicht automatisch generiert.");

        await RegenerateWeekCoreAsync(goal, weekNumber, await db.ZoneAsync(userId, ct), ct);
        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<Result<PruefungsreifeDto>> GetPruefungsreifeAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct, track: false);
        if (goal is null)
            return Result<PruefungsreifeDto>.NotFound("Ziel nicht gefunden.");

        var heute = await db.HeuteAsync(userId, timeProvider, ct);
        var pausen = await db.PauseZeitraeumeAsync([goal.DogId], ct);
        var reife = await PruefungsreifeLader.LadeAsync(db, [goal], heute, pausen, userId, ct);

        if (!reife.TryGetValue(goal.Id, out var dto))
            return Result<PruefungsreifeDto>.NotFound("Für dieses Ziel gibt es keine Prüfungsreife.");

        var orte = await db.TrainingSessions
            .Where(s => s.DogId == goal.DogId && s.Date >= heute.AddDays(-Pruefungsreife.OrtTage) && s.LocationName != null)
            .Select(s => s.LocationName!)
            .ToListAsync(ct);
        var ohneBelohnung = await db.TrainingSessions
            .Where(s => s.DogId == goal.DogId && s.Date >= heute.AddDays(-Pruefungsreife.OrtTage) && s.RewardFreeExercises != null)
            .OrderByDescending(s => s.RewardFreeExercises)
            .ThenByDescending(s => s.Date)
            .Select(s => new OhneBelohnungDto(s.RewardFreeExercises!.Value, s.Date))
            .FirstOrDefaultAsync(ct);
        return Result<PruefungsreifeDto>.Success(dto with
        {
            EinzigerOrt = Pruefungsreife.EinzigerOrt(orte),
            OhneBelohnung = ohneBelohnung,
            EigenerHund = await db.IstBesitzerAsync(userId, goal.DogId, ct)
        });
    }

    public async Task<Result<IReadOnlyList<WeightableExerciseDto>>> GetWeightableExercisesAsync(Guid userId, Guid goalId, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct, track: false);
        if (goal is null)
            return Result<IReadOnlyList<WeightableExerciseDto>>.NotFound("Ziel nicht gefunden.");

        // Individuelle Ziele haben keinen adaptiven Plan - nichts zu gewichten.
        if (goal.IsCustom)
            return Result<IReadOnlyList<WeightableExerciseDto>>.Success([]);

        var pool = await ResolvePlanCandidatesAsync(goal.SportId, goal.RegulationId, ct);
        if (pool.Count == 0)
            return Result<IReadOnlyList<WeightableExerciseDto>>.Success([]);

        var exerciseIds = pool.Select(c => c.ExerciseId).ToList();
        var masteries = await db.ExerciseMasteries
            .Where(m => m.DogId == goal.DogId && exerciseIds.Contains(m.ExerciseId))
            .AsNoTracking()
            .ToDictionaryAsync(m => m.ExerciseId, ct);

        var plannedThisWeek = PlannedThisWeekExerciseIds(goal, await PausenAsync(goal.DogId, ct), await db.ZoneAsync(userId, ct));

        var list = pool
            .Select(c =>
            {
                masteries.TryGetValue(c.ExerciseId, out var m);
                return new WeightableExerciseDto(
                    c.ExerciseId,
                    c.Name,
                    (int)c.Difficulty,
                    m?.ManualPriority ?? 0,
                    MasteryStatusOf(m),
                    plannedThisWeek.Contains(c.ExerciseId),
                    c.NameEn);
            })
            .OrderBy(x => x.ExerciseName, StringComparer.CurrentCultureIgnoreCase)
            .ToList();

        return Result<IReadOnlyList<WeightableExerciseDto>>.Success(list);
    }

    public async Task<Result> SetExercisePriorityAsync(Guid userId, Guid goalId, Guid exerciseId, int value, CancellationToken ct = default)
    {
        if (value < -2 || value > 2)
            return Result.Failure("Gewichtung muss zwischen −2 und +2 liegen.");

        var goal = await GetOwnedGoalAsync(userId, goalId, ct, track: false);
        if (goal is null)
            return Result.NotFound("Ziel nicht gefunden.");
        if (goal.IsCustom)
            return Result.Failure("Ein individueller Plan wird nicht adaptiv generiert - eine Gewichtung hätte keine Wirkung.");

        var pool = await ResolvePlanCandidatesAsync(goal.SportId, goal.RegulationId, ct);
        if (pool.All(c => c.ExerciseId != exerciseId))
            return Result.Failure("Übung gehört nicht zu diesem Ziel.");

        await mastery.SetManualPriorityAsync(goal.DogId, exerciseId, value, ct);
        return Result.Success();
    }

    // Übungen der laufenden Planwoche (gleicher Wochen-Anker wie
    // RegenerateDuePlansAsync: volle Wochen seit Goal.CreatedAt).
    private HashSet<Guid> PlannedThisWeekExerciseIds(Goal goal, IReadOnlyCollection<PausenZeitraum> pausen, TimeZoneInfo zone)
    {
        if (goal.TrainingPlan is not { } plan || plan.Items.Count == 0)
            return [];

        var today = Ortszeit.Tag(timeProvider.GetUtcNow(), zone);
        var created = Ortszeit.Tag(goal.CreatedAt, zone);
        var maxWeek = plan.Items.Max(i => i.WeekNumber);
        var currentWeek = Trainingspausen.LaufendeWoche(created, today, pausen, maxWeek);

        return plan.Items
            .Where(i => i.WeekNumber == currentWeek && !i.IsRestWeek && i.ExerciseId is not null)
            .Select(i => i.ExerciseId!.Value)
            .ToHashSet();
    }

    // Leitner-Box -> grober Beherrschungs-Status für die Gewichtungs-Liste.
    private static int MasteryStatusOf(ExerciseMastery? m)
    {
        if (m is null || m.SessionCount == 0) return 0; // nie trainiert
        if (m.Box >= Pruefungsreife.SicherAbBox) return 3;     // sitzt
        if (m.Box == Pruefungsreife.SicherAbBox - 1) return 2; // mittel
        return 1;                                              // hängt (darunter)
    }

    public async Task<Result<GoalDto>> SetPlanAutoRegenerationAsync(Guid userId, Guid goalId, bool enabled, CancellationToken ct = default)
    {
        var goal = await GetOwnedGoalAsync(userId, goalId, ct);
        if (goal is null)
            return Result<GoalDto>.NotFound("Ziel nicht gefunden.");

        // Einschalten heißt: der Generator darf die freien Plätze wieder
        // wöchentlich neu befüllen. Bereits gesetzte Einträge bleiben trotzdem
        // stehen - sie tragen die Herkunft Trainer bzw. Manuell.
        goal.PlanManagedByTrainerId = enabled ? null : userId;
        await db.SaveChangesAsync(ct);

        return await GetByIdAsync(userId, goalId, ct);
    }

    public async Task<int> RegenerateDuePlansAsync(CancellationToken ct = default)
    {
        var now = timeProvider.GetUtcNow();
        // Wochen-Kadenz: ein Ziel wird höchstens etwa wöchentlich neu generiert
        // (LastPlanGeneratedAt steuert die Frequenz, der Aufruf-Takt selbst darf
        // öfter sein).
        var cutoff = now.AddDays(-6);
        var today = Vereinszeit.Tag(now);

        var goals = await LoadGoalsQuery()
            .Where(g => g.Status == GoalStatus.Active && !g.IsCustom && g.TrainingPlan != null)
            // Pläne, die eine Trainer:in in der Hand hat, bleiben unangetastet.
            .Where(g => g.PlanManagedByTrainerId == null)
            // Für gelöschte und archivierte Hunde wird nichts mehr geplant.
            .Where(g => db.Dogs.Any(d => d.Id == g.DogId && d.ArchivedAt == null))
            .Where(g => g.LastPlanGeneratedAt == null || g.LastPlanGeneratedAt < cutoff)
            .ToListAsync(ct);

        var pausenJeHund = await db.PauseZeitraeumeAsync(goals.Select(g => g.DogId).Distinct().ToList(), ct);

        var count = 0;
        foreach (var goal in goals)
        {
            var pausen = pausenJeHund.GetValueOrDefault(goal.DogId) ?? [];

            // Pausiert der Hund heute, steht der Plan still: Keine Anpassung,
            // die aus einem Rückstand folgte - es läuft ja keine Planzeit. Die
            // Woche wird gebaut, wenn es weitergeht.
            if (Trainingspausen.Pausiert(pausen, today))
                continue;

            // Zeitanker Goal.CreatedAt: aktuelle Woche = vergangene volle Wochen
            // seit Erstellung + 1, ohne Pausentage. Nur die KOMMENDE Woche
            // adaptiv frisch halten, damit die laufende Woche nicht mitten im
            // Training umgebaut wird.
            var created = Vereinszeit.Tag(goal.CreatedAt);
            var currentWeek = Trainingspausen.Planwoche(created, today, pausen);
            var targetWeek = currentWeek + 1;

            var maxWeek = goal.TrainingPlan!.Items.Count == 0 ? 0 : goal.TrainingPlan.Items.Max(i => i.WeekNumber);
            if (targetWeek > maxWeek)
                continue; // keine zukünftige Planwoche mehr (Ziel läuft aus)

            // Eine Pausenwoche bleibt eine: Der Generator plant sie bewusst
            // ohne Übungen (jede vierte Woche), und die Neugenerierung füllte
            // sie sonst neben dem Platzhalter mit einem vollen Wochenpensum.
            // Wer in der Woche selbst eine Übung einträgt, nimmt den
            // Platzhalter damit weg - dann gilt sie wieder als normale Woche.
            if (goal.TrainingPlan.Items.Any(i => i.WeekNumber == targetWeek && i.IsRestWeek))
                continue;

            await RegenerateWeekCoreAsync(goal, targetWeek, Vereinszeit.Zone, ct);
            await NotifyOwnersOfAutoRegenerationAsync(goal, targetWeek, ct);
            count++;
        }

        return count;
    }

    // Nur der automatische (Scheduler-)Pfad benachrichtigt die Besitzer - beim
    // manuellen "Neu generieren" hat der Nutzer die Änderung selbst ausgelöst.
    private async Task NotifyOwnersOfAutoRegenerationAsync(Goal goal, int weekNumber, CancellationToken ct)
    {
        var dogName = await db.Dogs.Where(d => d.Id == goal.DogId).Select(d => d.Name).FirstOrDefaultAsync(ct);
        var meldung = dogName is null
            ? Meldung.Von("Der Trainingsplan für deinen Hund wurde für Woche {woche} automatisch angepasst.", ("woche", weekNumber))
            : Meldung.Von("Der Trainingsplan für {hund} wurde für Woche {woche} automatisch angepasst.", ("hund", dogName), ("woche", weekNumber));
        var ownerIds = await db.DogOwners
            .Where(o => o.DogId == goal.DogId && o.Role == DogOwnerRole.Owner)
            .Select(o => o.UserId)
            .ToListAsync(ct);

        foreach (var ownerId in ownerIds)
            await notifications.CreateAsync(
                ownerId,
                meldung,
                $"/dogs/{goal.DogId}",
                ct);
    }

    // Kern der Wochen-Regenerierung (Aufrufer stellt sicher: getracktes,
    // nicht-individuelles Ziel mit Plan). Erhält manuelle/Trainer-Items und
    // Auto-Items mit geloggtem Fortschritt, ersetzt nur fortschrittslose
    // Auto-Items durch eine frische, mastery-basierte Auswahl.
    private async Task RegenerateWeekCoreAsync(Goal goal, int weekNumber, TimeZoneInfo zone, CancellationToken ct)
    {
        var weekItems = goal.TrainingPlan!.Items
            .Where(i => i.WeekNumber == weekNumber && !i.IsRestWeek)
            .ToList();

        var autoItemIds = weekItems.Where(i => i.Source == PlanItemSource.Auto).Select(i => i.Id).ToList();
        var itemIdsWithLogs = autoItemIds.Count == 0
            ? new HashSet<Guid>()
            : (await db.TrainingExercises
                .Where(e => e.TrainingPlanItemId != null && autoItemIds.Contains(e.TrainingPlanItemId!.Value)
                    && e.TrainingSession!.DeletedAt == null)
                .Select(e => e.TrainingPlanItemId!.Value)
                .Distinct()
                .ToListAsync(ct)).ToHashSet();

        var preserved = weekItems
            .Where(i => i.Source != PlanItemSource.Auto || itemIdsWithLogs.Contains(i.Id))
            .ToList();
        var removable = weekItems
            .Where(i => i.Source == PlanItemSource.Auto && !itemIdsWithLogs.Contains(i.Id))
            .ToList();

        foreach (var item in removable)
            item.DeletedAt = DateTimeOffset.UtcNow;

        var preservedExerciseIds = preserved.Where(i => i.ExerciseId is not null).Select(i => i.ExerciseId!.Value).ToHashSet();
        // Von Hand aus dieser Woche gestrichen (was der Generator selbst ersetzt, bleibt Source Auto).
        preservedExerciseIds.UnionWith(await db.TrainingPlanItems.IgnoreQueryFilters()
            .Where(i => i.TrainingPlanId == goal.TrainingPlan!.Id && i.WeekNumber == weekNumber
                && i.DeletedAt != null && i.Source != PlanItemSource.Auto && i.ExerciseId != null)
            .Select(i => i.ExerciseId!.Value)
            .ToListAsync(ct));
        var candidates = await BuildAdaptiveCandidatesAsync(goal, preservedExerciseIds, zone, ct);

        var today = Ortszeit.Tag(timeProvider.GetUtcNow(), zone);
        var remainingSlots = Math.Max(0, goal.WeeklyExerciseCount - preserved.Count);
        if (remainingSlots > 0 && candidates.Count > 0)
        {
            var config = new AdaptivePlanConfig(remainingSlots, EffectiveDaysForWeek(goal, weekNumber));
            var generatedItems = AdaptivePlanGenerator.GenerateWeek(today, weekNumber, candidates, config);
            foreach (var generated in generatedItems)
            {
                generated.TrainingPlanId = goal.TrainingPlan!.Id;
                // Über das DbSet, nicht die getrackte Navigation: sonst stuft EF
                // die neuen Items per Collection-Fixup als Modified statt Added
                // ein (siehe TrainingService.CreateAsync).
                db.TrainingPlanItems.Add(generated);
            }

            // Eine Woche, die jetzt echte Übungen hat, ist keine Pausenwoche
            // mehr: Den Platzhalter nicht stehen lassen (wie in AddPlanItemAsync),
            // sonst zeigt die Woche eine namenlose Zeile "0/0x" neben den Übungen.
            if (generatedItems.Count > 0)
                RemoveRestPlaceholders(goal, weekNumber);
        }

        goal.LastPlanGeneratedAt = timeProvider.GetUtcNow();
        await db.SaveChangesAsync(ct);
    }

    // Pausenwochen-Platzhalter (IsRestWeek) einer Woche weich löschen. Alle,
    // nicht nur der erste: Altbestände können mehrere tragen.
    private static void RemoveRestPlaceholders(Goal goal, int weekNumber)
    {
        foreach (var placeholder in goal.TrainingPlan!.Items.Where(i => i.WeekNumber == weekNumber && i.IsRestWeek))
            placeholder.DeletedAt = DateTimeOffset.UtcNow;
    }

    // Baut die Kandidatenliste für den adaptiven Generator: Katalog der Prüfung/
    // Sportart (wie bei der Erstgenerierung) angereichert um den Mastery-Zustand
    // je Übung des Hundes; bereits verplante (erhaltene) Übungen werden
    // ausgeschlossen.
    private async Task<List<AdaptiveCandidate>> BuildAdaptiveCandidatesAsync(Goal goal, HashSet<Guid> excludeExerciseIds, TimeZoneInfo zone, CancellationToken ct)
    {
        var pool = await ResolvePlanCandidatesAsync(goal.SportId, goal.RegulationId, ct);
        var poolIds = pool.Select(c => c.ExerciseId).ToList();
        var masteries = await db.ExerciseMasteries
            .Where(m => m.DogId == goal.DogId && poolIds.Contains(m.ExerciseId))
            .ToDictionaryAsync(m => m.ExerciseId, ct);

        // Pflichtübungen - dazu die Wahlübungen, die die Person mit "mehr üben" gewichtet hat.
        var mandatory = pool.Where(c => c.IsMandatory).ToList();
        if (mandatory.Count == 0) mandatory = pool;
        else mandatory.AddRange(pool.Where(c => !c.IsMandatory && masteries.GetValueOrDefault(c.ExerciseId)?.ManualPriority > 0));

        // Wiedervorlage und Pause: Die Fälligkeit rückt um die Pausentage seither
        // nach hinten. Sonst wäre nach drei Wochen Verletzung jede Übung "drei
        // Wochen überfällig", und der Generator hielte den Hund für heillos im
        // Rückstand - obwohl in der Zeit keine Planzeit verging.
        var pausen = await PausenAsync(goal.DogId, ct);
        var heute = Ortszeit.Tag(timeProvider.GetUtcNow(), zone);
        DateOnly? Faelligkeit(DateTimeOffset? faellig) =>
            faellig is { } f ? Trainingspausen.FaelligkeitNachPausen(DateOnly.FromDateTime(f.UtcDateTime), heute, pausen) : null;

        // Schwache Prüfungsergebnisse (PE1) heben eine Übung an, solange niemand sie von Hand gewichtet hat.
        var letzte = await PruefungsEinzelpunkte.LetzteAsync(db, [goal.DogId], heute, ct);

        return mandatory
            .Where(c => !excludeExerciseIds.Contains(c.ExerciseId))
            .Select(c =>
            {
                masteries.TryGetValue(c.ExerciseId, out var m);
                return new AdaptiveCandidate(
                    c.ExerciseId,
                    c.Name,
                    c.Difficulty,
                    m?.SessionCount ?? 0,
                    m?.RecentAvgRating ?? 0,
                    Faelligkeit(m?.DueAt),
                    PruefungsEinzelpunkte.Prioritaet(m?.ManualPriority ?? 0, letzte.GetValueOrDefault((goal.DogId, c.ExerciseId))));
            })
            .ToList();
    }

    // Alle Pausenzeiträume des Hundes (ohne Grund und Notiz) für die Planrechnung.
    private async Task<List<PausenZeitraum>> PausenAsync(Guid dogId, CancellationToken ct) =>
        (await db.PauseZeitraeumeAsync([dogId], ct)).GetValueOrDefault(dogId) ?? [];

    private IQueryable<Goal> LoadGoalsQuery() =>
        db.Goals
            .Include(g => g.TrainingPlan)
            .ThenInclude(p => p!.WeekConfigs)
            .Include(g => g.TrainingPlan)
            .ThenInclude(p => p!.Items)
            .ThenInclude(i => i.Exercise)
            // AsSplitQuery: WeekConfigs und Items sind zwei Listen in einer Abfrage und
            // vervielfachen sich sonst gegenseitig (siehe GpsTrackService.GetByTrainingSessionAsync).
            .AsSplitQuery();

    // Effektive Trainingstage einer Woche: Pro-Woche-Überschreibung, sonst
    // der Plan-Default. Auf [1, 7] begrenzt.
    private static int EffectiveDaysForWeek(Goal goal, int weekNumber)
    {
        var days = goal.TrainingPlan?.WeekConfigs.FirstOrDefault(w => w.WeekNumber == weekNumber)?.TrainingDaysPerWeek
                   ?? goal.TrainingDaysPerWeek;
        return Math.Clamp(days, 1, 7);
    }

    // track: false fuer reine Lesezugriffe (kein SaveChangesAsync im selben
    // Aufruf) - vermeidet unnoetiges Change-Tracking. UpdateStatusAsync/
    // DeleteAsync/AddPlanItemAsync/RemovePlanItemAsync brauchen weiterhin
    // ein getracktes Entity (Default true).
    /// <summary>
    /// Ob die handelnde Person den Plan als betreuende Trainer:in bearbeitet
    /// und nicht als Besitzer:in. Beide dürfen (siehe GetOwnedGoalAsync) -
    /// aber nur die Trainer:in nimmt den Plan damit aus der automatischen
    /// Wochen-Anpassung.
    /// </summary>
    private async Task<bool> ActsAsTrainerAsync(Guid userId, Guid dogId, CancellationToken ct)
    {
        if (await db.IstBesitzerAsync(userId, dogId, ct))
            return false;
        return await db.TrainerAssignments.AnyAsync(t => t.DogId == dogId && t.TrainerId == userId, ct);
    }

    /// <summary>
    /// Nach jeder Planbearbeitung: von der Trainer:in bearbeitete Pläne werden
    /// nicht mehr automatisch überschrieben. Liefert die Herkunft, die der
    /// bearbeitete Eintrag bekommen soll.
    /// </summary>
    private async Task<PlanItemSource> MarkPlanEditorAsync(Guid userId, Goal goal, CancellationToken ct)
    {
        if (!await ActsAsTrainerAsync(userId, goal.DogId, ct))
            return PlanItemSource.Manual;

        goal.PlanManagedByTrainerId = userId;
        return PlanItemSource.Trainer;
    }

    private async Task<Goal?> GetOwnedGoalAsync(Guid userId, Guid goalId, CancellationToken ct, bool track = true)
    {
        var query = LoadGoalsQuery();
        if (!track) query = query.AsNoTracking();

        return await query
            .Where(g => g.Id == goalId)
            .Where(g => db.ZugaenglicheHundeIds(userId).Contains(g.DogId))
            .FirstOrDefaultAsync(ct);
    }

    // Liefert die Kandidatenliste für den Generator: bei gewählter
    // Prüfungsordnung die Pflicht-/Kür-Übungen ihrer gültigen Fassung
    // (RegulationVersionQueries), sonst alle Übungen der
    // Sportart als Fallback (z.B. für Sportarten ohne hinterlegte
    // Prüfungsordnung), jeweils als Pflicht behandelt.
    private async Task<List<PlanExerciseCandidate>> ResolvePlanCandidatesAsync(Guid sportId, Guid? regulationId, CancellationToken ct)
    {
        if (regulationId is { } regId)
        {
            var currentVersion = await db.AktuelleFassungAsync(regId, Vereinszeit.Tag(timeProvider.GetUtcNow()), ct);

            if (currentVersion is not null)
            {
                return await db.RegulationExercises
                    .Where(re => re.RegulationVersionId == currentVersion.Id)
                    .Select(re => new PlanExerciseCandidate(re.ExerciseId, re.Exercise!.Name, re.Exercise!.Difficulty, re.IsMandatory, re.Exercise!.NameEn))
                    .ToListAsync(ct);
            }
        }

        // ClubId == null: vereinsspezifische Übungen sind nie Teil einer
        // Prüfungsordnung (siehe Exercise.ClubId) und gehören daher auch
        // nicht in den Fallback-Pool ohne gewählte Prüfung - sonst könnten
        // im generierten Plan sogar Übungen eines fremden Vereins auftauchen,
        // dem der Hundehalter gar nicht angehört.
        return await db.Exercises
            .Where(e => e.SportId == sportId && e.ClubId == null)
            .Select(e => new PlanExerciseCandidate(e.Id, e.Name, e.Difficulty, true, e.NameEn))
            .ToListAsync(ct);
    }

    private async Task<GoalDto> ToDtoAsync(Goal goal, Guid betrachter, CancellationToken ct) =>
        (await ToDtosAsync([goal], betrachter, ct))[0];

    private async Task<List<GoalDto>> ToDtosAsync(IReadOnlyList<Goal> goals, Guid betrachter, CancellationToken ct)
    {
        var sportNames = await GetSportNamesAsync(goals, ct);
        var regulationNames = await GetRegulationNamesAsync(goals, ct);
        var logsByPlanItem = await GetLogsByPlanItemAsync(goals, betrachter, ct);
        var maxPoints = await GetMaxPointsAsync(goals, ct);
        var nextStages = await GetNextStagesAsync(goals, regulationNames, ct);
        var exerciseNames = await GetDeletedExerciseNamesAsync(goals, ct);
        var pausen = await db.PauseZeitraeumeAsync(goals.Select(g => g.DogId).Distinct().ToList(), ct);
        var zone = await db.ZoneAsync(betrachter, ct);
        var heute = Ortszeit.Tag(timeProvider.GetUtcNow(), zone);
        // Für alle Ziele zusammen geladen (kein N+1); die Theorie bekommt nur, wer den Hund besitzt.
        var reife = await PruefungsreifeLader.LadeAsync(db, goals, heute, pausen, betrachter, ct);
        return goals.Select(g => ToDto(g, sportNames, regulationNames, logsByPlanItem, maxPoints, nextStages, exerciseNames,
            pausen.GetValueOrDefault(g.DogId) ?? [], heute, zone, reife.GetValueOrDefault(g.Id))).ToList();
    }

    // Namen von Katalog-Übungen, die inzwischen weich gelöscht sind: Der
    // globale Filter blendet sie auch über die Navigation aus (Exercise ist
    // dann null), und der Plan zeigte eine Zeile ohne Namen. Eine Übung, die
    // einmal geplant war, behält ihren Namen - sie ist nur nicht mehr im
    // Katalog wählbar.
    private async Task<Dictionary<Guid, Katalogname>> GetDeletedExerciseNamesAsync(IReadOnlyList<Goal> goals, CancellationToken ct)
    {
        var missingIds = goals
            .Where(g => g.TrainingPlan is not null)
            .SelectMany(g => g.TrainingPlan!.Items)
            .Where(i => i.ExerciseId is not null && i.Exercise is null)
            .Select(i => i.ExerciseId!.Value)
            .Distinct()
            .ToList();
        if (missingIds.Count == 0) return new Dictionary<Guid, Katalogname>();

        return await db.Exercises
            .IgnoreQueryFilters()
            .Where(e => missingIds.Contains(e.Id))
            .ToDictionaryAsync(e => e.Id, e => new Katalogname(e.Name, e.NameEn), ct);
    }

    // Folgestufen nur für erreichte Ziele mit Prüfungsordnung (siehe
    // Ausbildungsweg); ein Abruf für alle, nicht einer je Ziel. Namen, die es
    // im Katalog nicht gibt (z.B. länderbezogen nicht angelegt), fallen weg.
    private async Task<Dictionary<Guid, IReadOnlyList<NextStageDto>>> GetNextStagesAsync(
        IReadOnlyList<Goal> goals, IReadOnlyDictionary<Guid, Katalogname> regulationNames, CancellationToken ct)
    {
        // Der Ausbildungsweg führt über den Schlüssel der Ordnung (SeedKey, ohne
        // Schlüssel der Name): Eine im Editor umbenannte Ordnung behält ihre
        // Folgestufen und bleibt als Folgestufe auffindbar.
        var namesByGoal = goals
            .Where(g => g.Status == GoalStatus.Achieved && g.RegulationId is not null)
            .ToDictionary(g => g.Id, g =>
            {
                var ordnung = regulationNames.GetValueOrDefault(g.RegulationId!.Value);
                return Ausbildungsweg.FolgestufenVon(ordnung?.SeedKey ?? ordnung?.Name);
            });
        var names = namesByGoal.Values.SelectMany(n => n).Distinct().ToList();
        if (names.Count == 0) return new Dictionary<Guid, IReadOnlyList<NextStageDto>>();

        var known = (await db.Regulations
                .Where(r => names.Contains(r.SeedKey ?? r.Name))
                .Select(r => new { Key = r.SeedKey ?? r.Name, Stufe = new NextStageDto(r.Id, r.SportId, r.Name, r.NameEn) })
                .ToListAsync(ct))
            .GroupBy(r => r.Key)
            .ToDictionary(g => g.Key, g => g.First().Stufe);

        return namesByGoal.ToDictionary(
            kv => kv.Key,
            kv => (IReadOnlyList<NextStageDto>)kv.Value.Where(known.ContainsKey).Select(n => known[n]).ToList());
    }

    private async Task<int?> GetMaxPointsAsync(Goal goal, CancellationToken ct) =>
        (await GetMaxPointsAsync([goal], ct)).TryGetValue(goal.Id, out var hoechstens) ? hoechstens : null;

    // Höchstpunktzahl je Ziel: Summe der Übungspunkte der Fassung, die
    // ResolvePlanCandidatesAsync als gültig ansieht (RegulationVersionQueries).
    // Fehlt bei Zielen ohne Prüfungsordnung und bei Ordnungen ohne Punktwertung
    // (Summe 0) - dann gibt es auch keine Obergrenze zu prüfen.
    private async Task<Dictionary<Guid, int>> GetMaxPointsAsync(IReadOnlyList<Goal> goals, CancellationToken ct)
    {
        var regulationIds = goals.Where(g => g.RegulationId is not null).Select(g => g.RegulationId!.Value).Distinct().ToList();
        if (regulationIds.Count == 0) return new Dictionary<Guid, int>();

        var jeOrdnung = await GetMaxPointsByRegulationAsync(regulationIds, ct);
        var result = new Dictionary<Guid, int>();
        foreach (var goal in goals.Where(g => g.RegulationId is not null))
        {
            if (jeOrdnung.TryGetValue(goal.RegulationId!.Value, out var sum))
                result[goal.Id] = sum;
        }
        return result;
    }

    // Die Höchstpunktzahl je Prüfungsordnung; Ordnungen ohne Punktwertung fehlen.
    private async Task<Dictionary<Guid, int>> GetMaxPointsByRegulationAsync(IReadOnlyCollection<Guid> regulationIds, CancellationToken ct)
    {
        var currentVersionByRegulation = (await db.AktuelleFassungenAsync(regulationIds, Vereinszeit.Tag(timeProvider.GetUtcNow()), ct))
            .ToDictionary(kv => kv.Key, kv => kv.Value.Id);

        var versionIds = currentVersionByRegulation.Values.ToList();
        var sumByVersion = (await db.RegulationExercises
                .Where(re => versionIds.Contains(re.RegulationVersionId))
                .Select(re => new { re.RegulationVersionId, re.MaxPoints })
                .ToListAsync(ct))
            .GroupBy(re => re.RegulationVersionId)
            .ToDictionary(g => g.Key, g => g.Sum(re => re.MaxPoints));

        var result = new Dictionary<Guid, int>();
        foreach (var (regulationId, versionId) in currentVersionByRegulation)
        {
            if (sumByVersion.GetValueOrDefault(versionId) is > 0 and var sum)
                result[regulationId] = sum;
        }
        return result;
    }

    private async Task<Dictionary<Guid, Katalogname>> GetSportNamesAsync(IReadOnlyList<Goal> goals, CancellationToken ct)
    {
        var sportIds = goals.Select(g => g.SportId).Distinct().ToList();
        return await db.Sports
            .Where(s => sportIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, s => new Katalogname(s.Name, s.NameEn), ct);
    }

    private async Task<Dictionary<Guid, Katalogname>> GetRegulationNamesAsync(IReadOnlyList<Goal> goals, CancellationToken ct)
    {
        var regulationIds = goals.Where(g => g.RegulationId is not null).Select(g => g.RegulationId!.Value).Distinct().ToList();
        if (regulationIds.Count == 0) return new Dictionary<Guid, Katalogname>();

        return await db.Regulations
            .Where(r => regulationIds.Contains(r.Id))
            .ToDictionaryAsync(r => r.Id, r => new Katalogname(r.Name, r.NameEn, r.SeedKey), ct);
    }

    // Fortschritt eines Plan-Ziels ergibt sich aus echten, damit verknüpften
    // Tagebucheinträgen (TrainingExercise.TrainingPlanItemId) statt aus
    // einem separaten "erledigt"-Flag im Plan selbst - siehe TrainingPlanItem.
    private async Task<Dictionary<Guid, IReadOnlyList<TrainingPlanItemLogDto>>> GetLogsByPlanItemAsync(
        IReadOnlyList<Goal> goals, Guid betrachter, CancellationToken ct)
    {
        var planItemIds = goals
            .Where(g => g.TrainingPlan is not null)
            .SelectMany(g => g.TrainingPlan!.Items.Select(i => i.Id))
            .ToList();
        if (planItemIds.Count == 0) return new Dictionary<Guid, IReadOnlyList<TrainingPlanItemLogDto>>();

        var logs = await db.TrainingExercises
            .Where(e => e.TrainingPlanItemId != null && planItemIds.Contains(e.TrainingPlanItemId!.Value))
            .Select(e => new
            {
                PlanItemId = e.TrainingPlanItemId!.Value,
                TrainingExerciseId = e.Id,
                e.TrainingSessionId,
                Date = e.TrainingSession!.Date,
                EingetragenVon = e.TrainingSession.UserId,
                e.TrainingSession.DogId,
                e.Rating,
                e.Success,
                e.Notes
            })
            .ToListAsync(ct);

        var dogIds = logs.Select(l => l.DogId).Distinct().ToList();
        var eigeneHunde = (await db.DogOwners
            .Where(o => o.UserId == betrachter && dogIds.Contains(o.DogId))
            .Select(o => o.DogId)
            .ToListAsync(ct)).ToHashSet();

        return logs
            .GroupBy(l => l.PlanItemId)
            .ToDictionary(
                g => g.Key,
                g => (IReadOnlyList<TrainingPlanItemLogDto>)g
                    .OrderByDescending(l => l.Date)
                    .Select(l => new TrainingPlanItemLogDto(l.TrainingSessionId, l.TrainingExerciseId, l.Date, l.Rating, l.Success, l.Notes,
                        TrainingsRechte.DarfBearbeiten(l.EingetragenVon, betrachter, eigeneHunde.Contains(l.DogId))))
                    .ToList());
    }

    private static GoalDto ToDto(
        Goal g,
        IReadOnlyDictionary<Guid, Katalogname> sportNames,
        IReadOnlyDictionary<Guid, Katalogname> regulationNames,
        IReadOnlyDictionary<Guid, IReadOnlyList<TrainingPlanItemLogDto>> logsByPlanItem,
        IReadOnlyDictionary<Guid, int> maxPoints,
        IReadOnlyDictionary<Guid, IReadOnlyList<NextStageDto>> nextStages,
        IReadOnlyDictionary<Guid, Katalogname> deletedExerciseNames,
        IReadOnlyList<PausenZeitraum> pausen,
        DateOnly heute,
        TimeZoneInfo zone,
        PruefungsreifeDto? reife)
    {
        var sportName = sportNames.GetValueOrDefault(g.SportId);
        var regulationName = g.RegulationId is { } regId ? regulationNames.GetValueOrDefault(regId) : null;
        TrainingPlanDto? planDto = g.TrainingPlan is null
            ? null
            : new TrainingPlanDto(
                g.TrainingPlan.Id,
                g.TrainingPlan.GeneratedAt,
                g.TrainingPlan.Items
                    // Ein Pausenplatzhalter neben echten Übungen derselben Woche
                    // ist ein Altbestand (siehe RegenerateWeekCoreAsync) und zählte
                    // als namenlose Zeile "0/0x" mit - er wird nicht ausgegeben.
                    .Where(i => !i.IsRestWeek || !g.TrainingPlan.Items.Any(o => o.WeekNumber == i.WeekNumber && !o.IsRestWeek))
                    .OrderBy(i => i.WeekNumber)
                    .Select(i =>
                    {
                        var logs = logsByPlanItem.GetValueOrDefault(i.Id, Array.Empty<TrainingPlanItemLogDto>());
                        var completedCount = logs.Count(l => l.Success);
                        var uebung = i.Exercise is { } katalogUebung
                            ? new Katalogname(katalogUebung.Name, katalogUebung.NameEn)
                            : i.ExerciseId is { } exerciseId ? deletedExerciseNames.GetValueOrDefault(exerciseId) : null;
                        return new TrainingPlanItemDto(
                            i.Id,
                            i.WeekNumber,
                            i.ExerciseId,
                            uebung?.Name,
                            i.FreeTextLabel,
                            i.RepetitionsTarget,
                            i.IsRestWeek,
                            completedCount,
                            !i.IsRestWeek && completedCount >= i.RepetitionsTarget,
                            logs,
                            i.Reason,
                            i.DayIndex,
                            uebung?.NameEn);
                    })
                    .ToList());

        var weekConfigs = g.TrainingPlan?.WeekConfigs
            .OrderBy(w => w.WeekNumber)
            .Select(w => new WeekConfigDto(w.WeekNumber, w.TrainingDaysPerWeek))
            .ToList() ?? new List<WeekConfigDto>();

        // Die Pausen, die den Plan betreffen (Beginn vor dem Zieldatum, Ende nicht
        // vor dem Planbeginn) - nur Zeiträume, ohne Grund und Notiz. Das
        // Frontend rechnet damit dieselbe Planwoche wie der Server.
        var planBeginn = Ortszeit.Tag(g.CreatedAt, zone);
        var planPausen = pausen
            .Where(p => p.Start <= g.TargetDate && (p.Ende is null || p.Ende >= planBeginn))
            .OrderBy(p => p.Start)
            .Select(p => new PausenZeitraumDto(p.Start, p.Ende))
            .ToList();

        // Der Hinweis "Zieldatum verschieben?" nur für laufende Pläne, die der
        // Generator aufbaut: Bei individuellen Zielen legt die Person die Wochen
        // selbst an, eine Verschiebung änderte dort nichts am Plan.
        var zieldatumZuKnapp = g.Status == GoalStatus.Active && !g.IsCustom && g.TrainingPlan is { Items.Count: > 0 } plan
            && g.TargetDate >= heute
            && Trainingspausen.ZieldatumZuKnapp(planBeginn, heute, g.TargetDate, plan.Items.Max(i => i.WeekNumber), pausen);

        return new GoalDto(g.Id, g.DogId, g.SportId, sportName?.Name ?? string.Empty, g.RegulationId, regulationName?.Name, g.TargetDate, g.Status, g.Notes, g.IsCustom, g.WeeklyExerciseCount, g.TrainingDaysPerWeek, weekConfigs, planDto, g.PlanManagedByTrainerId is not null, g.ExamDate, g.ExamScore, g.ExamNote, maxPoints.TryGetValue(g.Id, out var hoechstens) ? hoechstens : null, nextStages.GetValueOrDefault(g.Id), sportName?.NameEn, regulationName?.NameEn, planPausen, zieldatumZuKnapp,
            reife is null ? null : Pruefungsreife.Kurz(reife));
    }

    /// <summary>Deutscher und (falls gepflegt) englischer Katalogname, gemeinsam nachgeschlagen.</summary>
    private sealed record Katalogname(string Name, string? NameEn, string? SeedKey = null);
}
