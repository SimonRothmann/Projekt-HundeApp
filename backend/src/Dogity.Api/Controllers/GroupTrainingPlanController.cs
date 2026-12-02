using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Gruppenplan (Dogity 2.0 "Vereinsleben", hinter dem Vorschau-Schalter: ist er aus, antwortet der Endpunkt mit 404).
/// Die Rechte prüft der Dienst.
/// </summary>
[VorschauVereinsleben]
[Route("api/group-training/schedule/groups")]
public class GroupTrainingPlanController(IGroupTrainingPlanService service) : ApiControllerBase
{
    [HttpGet("{groupId:guid}/plan")]
    public async Task<ActionResult<GroupPlanDto>> Get(Guid groupId, CancellationToken ct) =>
        FromResult(await service.GetAsync(CurrentUserId, groupId, ct));
}
