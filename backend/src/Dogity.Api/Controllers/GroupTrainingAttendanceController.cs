using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Anwesenheit im Gruppentraining und ihre Übernahme ins Tagebuch (Dogity 2.0 "Vereinsleben", hinter dem
/// Vorschau-Schalter: ist er aus, antworten alle Endpunkte mit 404). Die Rechte prüft der Dienst.
/// </summary>
[VorschauVereinsleben]
[Route("api/group-training")]
public class GroupTrainingAttendanceController(IGroupTrainingAttendanceService service) : ApiControllerBase
{
    [HttpGet("sessions/{sessionId:guid}/attendance")]
    public async Task<ActionResult<SessionAttendanceDto>> Get(Guid sessionId, CancellationToken ct) =>
        FromResult(await service.GetAsync(CurrentUserId, sessionId, ct));

    [HttpPut("sessions/{sessionId:guid}/attendance")]
    public async Task<ActionResult<SessionAttendanceDto>> Set(Guid sessionId, SetAttendanceRequest request, CancellationToken ct) =>
        FromResult(await service.SetAsync(CurrentUserId, sessionId, request.UserIds, ct));

    /// <summary>Die eigenen offenen Vorschläge "Training ins Tagebuch übernehmen".</summary>
    [HttpGet("attendance/open")]
    public async Task<ActionResult<IReadOnlyList<OpenAttendanceDto>>> GetOpen(CancellationToken ct) =>
        FromResult(await service.GetOpenAsync(CurrentUserId, ct));

    [HttpPost("attendance/{id:guid}/diary")]
    public async Task<IActionResult> TakeIntoDiary(Guid id, TakeAttendanceIntoDiaryRequest request, CancellationToken ct) =>
        FromResult(await service.TakeIntoDiaryAsync(CurrentUserId, id, request, ct));

    [HttpPost("attendance/{id:guid}/dismiss")]
    public async Task<IActionResult> Dismiss(Guid id, CancellationToken ct) =>
        FromResult(await service.DismissAsync(CurrentUserId, id, ct));
}
