using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Mitteilungen an Verein oder Gruppe (Dogity 2.0 "Vereinsleben", hinter dem Vorschau-Schalter: ist er aus,
/// antworten alle Endpunkte mit 404). Die Rechte prüft der Dienst; wer sie nicht hat, bekommt 404.
/// </summary>
[VorschauVereinsleben]
[Route("api/clubs/{clubId:guid}/announcements")]
public class ClubAnnouncementsController(IClubAnnouncementService service) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ClubAnnouncementDto>>> GetAll(Guid clubId, CancellationToken ct) =>
        FromResult(await service.GetAsync(CurrentUserId, clubId, ct));

    [HttpGet("targets")]
    public async Task<ActionResult<AnnouncementTargetsDto>> GetTargets(Guid clubId, CancellationToken ct) =>
        FromResult(await service.GetTargetsAsync(CurrentUserId, clubId, ct));

    [HttpPost]
    public async Task<ActionResult<ClubAnnouncementDto>> Create(Guid clubId, SaveClubAnnouncementRequest request, CancellationToken ct) =>
        FromResult(await service.CreateAsync(CurrentUserId, clubId, request, ct));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid clubId, Guid id, CancellationToken ct) =>
        FromResult(await service.DeleteAsync(CurrentUserId, clubId, id, ct));
}
