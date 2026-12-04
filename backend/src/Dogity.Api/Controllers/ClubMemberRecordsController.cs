using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

/// <summary>
/// Die Vereinsliste mit Stammdaten (Paket VL8, Vorschau Vereinsleben): Konten und Personen ohne Konto in einer Liste.
/// Die Rechte prüft der Dienst (Mitgliederverwaltung und Verwaltung schreiben, mit dem Vorstand lesen); wer sie nicht
/// hat, bekommt 404 - wie bei ausgeschaltetem Schalter.
/// </summary>
[VorschauVereinsleben]
[Route("api/clubs/{clubId:guid}/member-list")]
public class ClubMemberRecordsController(IClubMemberRecordService service) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ClubMemberListItemDto>>> GetList(Guid clubId, [FromQuery] int? year, CancellationToken ct) =>
        FromResult(await service.GetListAsync(CurrentUserId, clubId, year, ct));

    /// <summary>Legt eine Person ohne Konto an.</summary>
    [HttpPost]
    public async Task<ActionResult<ClubMemberListItemDto>> Create(Guid clubId, SaveClubMemberRecordRequest request, CancellationToken ct) =>
        FromResult(await service.CreateAsync(CurrentUserId, clubId, request, ct));

    [HttpPut("records/{recordId:guid}")]
    public async Task<ActionResult<ClubMemberListItemDto>> UpdateRecord(Guid clubId, Guid recordId, SaveClubMemberRecordRequest request, CancellationToken ct) =>
        FromResult(await service.UpdateRecordAsync(CurrentUserId, clubId, recordId, request, ct));

    /// <summary>Stammdaten eines Konto-Mitglieds setzen; der Datensatz wird bei Bedarf angelegt.</summary>
    [HttpPut("accounts/{userId:guid}")]
    public async Task<ActionResult<ClubMemberListItemDto>> SetAccount(Guid clubId, Guid userId, SaveClubMemberRecordRequest request, CancellationToken ct) =>
        FromResult(await service.SetAccountAsync(CurrentUserId, clubId, userId, request, ct));

    /// <summary>Löscht eine Person ohne Konto endgültig.</summary>
    [HttpDelete("records/{recordId:guid}")]
    public async Task<ActionResult> DeleteRecord(Guid clubId, Guid recordId, CancellationToken ct) =>
        FromResult(await service.DeleteRecordAsync(CurrentUserId, clubId, recordId, ct));

    /// <summary>"Nutzt jetzt Dogity": ordnet die Person ohne Konto einem Konto-Mitglied zu (409, wenn es dafür schon Stammdaten gibt).</summary>
    [HttpPost("records/{recordId:guid}/link")]
    public async Task<ActionResult> Link(Guid clubId, Guid recordId, LinkClubMemberRecordRequest request, CancellationToken ct) =>
        FromResult(await service.LinkAsync(CurrentUserId, clubId, recordId, request, ct));

    /// <summary>Beitrag des Jahres als bezahlt vermerken (Angehörige: beim Hauptmitglied).</summary>
    [HttpPut("records/{recordId:guid}/fees/{year:int}")]
    public async Task<ActionResult<ClubMemberListItemDto>> SetFeePaid(Guid clubId, Guid recordId, int year, CancellationToken ct) =>
        FromResult(await service.SetFeePaidAsync(CurrentUserId, clubId, recordId, year, ct));

    /// <summary>Wie oben für ein Konto-Mitglied; der Datensatz wird bei Bedarf angelegt.</summary>
    [HttpPut("accounts/{userId:guid}/fees/{year:int}")]
    public async Task<ActionResult<ClubMemberListItemDto>> SetAccountFeePaid(Guid clubId, Guid userId, int year, CancellationToken ct) =>
        FromResult(await service.SetAccountFeePaidAsync(CurrentUserId, clubId, userId, year, ct));

    /// <summary>Den Vermerk "bezahlt" zurücknehmen.</summary>
    [HttpDelete("records/{recordId:guid}/fees/{year:int}")]
    public async Task<ActionResult<ClubMemberListItemDto>> RemoveFee(Guid clubId, Guid recordId, int year, CancellationToken ct) =>
        FromResult(await service.RemoveFeeAsync(CurrentUserId, clubId, recordId, year, ct));

    /// <summary>Zeilen einer CSV-Datei übernehmen; mit <c>dryRun</c> nur die Vorschau.</summary>
    [HttpPost("import")]
    public async Task<ActionResult<ImportClubMembersResultDto>> Import(Guid clubId, ImportClubMembersRequest request, CancellationToken ct) =>
        FromResult(await service.ImportAsync(CurrentUserId, clubId, request, ct));
}
