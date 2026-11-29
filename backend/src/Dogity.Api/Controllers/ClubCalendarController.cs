using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Vereinskalender und vereinsweite Termine (Dogity 2.0 "Vereinsleben", hinter dem Vorschau-Schalter: ist er aus,
/// antworten alle Endpunkte mit 404). Die Rechte prüft der Dienst; wer sie nicht hat, bekommt 404.
/// </summary>
[VorschauVereinsleben]
[Route("api/clubs/{clubId:guid}")]
public class ClubCalendarController(IClubCalendarService service) : ApiControllerBase
{
    [HttpGet("kalender")]
    public async Task<ActionResult<IReadOnlyList<ClubCalendarEntryDto>>> GetCalendar(
        Guid clubId, [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct) =>
        FromResult(await service.GetAsync(CurrentUserId, clubId, from, to, ct));

    [HttpPost("vereinstermine")]
    public async Task<ActionResult<ClubCalendarEntryDto>> Create(Guid clubId, SaveClubEventRequest request, CancellationToken ct) =>
        FromResult(await service.CreateEventAsync(CurrentUserId, clubId, request, ct));

    [HttpPut("vereinstermine/{id:guid}")]
    public async Task<ActionResult<ClubCalendarEntryDto>> Update(Guid clubId, Guid id, SaveClubEventRequest request, CancellationToken ct) =>
        FromResult(await service.UpdateEventAsync(CurrentUserId, clubId, id, request, ct));

    [HttpPost("vereinstermine/{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid clubId, Guid id, CancellationToken ct) =>
        FromResult(await service.CancelEventAsync(CurrentUserId, clubId, id, ct));

    [HttpDelete("vereinstermine/{id:guid}")]
    public async Task<IActionResult> Delete(Guid clubId, Guid id, CancellationToken ct) =>
        FromResult(await service.DeleteEventAsync(CurrentUserId, clubId, id, ct));

    /// <summary>Zu- oder Absage eines Mitglieds zu einem kommenden Vereinstermin.</summary>
    [HttpPut("vereinstermine/{id:guid}/response")]
    public async Task<ActionResult<ClubCalendarEntryDto>> Respond(Guid clubId, Guid id, RespondToSessionRequest request, CancellationToken ct) =>
        FromResult(await service.RespondAsync(CurrentUserId, clubId, id, request.Attending, ct));
}
