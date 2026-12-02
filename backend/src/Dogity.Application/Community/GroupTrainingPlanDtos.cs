using Dogity.Domain.Community;

namespace Dogity.Application.Community;

/// <summary>
/// Gruppenplan (Vereinsleben VL6): die letzten und nächsten Wochen einer Gruppe auf einen Blick,
/// womit sie zuletzt gearbeitet hat und was lange nicht dran war. Nur lesen.
/// </summary>
public record GroupPlanDto(
    Guid GroupId,
    string GroupName,
    /// <summary>Mo-So-Wochen in Vereinszeit: die vier davor, die laufende und die vier danach.</summary>
    IReadOnlyList<PlanWeekDto> Weeks,
    /// <summary>Fokus je Baustein in den vier Wochen vor der laufenden, häufigste zuerst.</summary>
    IReadOnlyList<PlanFocusCountDto> FocusCounts,
    /// <summary>Bausteine der Vereinsbibliothek, die in dieser Gruppe seit sechs Wochen nicht vorkamen (nie genutzte zuerst).</summary>
    IReadOnlyList<PlanLongAgoDto> LongAgo);

public record PlanWeekDto(DateOnly Monday, int IsoWeek, bool Current, IReadOnlyList<PlanSessionDto> Sessions);

public record PlanSessionDto(
    Guid Id,
    DateTimeOffset StartsAt,
    GroupTrainingSessionStatus Status,
    IReadOnlyList<PlanItemDto> Items);

/// <summary>Eine Inhaltsposition: Bausteintitel mit Fokus, oder der Freitext ohne Fokus.</summary>
public record PlanItemDto(string Name, string? Focus);

public record PlanFocusCountDto(string Focus, int Count);

/// <summary>Ein Baustein, der lange nicht dran war; <paramref name="LastUsed"/> null = in dieser Gruppe nie genutzt.</summary>
public record PlanLongAgoDto(Guid ExerciseId, string Title, string? Focus, DateOnly? LastUsed);
