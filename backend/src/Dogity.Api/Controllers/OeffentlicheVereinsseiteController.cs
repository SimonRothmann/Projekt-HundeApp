using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Dogity.Api.Controllers;

/// <summary>
/// Öffentliche Vereinsseite und Einbettung (OV1, Vorschau Vereinsleben: ist der Schalter aus, antworten alle Endpunkte
/// mit 404). Die Einstellungen darf nur die Verwaltung des Vereins; der öffentliche Abruf liefert ein schmales DTO ohne Namen.
/// </summary>
[VorschauVereinsleben]
public class OeffentlicheVereinsseiteController(IOeffentlicheVereinsseiteService service) : ApiControllerBase
{
    /// <summary>Ohne Anmeldung; 5 Minuten zwischenspeicherbar, die Seite selbst holt es serverseitig.</summary>
    [HttpGet("api/public/vereine/{slug}")]
    [AllowAnonymous]
    [EnableRateLimiting("invite")]
    public async Task<ActionResult<OeffentlicheVereinsseiteDto>> GetOeffentlich(string slug, CancellationToken ct)
    {
        var result = await service.GetOeffentlichAsync(slug, ct);
        if (result.Succeeded) Response.Headers.CacheControl = "public, max-age=300";
        return FromResult(result);
    }

    [HttpGet("api/clubs/{clubId:guid}/oeffentlich")]
    public async Task<ActionResult<OeffentlicheSeiteEinstellungenDto>> GetEinstellungen(Guid clubId, CancellationToken ct) =>
        FromResult(await service.GetEinstellungenAsync(CurrentUserId, clubId, ct));

    [HttpPut("api/clubs/{clubId:guid}/oeffentlich")]
    public async Task<ActionResult<OeffentlicheSeiteEinstellungenDto>> SetEinstellungen(Guid clubId, SetOeffentlicheSeiteRequest request, CancellationToken ct) =>
        FromResult(await service.SetEinstellungenAsync(CurrentUserId, clubId, request, ct));

    [HttpPut("api/clubs/{clubId:guid}/oeffentlich/gruppen/{id:guid}")]
    public async Task<IActionResult> SetGruppe(Guid clubId, Guid id, SetOeffentlichRequest request, CancellationToken ct) =>
        FromResult(await service.SetGruppeAsync(CurrentUserId, clubId, id, request.Oeffentlich, ct));

    [HttpPut("api/clubs/{clubId:guid}/oeffentlich/termine/{id:guid}")]
    public async Task<IActionResult> SetTermin(Guid clubId, Guid id, SetOeffentlichRequest request, CancellationToken ct) =>
        FromResult(await service.SetTerminAsync(CurrentUserId, clubId, id, request.Oeffentlich, ct));

    [HttpPut("api/clubs/{clubId:guid}/oeffentlich/pruefungen/{id:guid}")]
    public async Task<IActionResult> SetPruefung(Guid clubId, Guid id, SetOeffentlichRequest request, CancellationToken ct) =>
        FromResult(await service.SetPruefungAsync(CurrentUserId, clubId, id, request.Oeffentlich, ct));
}
