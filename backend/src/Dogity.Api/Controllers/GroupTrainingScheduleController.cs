using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Dogity.Domain.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Terminplanung fürs Gruppentraining (siehe docs/GROUP_TRAINING_SCHEDULE.md).
/// Trainer-Routen sind ClubTrainer-gated (im Service geprüft); die
/// Mitglieder-Routen liefern nur Termine der eigenen Gruppen bzw. nehmen
/// Zu- und Absagen dafür entgegen.
/// </summary>
[Route("api/group-training/schedule")]
public class GroupTrainingScheduleController(IGroupTrainingScheduleService service) : ApiControllerBase
{
    [HttpGet("clubs/{clubId:guid}")]
    public async Task<ActionResult<IReadOnlyList<GroupTrainingSessionDto>>> GetClubSchedule(
        Guid clubId,
        [FromQuery] DateOnly from,
        [FromQuery] DateOnly? to,
        [FromQuery] Guid? groupId,
        [FromQuery] GroupTrainingCategory? category,
        [FromQuery] bool mineOnly,
        CancellationToken ct)
    {
        var result = await service.GetClubScheduleAsync(CurrentUserId, clubId, from, to, groupId, category, mineOnly, ct);
        return FromResult(result);
    }

    /// <summary>Kommende Termine der eigenen Gruppen (Mitglieder-Sicht, read-only).</summary>
    [HttpGet("mine")]
    public async Task<ActionResult<IReadOnlyList<GroupTrainingSessionDto>>> GetMySchedule([FromQuery] DateOnly from, CancellationToken ct)
    {
        var result = await service.GetMemberScheduleAsync(CurrentUserId, from, ct);
        return FromResult(result);
    }

    /// <summary>Zu- oder Absage eines Gruppenmitglieds zu einem kommenden Termin.</summary>
    [HttpPut("sessions/{id:guid}/response")]
    public async Task<ActionResult<GroupTrainingSessionDto>> Respond(Guid id, RespondToSessionRequest request, CancellationToken ct)
    {
        var result = await service.RespondAsync(CurrentUserId, id, request.Attending, ct);
        return FromResult(result);
    }

    [HttpPost("clubs/{clubId:guid}/sessions")]
    public async Task<ActionResult<GroupTrainingSessionDto>> Create(Guid clubId, CreateSessionRequest request, CancellationToken ct)
    {
        var result = await service.CreateSessionAsync(CurrentUserId, clubId, request, ct);
        return FromResult(result);
    }

    [HttpPost("clubs/{clubId:guid}/series")]
    public async Task<ActionResult<IReadOnlyList<GroupTrainingSessionDto>>> GenerateSeries(Guid clubId, GenerateSeriesRequest request, CancellationToken ct)
    {
        var result = await service.GenerateSeriesAsync(CurrentUserId, clubId, request, ct);
        return FromResult(result);
    }

    /// <summary>Mix-Generator: liefert einen Baustein-Entwurf für die Kategorie.</summary>
    [HttpGet("clubs/{clubId:guid}/generate-content")]
    public async Task<ActionResult<IReadOnlyList<GroupTrainingExerciseDto>>> GenerateContent(
        Guid clubId, [FromQuery] GroupTrainingCategory category, [FromQuery] Guid? groupId, [FromQuery] DateTimeOffset? startsAt, CancellationToken ct)
    {
        var result = await service.GenerateContentAsync(CurrentUserId, clubId, category, ct, groupId, startsAt);
        return FromResult(result);
    }

    /// <summary>Vereinstrainer:innen für die Co-Trainer-Zuweisung.</summary>
    [HttpGet("clubs/{clubId:guid}/trainers")]
    public async Task<ActionResult<IReadOnlyList<SessionTrainerDto>>> GetClubTrainers(Guid clubId, CancellationToken ct)
    {
        var result = await service.GetClubTrainersAsync(CurrentUserId, clubId, ct);
        return FromResult(result);
    }

    [HttpPut("sessions/{id:guid}")]
    public async Task<ActionResult<GroupTrainingSessionDto>> Update(Guid id, UpdateSessionRequest request, CancellationToken ct)
    {
        var result = await service.UpdateSessionAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPost("sessions/{id:guid}/cancel")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct)
    {
        var result = await service.CancelSessionAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpDelete("sessions/{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await service.DeleteSessionAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    /// <summary>Serie ab einem Termin verlegen (Vereinsleben, hinter dem Vorschau-Schalter).</summary>
    [VorschauVereinsleben]
    [HttpPut("series/{seriesId:guid}")]
    public async Task<IActionResult> UpdateSeries(Guid seriesId, UpdateSeriesRequest request, CancellationToken ct) =>
        FromResult(await service.UpdateSeriesAsync(CurrentUserId, seriesId, request, ct));

    /// <summary>Serie ab einem Termin absagen (Vereinsleben, hinter dem Vorschau-Schalter).</summary>
    [VorschauVereinsleben]
    [HttpPost("series/{seriesId:guid}/cancel")]
    public async Task<IActionResult> CancelSeries(Guid seriesId, CancelSeriesRequest request, CancellationToken ct) =>
        FromResult(await service.CancelSeriesAsync(CurrentUserId, seriesId, request, ct));
}
