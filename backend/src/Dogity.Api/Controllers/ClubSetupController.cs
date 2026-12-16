using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>Checkliste "Verein einrichten" (Paket VE1, Vorschau Vereinsleben): ist der Schalter aus, antwortet sie mit 404.</summary>
[VorschauVereinsleben]
[Route("api/clubs/{clubId:guid}/einrichtung")]
public class ClubSetupController(IClubSetupService service) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<ClubSetupDto>> Get(Guid clubId, CancellationToken ct) =>
        FromResult(await service.GetAsync(CurrentUserId, clubId, ct));
}
