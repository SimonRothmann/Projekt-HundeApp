using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Dogity.Api.Controllers;

/// <summary>
/// Persönlicher Link einer Kursanmeldung (Dogity 2.0 "Vereinsleben", hinter dem Vorschau-Schalter: ist er aus,
/// antworten alle Endpunkte mit 404). Der Code ist ein Geheimnis wie der Vereins-Einladungslink und steht nie in einem Log.
/// </summary>
[VorschauVereinsleben]
[Route("api/group-registrations")]
public class KursEinladungenController(IKursEinladungService service) : ApiControllerBase
{
    /// <summary>Trainer:in: neuen Link für eine Anmeldung erzeugen (der alte wird ungültig).</summary>
    [HttpPost("{id:guid}/invite")]
    public async Task<ActionResult<KursEinladungDto>> Invite(Guid id, CancellationToken ct) =>
        FromResult(await service.InviteAsync(CurrentUserId, id, ct));

    /// <summary>Öffentlich: Verein, Gruppe und Rufname zum Code. Dieselbe Drosselung je IP wie bei der Vereinseinladung.</summary>
    [HttpGet("invites/{code}")]
    [AllowAnonymous]
    [EnableRateLimiting("invite")]
    public async Task<ActionResult<KursEinladungVorschauDto>> GetPreview(string code, CancellationToken ct) =>
        FromResult(await service.GetPreviewAsync(code, ct));

    /// <summary>Angemeldet: den Link annehmen und Mitglied der Gruppe werden.</summary>
    [HttpPost("invites/{code}/accept")]
    [EnableRateLimiting("invite")]
    public async Task<ActionResult<AcceptKursEinladungResultDto>> Accept(string code, AcceptKursEinladungRequest request, CancellationToken ct) =>
        FromResult(await service.AcceptAsync(CurrentUserId, code, request.JoinClub, ct));
}
