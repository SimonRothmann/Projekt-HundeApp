using Dogity.Application.Training;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

[Route("api/trainings")]
public class TrainingController(ITrainingService trainingService) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<TrainingSessionDto>>> GetByDog(
        [FromQuery] Guid dogId,
        [FromQuery] DateOnly? from,
        [FromQuery] DateOnly? to,
        CancellationToken ct)
    {
        var result = await trainingService.GetByDogAsync(CurrentUserId, dogId, from, to, ct);
        return FromResult(result);
    }

    [HttpGet("exercise-history")]
    public async Task<ActionResult<IReadOnlyList<UebungsVerlaufDto>>> GetExerciseHistory([FromQuery] Guid dogId, CancellationToken ct)
    {
        var result = await trainingService.GetUebungsVerlaufAsync(CurrentUserId, dogId, ct);
        return FromResult(result);
    }

    [HttpPost]
    public async Task<ActionResult<TrainingSessionDto>> Create(CreateTrainingSessionRequest request, CancellationToken ct)
    {
        var result = await trainingService.CreateAsync(CurrentUserId, request, ct);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors });

        // Ohne Ziel-Adresse im Location-Header: Einzelabruf gibt es nicht, das Frontend lädt Listen.
        return StatusCode(StatusCodes.Status201Created, result.Value);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await trainingService.DeleteAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    /// <summary>Zuletzt benutzte Trainingsorte - Schnellauswahl statt Suche.</summary>
    [HttpGet("locations")]
    public async Task<ActionResult<IReadOnlyList<RecentLocationDto>>> GetRecentLocations(CancellationToken ct)
    {
        var result = await trainingService.GetRecentLocationsAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/context")]
    public async Task<ActionResult<TrainingSessionDto>> SetContext(Guid id, UpdateSessionContextRequest request, CancellationToken ct)
    {
        var result = await trainingService.SetSessionContextAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    /// <summary>
    /// Datum korrigieren. Trainings werden oft erst abends oder Tage später
    /// nachgetragen und landen dann auf dem Tag, an dem man sie eingetippt hat.
    /// Verschoben wird der ganze Trainingstag, zu dem die Einheit gehört (siehe
    /// ITrainingService.MoveTrainingDayAsync).
    /// </summary>
    [HttpPut("{id:guid}/date")]
    public async Task<ActionResult<TrainingSessionDto>> MoveDay(Guid id, UpdateSessionDateRequest request, CancellationToken ct)
    {
        var result = await trainingService.MoveTrainingDayAsync(CurrentUserId, id, request.Date, ct);
        return FromResult(result);
    }

    /// <summary>
    /// Dauer des Trainingstags korrigieren (siehe ITrainingService.SetDayDurationAsync).
    /// </summary>
    [HttpPut("{id:guid}/duration")]
    public async Task<ActionResult<TrainingSessionDto>> SetDayDuration(Guid id, UpdateSessionDurationRequest request, CancellationToken ct)
    {
        var result = await trainingService.SetDayDurationAsync(CurrentUserId, id, request.DurationMinutes, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/feedback")]
    public async Task<IActionResult> SetFeedback(Guid id, SetFeedbackRequest request, CancellationToken ct)
    {
        var result = await trainingService.SetFeedbackAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    /// <summary>Der Besitzer antwortet auf das Trainer-Feedback (Danke/Verstanden, Rückfrage).</summary>
    [HttpPut("{id:guid}/feedback-reply")]
    public async Task<IActionResult> ReplyToFeedback(Guid id, FeedbackReplyRequest request, CancellationToken ct)
    {
        var result = await trainingService.ReplyToFeedbackAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/notes")]
    public async Task<IActionResult> UpdateSessionNotes(Guid id, UpdateSessionNotesRequest request, CancellationToken ct)
    {
        var result = await trainingService.UpdateSessionNotesAsync(CurrentUserId, id, request.Notes, ct);
        return FromResult(result);
    }

    [HttpPut("exercises/{exerciseId:guid}/notes")]
    public async Task<IActionResult> UpdateExerciseNotes(Guid exerciseId, UpdateExerciseNotesRequest request, CancellationToken ct)
    {
        var result = await trainingService.UpdateExerciseNotesAsync(CurrentUserId, exerciseId, request.Notes, ct);
        return FromResult(result);
    }

    [HttpPut("exercises/{exerciseId:guid}")]
    public async Task<ActionResult<TrainingSessionDto>> UpdateExercise(Guid exerciseId, UpdateTrainingExerciseRequest request, CancellationToken ct)
    {
        var result = await trainingService.UpdateExerciseAsync(CurrentUserId, exerciseId, request, ct);
        return FromResult(result);
    }

    [HttpDelete("exercises/{exerciseId:guid}")]
    public async Task<ActionResult<TrainingSessionDto>> DeleteExercise(Guid exerciseId, CancellationToken ct)
    {
        var result = await trainingService.DeleteExerciseAsync(CurrentUserId, exerciseId, ct);
        return FromResult(result);
    }

    [HttpPut("exercises/{exerciseId:guid}/trainer-rating")]
    public async Task<IActionResult> SetExerciseTrainerRating(Guid exerciseId, SetExerciseTrainerRatingRequest request, CancellationToken ct)
    {
        var result = await trainingService.SetExerciseTrainerRatingAsync(CurrentUserId, exerciseId, request.Rating, request.Note, ct);
        return FromResult(result);
    }

    /// <summary>"Fertig": das Training ohne Feedback-Text abhaken.</summary>
    [HttpPut("{id:guid}/trainer-reviewed")]
    public async Task<IActionResult> MarkSessionReviewed(Guid id, CancellationToken ct)
    {
        var result = await trainingService.MarkSessionReviewedAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    /// <summary>Das Abhaken zurücknehmen ("Rückgängig").</summary>
    [HttpDelete("{id:guid}/trainer-reviewed")]
    public async Task<IActionResult> UnmarkSessionReviewed(Guid id, CancellationToken ct)
    {
        var result = await trainingService.UnmarkSessionReviewedAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    /// <summary>"Passt so": Selbsteinschätzungen als Trainer-Bewertung übernehmen und abhaken.</summary>
    [HttpPut("{id:guid}/accept-self-ratings")]
    public async Task<IActionResult> AcceptSelfRatings(Guid id, CancellationToken ct)
    {
        var result = await trainingService.AcceptSelfRatingsAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpGet("trainer/sessions")]
    public async Task<ActionResult<IReadOnlyList<TrainerSessionToRateDto>>> GetSessionsToRate(CancellationToken ct)
    {
        var result = await trainingService.GetSessionsToRateAsync(CurrentUserId, ct);
        return FromResult(result);
    }
}
