using Dogity.Application.Dogs;
using Dogity.Application.Training;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Dogity.Api.Controllers;

[Route("api/dogs")]
public class DogsController(IDogService dogService, IDogPauseService pauseService, IDogHealthService healthService, IMerkzettelService merkzettelService) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<DogDto>>> GetMyDogs(CancellationToken ct)
    {
        var result = await dogService.GetMyDogsAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    /// <summary>Offene Einladungen, einen Hund mitzuverwalten.</summary>
    [HttpGet("invitations")]
    public async Task<ActionResult<IReadOnlyList<DogInvitationDto>>> GetMyInvitations(CancellationToken ct) =>
        FromResult(await dogService.GetMyInvitationsAsync(CurrentUserId, ct));

    [HttpPost("{id:guid}/invitation/accept")]
    public async Task<IActionResult> AcceptInvitation(Guid id, CancellationToken ct) =>
        FromResult(await dogService.RespondToInvitationAsync(CurrentUserId, id, accept: true, ct));

    [HttpPost("{id:guid}/invitation/decline")]
    public async Task<IActionResult> DeclineInvitation(Guid id, CancellationToken ct) =>
        FromResult(await dogService.RespondToInvitationAsync(CurrentUserId, id, accept: false, ct));

    [HttpGet("supervised")]
    public async Task<ActionResult<IReadOnlyList<SupervisedDogDto>>> GetSupervised(CancellationToken ct)
    {
        var result = await dogService.GetSupervisedDogsAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<DogDto>> GetById(Guid id, CancellationToken ct)
    {
        var result = await dogService.GetByIdAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpPost]
    public async Task<ActionResult<DogDto>> Create(CreateDogRequest request, CancellationToken ct)
    {
        var result = await dogService.CreateAsync(CurrentUserId, request, ct);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors });

        return CreatedAtAction(nameof(GetById), new { id = result.Value!.Id }, result.Value);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<DogDto>> Update(Guid id, UpdateDogRequest request, CancellationToken ct)
    {
        var result = await dogService.UpdateAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/archive")]
    public async Task<IActionResult> SetArchived(Guid id, ArchiveDogRequest request, CancellationToken ct)
    {
        var result = await dogService.SetArchivedAsync(CurrentUserId, id, request.Archived, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await dogService.DeleteAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    /// <summary>
    /// Profilbild als Data-URI - direkt in ein img-Element hängbar. 204, wenn
    /// keines hinterlegt ist; das Frontend zeigt dann das Platzhalter-Symbol.
    ///
    /// Beantwortet einen bedingten Abruf (If-None-Match) mit 304 und ohne
    /// Rumpf. Das Bild wiegt als Data-URI rund 64 KB und hing bisher an jedem
    /// Aufbau jeder Liste, in der der Hund vorkommt: Die Antwort trug kein
    /// ETag, der Browser konnte sie nicht behalten, und eine Trainerübersicht
    /// mit einem Dutzend Hunden lud bei jedem Besuch rund ein Megabyte neu.
    /// </summary>
    [HttpGet("{id:guid}/image")]
    public async Task<ActionResult<DogImageDto>> GetImage(Guid id, CancellationToken ct)
    {
        // Zuerst nur das Kennzeichen holen - das liest die Bilddaten nicht mit.
        var etag = await dogService.GetImageETagAsync(CurrentUserId, id, ct);
        // Wie bisher: kein Zugriff und kein hinterlegtes Bild sind für den
        // Aufrufer dasselbe - 204, das Frontend zeigt das Platzhalter-Symbol.
        if (!etag.Succeeded) return NoContent();

        // Private, nicht öffentlich zwischenspeicherbar: Das Bild hängt an der
        // Zugriffsprüfung des angemeldeten Nutzers, ein geteilter Cache
        // (Proxy) dürfte es nicht weiterreichen. must-revalidate, damit der
        // Browser den Wechsel eines Bildes sofort bemerkt statt es
        // auszusitzen - die Ersparnis kommt aus dem 304, nicht aus einer
        // Verfallszeit.
        Response.Headers.CacheControl = "private, no-cache, must-revalidate";
        Response.Headers.ETag = etag.Value;

        if (Request.Headers.IfNoneMatch.Contains(etag.Value))
            return StatusCode(StatusCodes.Status304NotModified);

        var result = await dogService.GetImageAsync(CurrentUserId, id, ct);
        return result.Succeeded ? Ok(result.Value) : NoContent();
    }

    [HttpPut("{id:guid}/image")]
    public async Task<IActionResult> SetImage(Guid id, DogImageDto request, CancellationToken ct)
    {
        var result = await dogService.SetImageAsync(CurrentUserId, id, request.DataUrl, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/image")]
    public async Task<IActionResult> DeleteImage(Guid id, CancellationToken ct)
    {
        var result = await dogService.DeleteImageAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}/owners")]
    public async Task<ActionResult<IReadOnlyList<DogOwnerDto>>> GetOwners(Guid id, CancellationToken ct)
    {
        var result = await dogService.GetOwnersAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/owners")]
    public async Task<IActionResult> AddOwner(Guid id, AddDogOwnerRequest request, CancellationToken ct)
    {
        var result = await dogService.AddOwnerAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/owners/{userId:guid}")]
    public async Task<IActionResult> RemoveOwner(Guid id, Guid userId, CancellationToken ct)
    {
        var result = await dogService.RemoveOwnerAsync(CurrentUserId, id, userId, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}/betreuungen")]
    public async Task<ActionResult<IReadOnlyList<DogBetreuungDto>>> GetSupervisions(Guid id, CancellationToken ct)
    {
        var result = await dogService.GetSupervisionsAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/betreuungen/{trainerId:guid}")]
    public async Task<IActionResult> EndSupervision(Guid id, Guid trainerId, CancellationToken ct)
    {
        var result = await dogService.EndSupervisionAsync(CurrentUserId, id, trainerId, ct);
        return FromResult(result);
    }

    /// <summary>Der Verlauf der Trainingspausen: Besitzer:innen mit Grund und Notiz, betreuende Trainer:innen nur mit Zeitraum.</summary>
    [HttpGet("{id:guid}/pausen")]
    public async Task<ActionResult<IReadOnlyList<DogPauseDto>>> GetPauses(Guid id, CancellationToken ct) =>
        FromResult(await pauseService.GetAsync(CurrentUserId, id, ct));

    [HttpPost("{id:guid}/pausen")]
    public async Task<ActionResult<DogPauseDto>> CreatePause(Guid id, SaveDogPauseRequest request, CancellationToken ct) =>
        FromResult(await pauseService.CreateAsync(CurrentUserId, id, request, ct));

    [HttpPut("{id:guid}/pausen/{pauseId:guid}")]
    public async Task<ActionResult<DogPauseDto>> UpdatePause(Guid id, Guid pauseId, SaveDogPauseRequest request, CancellationToken ct) =>
        FromResult(await pauseService.UpdateAsync(CurrentUserId, id, pauseId, request, ct));

    /// <summary>Beendet eine laufende Pause vorzeitig: Der Hund trainiert ab heute wieder.</summary>
    [HttpPut("{id:guid}/pausen/{pauseId:guid}/beenden")]
    public async Task<IActionResult> EndPause(Guid id, Guid pauseId, CancellationToken ct) =>
        FromResult(await pauseService.EndAsync(CurrentUserId, id, pauseId, ct));

    [HttpDelete("{id:guid}/pausen/{pauseId:guid}")]
    public async Task<IActionResult> DeletePause(Guid id, Guid pauseId, CancellationToken ct) =>
        FromResult(await pauseService.DeleteAsync(CurrentUserId, id, pauseId, ct));

    /// <summary>Gesundheitseinträge (Impfungen, Entwurmung, Tierarzt): nur Besitzer:innen - alle anderen bekommen 404.</summary>
    [HttpGet("{id:guid}/gesundheit")]
    public async Task<ActionResult<IReadOnlyList<DogHealthRecordDto>>> GetHealth(Guid id, CancellationToken ct) =>
        FromResult(await healthService.GetAsync(CurrentUserId, id, ct));

    [HttpPost("{id:guid}/gesundheit")]
    public async Task<ActionResult<DogHealthRecordDto>> CreateHealthRecord(Guid id, SaveDogHealthRecordRequest request, CancellationToken ct) =>
        FromResult(await healthService.CreateAsync(CurrentUserId, id, request, ct));

    [HttpPut("{id:guid}/gesundheit/{eintragId:guid}")]
    public async Task<ActionResult<DogHealthRecordDto>> UpdateHealthRecord(Guid id, Guid eintragId, SaveDogHealthRecordRequest request, CancellationToken ct) =>
        FromResult(await healthService.UpdateAsync(CurrentUserId, id, eintragId, request, ct));

    [HttpDelete("{id:guid}/gesundheit/{eintragId:guid}")]
    public async Task<IActionResult> DeleteHealthRecord(Guid id, Guid eintragId, CancellationToken ct) =>
        FromResult(await healthService.DeleteAsync(CurrentUserId, id, eintragId, ct));

    /// <summary>Merkzettel fürs nächste Training: nur Besitzer:innen - betreuende Trainer:innen und alle anderen bekommen 404.</summary>
    [HttpGet("{id:guid}/merkzettel")]
    public async Task<ActionResult<IReadOnlyList<TrainingNoteDto>>> GetMerkzettel(Guid id, CancellationToken ct) =>
        FromResult(await merkzettelService.GetAsync(CurrentUserId, id, ct));

    [HttpPost("{id:guid}/merkzettel")]
    public async Task<ActionResult<TrainingNoteDto>> CreateMerkzettelEintrag(Guid id, SaveTrainingNoteRequest request, CancellationToken ct) =>
        FromResult(await merkzettelService.CreateAsync(CurrentUserId, id, request, ct));

    /// <summary>Die Erinnerung zum Merkzettel jetzt schicken (Push-Test). Gedrosselt wie Einladungen, damit niemand Pushs am Stück auslöst.</summary>
    [HttpPost("{id:guid}/merkzettel/test-erinnerung")]
    [EnableRateLimiting("invite")]
    public async Task<ActionResult<bool>> TestMerkzettelErinnerung(Guid id, CancellationToken ct) =>
        FromResult(await merkzettelService.TestErinnerungAsync(CurrentUserId, id, ct));

    [HttpPut("{id:guid}/merkzettel/{eintragId:guid}")]
    public async Task<ActionResult<TrainingNoteDto>> UpdateMerkzettelEintrag(Guid id, Guid eintragId, SaveTrainingNoteRequest request, CancellationToken ct) =>
        FromResult(await merkzettelService.UpdateAsync(CurrentUserId, id, eintragId, request, ct));

    [HttpPut("{id:guid}/merkzettel/{eintragId:guid}/erledigt")]
    public async Task<ActionResult<TrainingNoteDto>> SetMerkzettelEintragErledigt(Guid id, Guid eintragId, SetTrainingNoteDoneRequest request, CancellationToken ct) =>
        FromResult(await merkzettelService.SetDoneAsync(CurrentUserId, id, eintragId, request.Done, ct));

    [HttpDelete("{id:guid}/merkzettel/{eintragId:guid}")]
    public async Task<IActionResult> DeleteMerkzettelEintrag(Guid id, Guid eintragId, CancellationToken ct) =>
        FromResult(await merkzettelService.DeleteAsync(CurrentUserId, id, eintragId, ct));

    /// <summary>Das nächste Training des Hundes (Gruppentermin, angegebener Rhythmus oder Muster aus dem Tagebuch) für die Beschriftung beim Merken. Mit <c>datum</c> (und <c>uhrzeit</c>) die Vorschau für ein gewähltes Datum.</summary>
    [HttpGet("{id:guid}/naechstes-training")]
    public async Task<ActionResult<NextTrainingDto>> GetNaechstesTraining(Guid id, DateOnly? datum, TimeOnly? uhrzeit, CancellationToken ct) =>
        FromResult(await merkzettelService.GetNextTrainingAsync(CurrentUserId, id, datum, uhrzeit, ct));

    /// <summary>"Wann trainierst du meistens?": speichert den Rhythmus des Hundes und liefert das daraus folgende nächste Training.</summary>
    [HttpPut("{id:guid}/trainingsrhythmus")]
    public async Task<ActionResult<NextTrainingDto>> SetTrainingsrhythmus(Guid id, SaveTrainingRhythmRequest request, CancellationToken ct) =>
        FromResult(await merkzettelService.SetRhythmAsync(CurrentUserId, id, request, ct));

    [HttpGet("{id:guid}/trainingsrhythmus")]
    public async Task<ActionResult<TrainingRhythmDto>> GetTrainingsrhythmus(Guid id, CancellationToken ct) =>
        FromResult(await merkzettelService.GetRhythmAsync(CurrentUserId, id, ct));

    /// <summary>"Keine festen Tage".</summary>
    [HttpDelete("{id:guid}/trainingsrhythmus")]
    public async Task<IActionResult> DeleteTrainingsrhythmus(Guid id, CancellationToken ct) =>
        FromResult(await merkzettelService.DeleteRhythmAsync(CurrentUserId, id, ct));
}
