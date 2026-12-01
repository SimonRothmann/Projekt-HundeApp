using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>Vereinskalender und vereinsweite Termine (siehe <see cref="ClubCalendarService"/>).</summary>
public interface IClubCalendarService
{
    /// <summary>
    /// Die Einträge des Vereins im Zeitraum, nach Zeit sortiert. Vorgabe: ab heute (Vereinszeit) gut ein halbes
    /// Jahr; höchstens <see cref="ClubCalendarService.MaxTage"/> Tage. Nur für Personen des Vereins, sonst 404.
    /// </summary>
    Task<Result<IReadOnlyList<ClubCalendarEntryDto>>> GetAsync(Guid userId, Guid clubId, DateOnly? from, DateOnly? to, CancellationToken ct = default);

    /// <summary>Vereinstermin anlegen, ändern, absagen, löschen: nur die Verwaltung. Die Absage meldet es den Zusager:innen.</summary>
    Task<Result<ClubCalendarEntryDto>> CreateEventAsync(Guid userId, Guid clubId, SaveClubEventRequest request, CancellationToken ct = default, bool hinweise = true);
    Task<Result<ClubCalendarEntryDto>> UpdateEventAsync(Guid userId, Guid clubId, Guid eventId, SaveClubEventRequest request, CancellationToken ct = default);
    Task<Result> CancelEventAsync(Guid userId, Guid clubId, Guid eventId, CancellationToken ct = default);
    Task<Result> DeleteEventAsync(Guid userId, Guid clubId, Guid eventId, CancellationToken ct = default);

    /// <summary>Zu- oder Absage eines Vereinsmitglieds zu einem geplanten, noch nicht begonnenen Vereinstermin.</summary>
    Task<Result<ClubCalendarEntryDto>> RespondAsync(Guid userId, Guid clubId, Guid eventId, bool attending, CancellationToken ct = default);
}
