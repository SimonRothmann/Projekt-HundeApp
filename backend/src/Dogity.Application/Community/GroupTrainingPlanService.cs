using System.Globalization;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

public interface IGroupTrainingPlanService
{
    Task<Result<GroupPlanDto>> GetAsync(Guid userId, Guid groupId, CancellationToken ct = default);
}

/// <summary>
/// Gruppenplan (Vereinsleben VL6, hinter dem Vorschau-Schalter): liest nur. Sehen darf ihn, wer die Termine
/// der Gruppe planen darf - dieselbe Regel wie <c>KannTerminVerwaltenAsync</c>; für alle anderen "nicht gefunden".
/// </summary>
public class GroupTrainingPlanService(IApplicationDbContext db, Vorschau vorschau) : IGroupTrainingPlanService
{
    private const int WochenDavor = 4;
    private const int WochenDanach = 4;
    private const int LangeNichtTage = 42;
    private const int LangeNichtMax = 10;

    public async Task<Result<GroupPlanDto>> GetAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var gruppe = vorschau.Vereinsleben ? await db.GetManageableGroupAsync(userId, groupId, ct) : null;
        if (gruppe?.ClubId is not { } clubId || !await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupPlanDto>.NotFound("Gruppe nicht gefunden.");

        var jetzt = DateTimeOffset.UtcNow;
        var heute = Vereinszeit.Tag(jetzt);
        var montag = heute.AddDays(-(((int)heute.DayOfWeek + 6) % 7));
        var vonTag = montag.AddDays(-7 * WochenDavor);
        var bisTag = montag.AddDays(7 * (WochenDanach + 1));
        var aktuellBeginn = Vereinszeit.TagesBeginn(montag);
        var von = Vereinszeit.TagesBeginn(vonTag);
        var bis = Vereinszeit.TagesBeginn(bisTag);

        var termine = await db.GroupTrainingSessions
            .Where(s => s.GroupId == groupId && s.StartsAt >= von && s.StartsAt < bis)
            .Include(s => s.Items).ThenInclude(i => i.Exercise)
            .OrderBy(s => s.StartsAt)
            .AsNoTracking()
            .ToListAsync(ct);

        var wochen = Enumerable.Range(0, WochenDavor + 1 + WochenDanach).Select(n =>
        {
            var tag = vonTag.AddDays(7 * n);
            var inWoche = termine
                .Where(s => Vereinszeit.Tag(s.StartsAt) >= tag && Vereinszeit.Tag(s.StartsAt) < tag.AddDays(7))
                .Select(s => new PlanSessionDto(s.Id, s.StartsAt, s.Status,
                    s.Items.OrderBy(i => i.SortOrder)
                        .Select(i => new PlanItemDto(i.Exercise?.Title ?? i.FreeText ?? "", i.Exercise?.Focus))
                        .ToList()))
                .ToList();
            return new PlanWeekDto(tag, ISOWeek.GetWeekOfYear(tag.ToDateTime(TimeOnly.MinValue)), tag == montag, inWoche);
        }).ToList();

        // Schwerpunkte: was die Gruppe in den vier Wochen vor der laufenden tatsächlich geübt hat (nicht Abgesagtes).
        var fokus = termine
            .Where(s => s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt < aktuellBeginn)
            .SelectMany(s => s.Items)
            .Select(i => i.Exercise?.Focus?.Trim())
            .Where(f => !string.IsNullOrEmpty(f))
            .GroupBy(f => f!, StringComparer.OrdinalIgnoreCase)
            .Select(g => new PlanFocusCountDto(g.Key, g.Count()))
            .OrderByDescending(f => f.Count).ThenBy(f => f.Focus, StringComparer.OrdinalIgnoreCase)
            .ToList();

        return Result<GroupPlanDto>.Success(new GroupPlanDto(groupId, gruppe.Name, wochen, fokus, await LangeNichtDranAsync(clubId, groupId, jetzt, ct)));
    }

    /// <summary>
    /// Bausteine der Kategorie der Gruppe (die ihres letzten, sonst nächsten geplanten Termins - so lässt sie der
    /// Generator zu), die seit sechs Wochen in keinem geplanten Termin der Gruppe vorkamen; nie genutzte zuerst,
    /// dann am längsten her.
    /// </summary>
    private async Task<IReadOnlyList<PlanLongAgoDto>> LangeNichtDranAsync(Guid clubId, Guid groupId, DateTimeOffset jetzt, CancellationToken ct)
    {
        var geplant = db.GroupTrainingSessions.Where(s => s.GroupId == groupId && s.Status == GroupTrainingSessionStatus.Planned);
        var kategorie = await geplant.Where(s => s.StartsAt <= jetzt).OrderByDescending(s => s.StartsAt).Select(s => (GroupTrainingCategory?)s.Category).FirstOrDefaultAsync(ct)
            ?? await geplant.Where(s => s.StartsAt > jetzt).OrderBy(s => s.StartsAt).Select(s => (GroupTrainingCategory?)s.Category).FirstOrDefaultAsync(ct);
        if (kategorie is not { } kat) return [];

        var verlauf = await geplant
            .SelectMany(s => s.Items.Where(i => i.GroupTrainingExerciseId != null).Select(i => new { s.StartsAt, Id = i.GroupTrainingExerciseId!.Value }))
            .AsNoTracking()
            .ToListAsync(ct);
        var schwelle = jetzt.AddDays(-LangeNichtTage);
        var zuletzt = verlauf.GroupBy(v => v.Id).ToDictionary(
            g => g.Key,
            g => (Neuestes: g.Max(v => v.StartsAt), Vergangen: g.Where(v => v.StartsAt <= jetzt).Select(v => (DateTimeOffset?)v.StartsAt).Max()));

        var bausteine = await db.GroupTrainingExercises
            .Where(e => e.ClubId == clubId && e.Category == kat)
            .Select(e => new { e.Id, e.Title, e.Focus })
            .AsNoTracking()
            .ToListAsync(ct);
        return bausteine
            .Where(e => !zuletzt.TryGetValue(e.Id, out var z) || z.Neuestes < schwelle)
            .Select(e => new { e.Id, e.Title, e.Focus, Zuletzt = zuletzt.TryGetValue(e.Id, out var z) ? z.Vergangen : null })
            .OrderBy(e => e.Zuletzt ?? DateTimeOffset.MinValue).ThenBy(e => e.Title, StringComparer.OrdinalIgnoreCase)
            .Take(LangeNichtMax)
            .Select(e => new PlanLongAgoDto(e.Id, e.Title, e.Focus, e.Zuletzt is { } z ? Vereinszeit.Tag(z) : null))
            .ToList();
    }
}
