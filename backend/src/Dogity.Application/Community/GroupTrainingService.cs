using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

/// <summary>
/// Vereins-Trainingsbibliothek (siehe docs/GROUP_TRAINING_LIBRARY.md).
/// Alles ist verein-weit geteilt und von jeder/jedem Vereinstrainer:in
/// (jede Trainer-Rolle, siehe ClubAccessQueries.IsClubTrainerAsync) voll
/// pflegbar - die Bausteine gehören keiner Gruppe, also auch nicht nur den
/// Trainer:innen mit Rolle Training für eigene Gruppen. Bausteine (<see cref="GroupTrainingExercise"/>)
/// sind wiederverwendbare Übungen; Einheiten (<see cref="GroupTrainingUnit"/>)
/// sind geordnete Zusammenstellungen daraus.
/// </summary>
public class GroupTrainingService(IApplicationDbContext db) : IGroupTrainingService
{
    public async Task<Result<GroupTrainingLibraryDto>> GetLibraryAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupTrainingLibraryDto>.Failure("Keine Trainer-Berechtigung für diesen Verein.");

        var club = await db.Clubs.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clubId, ct);
        if (club is null)
            return Result<GroupTrainingLibraryDto>.NotFound("Verein nicht gefunden.");

        var exercises = await db.GroupTrainingExercises
            .Where(e => e.ClubId == clubId)
            .AsNoTracking()
            .OrderBy(e => e.Category).ThenBy(e => e.Title)
            .ToListAsync(ct);

        var units = await db.GroupTrainingUnits
            .Include(u => u.Items).ThenInclude(i => i.Exercise)
            .Where(u => u.ClubId == clubId)
            .AsNoTracking()
            .OrderBy(u => u.Category).ThenBy(u => u.Title)
            .ToListAsync(ct);

        var dto = new GroupTrainingLibraryDto(
            clubId,
            club.Name,
            exercises.Select(ToDto).ToList(),
            units.Select(ToDto).ToList());
        return Result<GroupTrainingLibraryDto>.Success(dto);
    }

    public async Task<Result<GroupTrainingLibraryDto>> ImportStarterCatalogAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupTrainingLibraryDto>.Failure("Keine Trainer-Berechtigung für diesen Verein.");

        // Bestehende Titel je Verein -> Idempotenz (kein Duplizieren bei erneutem
        // Übernehmen). Titel -> Baustein-Id, um Einheiten auf vorhandene ODER neu
        // angelegte Bausteine zeigen zu lassen.
        var existing = await db.GroupTrainingExercises
            .Where(e => e.ClubId == clubId)
            .ToListAsync(ct);
        var idByTitle = existing
            .GroupBy(e => e.Title)
            .ToDictionary(g => g.Key, g => g.First().Id);

        foreach (var spec in GroupTrainingStarterCatalog.Exercises)
        {
            if (idByTitle.ContainsKey(spec.Title)) continue;
            var exercise = new GroupTrainingExercise
            {
                ClubId = clubId,
                Category = spec.Category,
                Title = spec.Title,
                Focus = spec.Focus,
                DurationMinutes = spec.DurationMinutes,
                Description = spec.Description,
                ExamTargets = spec.Exams,
                CreatedByUserId = userId
            };
            db.GroupTrainingExercises.Add(exercise);
            idByTitle[spec.Title] = exercise.Id;
        }

        var existingUnitTitles = (await db.GroupTrainingUnits
            .Where(u => u.ClubId == clubId)
            .Select(u => u.Title)
            .ToListAsync(ct)).ToHashSet();

        foreach (var unitSpec in GroupTrainingStarterCatalog.Units)
        {
            if (existingUnitTitles.Contains(unitSpec.Title)) continue;
            var unit = new GroupTrainingUnit
            {
                ClubId = clubId,
                Category = unitSpec.Category,
                Title = unitSpec.Title,
                Description = unitSpec.Description,
                CreatedByUserId = userId
            };
            db.GroupTrainingUnits.Add(unit);
            var order = 0;
            foreach (var exTitle in unitSpec.ExerciseTitles)
            {
                if (!idByTitle.TryGetValue(exTitle, out var exerciseId)) continue; // Sicherheitsnetz
                db.GroupTrainingUnitItems.Add(new GroupTrainingUnitItem
                {
                    GroupTrainingUnitId = unit.Id,
                    GroupTrainingExerciseId = exerciseId,
                    SortOrder = order++
                });
            }
        }

        await db.SaveChangesAsync(ct);
        return await GetLibraryAsync(userId, clubId, ct);
    }

    // ---- Bausteine ----

    public async Task<Result<GroupTrainingExerciseDto>> CreateExerciseAsync(Guid userId, Guid clubId, UpsertExerciseRequest request, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupTrainingExerciseDto>.Failure("Keine Trainer-Berechtigung für diesen Verein.");
        if (string.IsNullOrWhiteSpace(request.Title))
            return Result<GroupTrainingExerciseDto>.Failure("Titel ist erforderlich.");

        var exercise = new GroupTrainingExercise
        {
            ClubId = clubId,
            Category = request.Category,
            Title = request.Title.Trim(),
            Focus = Texte.NullIfBlank(request.Focus),
            DurationMinutes = request.DurationMinutes,
            Description = Texte.NullIfBlank(request.Description),
            ExamTargets = request.ExamTargets,
            CreatedByUserId = userId
        };
        db.GroupTrainingExercises.Add(exercise);
        await db.SaveChangesAsync(ct);
        return Result<GroupTrainingExerciseDto>.Success(ToDto(exercise));
    }

    public async Task<Result<GroupTrainingExerciseDto>> UpdateExerciseAsync(Guid userId, Guid exerciseId, UpsertExerciseRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
            return Result<GroupTrainingExerciseDto>.Failure("Titel ist erforderlich.");

        var exercise = await db.GroupTrainingExercises.FirstOrDefaultAsync(e => e.Id == exerciseId, ct);
        if (exercise is null || !await db.IsClubTrainerAsync(userId, exercise.ClubId, ct))
            return Result<GroupTrainingExerciseDto>.NotFound("Baustein nicht gefunden.");

        exercise.Category = request.Category;
        exercise.Title = request.Title.Trim();
        exercise.Focus = Texte.NullIfBlank(request.Focus);
        exercise.DurationMinutes = request.DurationMinutes;
        exercise.Description = Texte.NullIfBlank(request.Description);
        exercise.ExamTargets = request.ExamTargets;
        exercise.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result<GroupTrainingExerciseDto>.Success(ToDto(exercise));
    }

    public async Task<Result> DeleteExerciseAsync(Guid userId, Guid exerciseId, CancellationToken ct = default)
    {
        var exercise = await db.GroupTrainingExercises.FirstOrDefaultAsync(e => e.Id == exerciseId, ct);
        if (exercise is null || !await db.IsClubTrainerAsync(userId, exercise.ClubId, ct))
            return Result.NotFound("Baustein nicht gefunden.");

        var now = DateTimeOffset.UtcNow;
        // Referenzen in Einheiten mit-entfernen, damit keine Einheit auf einen
        // gelöschten Baustein zeigt.
        var referencing = await db.GroupTrainingUnitItems.Where(i => i.GroupTrainingExerciseId == exerciseId).ToListAsync(ct);
        foreach (var item in referencing)
            item.DeletedAt = now;
        // Termine (auch vergangene) behalten den Titel als Freitext. Der Titel (200) passt in FreeText (500).
        foreach (var item in await db.GroupTrainingSessionItems.Where(i => i.GroupTrainingExerciseId == exerciseId).ToListAsync(ct))
        {
            item.FreeText = exercise.Title;
            item.GroupTrainingExerciseId = null;
        }
        exercise.DeletedAt = now;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    // ---- Einheiten ----

    public async Task<Result<GroupTrainingUnitDto>> CreateUnitAsync(Guid userId, Guid clubId, UpsertUnitRequest request, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupTrainingUnitDto>.Failure("Keine Trainer-Berechtigung für diesen Verein.");
        var error = await ValidateUnitAsync(clubId, request, ct);
        if (error is not null)
            return Result<GroupTrainingUnitDto>.Failure(error);

        var unit = new GroupTrainingUnit
        {
            ClubId = clubId,
            Category = request.Category,
            Title = request.Title.Trim(),
            Description = Texte.NullIfBlank(request.Description),
            CreatedByUserId = userId
        };
        db.GroupTrainingUnits.Add(unit);
        db.GroupTrainingUnitItems.AddRange(BuildItems(unit.Id, request.ExerciseIds));
        await db.SaveChangesAsync(ct);
        return Result<GroupTrainingUnitDto>.Success(await LoadUnitDtoAsync(unit.Id, ct));
    }

    public async Task<Result<GroupTrainingUnitDto>> UpdateUnitAsync(Guid userId, Guid unitId, UpsertUnitRequest request, CancellationToken ct = default)
    {
        var unit = await db.GroupTrainingUnits.Include(u => u.Items).FirstOrDefaultAsync(u => u.Id == unitId, ct);
        if (unit is null || !await db.IsClubTrainerAsync(userId, unit.ClubId, ct))
            return Result<GroupTrainingUnitDto>.NotFound("Einheit nicht gefunden.");
        var error = await ValidateUnitAsync(unit.ClubId, request, ct);
        if (error is not null)
            return Result<GroupTrainingUnitDto>.Failure(error);

        unit.Category = request.Category;
        unit.Title = request.Title.Trim();
        unit.Description = Texte.NullIfBlank(request.Description);
        unit.UpdatedAt = DateTimeOffset.UtcNow;

        // Items komplett ersetzen; neue bewusst über das DbSet (nicht die
        // getrackte Navigation) - sonst Collection-Fixup Modified statt Added.
        db.GroupTrainingUnitItems.RemoveRange(unit.Items);
        db.GroupTrainingUnitItems.AddRange(BuildItems(unit.Id, request.ExerciseIds));
        await db.SaveChangesAsync(ct);
        return Result<GroupTrainingUnitDto>.Success(await LoadUnitDtoAsync(unit.Id, ct));
    }

    public async Task<Result> DeleteUnitAsync(Guid userId, Guid unitId, CancellationToken ct = default)
    {
        var unit = await db.GroupTrainingUnits.Include(u => u.Items).FirstOrDefaultAsync(u => u.Id == unitId, ct);
        if (unit is null || !await db.IsClubTrainerAsync(userId, unit.ClubId, ct))
            return Result.NotFound("Einheit nicht gefunden.");

        var now = DateTimeOffset.UtcNow;
        unit.DeletedAt = now;
        foreach (var item in unit.Items)
            item.DeletedAt = now;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<GroupTrainingUnitDto>> DuplicateUnitAsync(Guid userId, Guid unitId, CancellationToken ct = default)
    {
        var src = await db.GroupTrainingUnits.Include(u => u.Items).AsNoTracking().FirstOrDefaultAsync(u => u.Id == unitId, ct);
        if (src is null || !await db.IsClubTrainerAsync(userId, src.ClubId, ct))
            return Result<GroupTrainingUnitDto>.NotFound("Einheit nicht gefunden.");

        var copy = new GroupTrainingUnit
        {
            ClubId = src.ClubId,
            Category = src.Category,
            Title = $"{src.Title} (Kopie)",
            Description = src.Description,
            CreatedByUserId = userId
        };
        db.GroupTrainingUnits.Add(copy);
        var orderedExerciseIds = src.Items.OrderBy(i => i.SortOrder).Select(i => i.GroupTrainingExerciseId).ToList();
        db.GroupTrainingUnitItems.AddRange(BuildItems(copy.Id, orderedExerciseIds));
        await db.SaveChangesAsync(ct);
        return Result<GroupTrainingUnitDto>.Success(await LoadUnitDtoAsync(copy.Id, ct));
    }

    // ---- Helfer ----

    private async Task<string?> ValidateUnitAsync(Guid clubId, UpsertUnitRequest request, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
            return "Titel ist erforderlich.";
        if (request.ExerciseIds is null || request.ExerciseIds.Count == 0)
            return "Mindestens einen Baustein wählen.";

        var distinct = request.ExerciseIds.Distinct().ToList();
        var found = await db.GroupTrainingExercises.CountAsync(e => e.ClubId == clubId && distinct.Contains(e.Id), ct);
        if (found != distinct.Count)
            return "Mindestens ein Baustein gehört nicht zu diesem Verein.";
        return null;
    }

    private static List<GroupTrainingUnitItem> BuildItems(Guid unitId, IReadOnlyList<Guid> exerciseIds)
    {
        var order = 0;
        return exerciseIds.Select(id => new GroupTrainingUnitItem
        {
            GroupTrainingUnitId = unitId,
            GroupTrainingExerciseId = id,
            SortOrder = order++
        }).ToList();
    }

    private async Task<GroupTrainingUnitDto> LoadUnitDtoAsync(Guid unitId, CancellationToken ct)
    {
        var unit = await db.GroupTrainingUnits
            .Include(u => u.Items).ThenInclude(i => i.Exercise)
            .AsNoTracking()
            .FirstAsync(u => u.Id == unitId, ct);
        return ToDto(unit);
    }

    private static GroupTrainingExerciseDto ToDto(GroupTrainingExercise e) =>
        new(e.Id, e.ClubId, e.Category, e.Title, e.Focus, e.DurationMinutes, e.Description, e.ExamTargets);

    private static GroupTrainingUnitDto ToDto(GroupTrainingUnit u)
    {
        var items = u.Items
            .Where(i => i.Exercise != null)
            .OrderBy(i => i.SortOrder)
            .Select(i => new GroupTrainingUnitItemDto(i.Id, i.GroupTrainingExerciseId, i.SortOrder, ToDto(i.Exercise!)))
            .ToList();
        return new GroupTrainingUnitDto(
            u.Id, u.ClubId, u.Category, u.Title, u.Description,
            items.Sum(i => i.Exercise.DurationMinutes ?? 0),
            items);
    }
}
