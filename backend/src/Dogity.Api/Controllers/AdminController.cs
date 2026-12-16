using Dogity.Application.Abstractions;
using Dogity.Api.Hosting;
using Dogity.Application.Admin;
using Dogity.Application.Betrieb;
using Dogity.Application.Community;
using Dogity.Application.Notifications;
using Dogity.Application.Sports;
using Dogity.Infrastructure.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

[Authorize(Roles = Roles.Admin)]
[Route("api/admin")]
public class AdminController(IAdminService adminService, IAdminUsageService usageService, IClubService clubService, IVereinspaketService vereinspaket, IRegulationImportService importService, IClubRegistrationService registrations, IMailTestService mailTest, IPushTestService pushTest, IWartungshinweisService wartung, ILogger<AdminController> logger) : ApiControllerBase
{
    [HttpGet("clubs")]
    public async Task<ActionResult<IReadOnlyList<ClubDto>>> GetClubs(CancellationToken ct)
    {
        var result = await clubService.GetClubsAsync(ct);
        return FromResult(result);
    }

    [HttpGet("clubs/{id:guid}")]
    public async Task<ActionResult<ClubDetailDto>> GetClubDetail(Guid id, CancellationToken ct)
    {
        var result = await clubService.GetDetailAsync(id, ct);
        return FromResult(result);
    }

    /// <summary>Paketstand aller Vereine (Vereinspaket, Vorschau Vereinsleben) - nur eine Auskunft, es wird nichts gesperrt.</summary>
    [HttpGet("clubs/pakete")]
    [VorschauVereinsleben]
    public async Task<ActionResult<IReadOnlyList<VereinspaketDto>>> GetClubPakete(CancellationToken ct) =>
        FromResult(await vereinspaket.GetAllAsync(ct));

    [HttpPut("clubs/{id:guid}/paket")]
    [VorschauVereinsleben]
    public async Task<ActionResult<VereinspaketDto>> SetClubPaket(Guid id, SetVereinspaketRequest request, CancellationToken ct) =>
        FromResult(await vereinspaket.SetAsync(id, request, ct));

    [HttpPost("clubs")]
    public async Task<ActionResult<ClubDto>> CreateClub(CreateClubRequest request, CancellationToken ct)
    {
        var result = await clubService.CreateAsync(request, ct);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors });

        return CreatedAtAction(nameof(GetClubDetail), new { id = result.Value!.Id }, result.Value);
    }

    [HttpPost("clubs/{id:guid}/trainers")]
    public async Task<IActionResult> AssignClubTrainer(Guid id, AssignClubTrainerRequest request, CancellationToken ct)
    {
        var result = await clubService.AssignTrainerAsync(CurrentUserId, isAdmin: true, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("clubs/{id:guid}/trainers/{userId:guid}")]
    public async Task<IActionResult> RemoveClubTrainer(Guid id, Guid userId, CancellationToken ct)
    {
        var result = await clubService.RemoveTrainerAsync(CurrentUserId, isAdmin: true, id, userId, ct);
        return FromResult(result);
    }

    [HttpPost("clubs/{id:guid}/members")]
    public async Task<ActionResult<AddClubMemberResultDto>> AddClubMember(Guid id, AssignClubMemberRequest request, CancellationToken ct)
    {
        var result = await clubService.AddMemberAsync(CurrentUserId, isAdmin: true, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("clubs/{id:guid}/members/{userId:guid}")]
    public async Task<IActionResult> RemoveClubMember(Guid id, Guid userId, CancellationToken ct)
    {
        var result = await clubService.RemoveMemberAsync(id, userId, ct);
        return FromResult(result);
    }

    /// <summary>Vereinsanträge, über die noch niemand entschieden hat.</summary>
    [HttpGet("club-registrations")]
    public async Task<ActionResult<IReadOnlyList<ClubRegistrationDto>>> GetClubRegistrations(CancellationToken ct) =>
        FromResult(await registrations.GetPendingAsync(ct));

    /// <summary>
    /// Antrag freigeben: Der Verein entsteht, und der Antragsteller wird
    /// seine erste verwaltende Person.
    /// </summary>
    [HttpPost("club-registrations/{id:guid}/approve")]
    public async Task<IActionResult> ApproveClubRegistration(Guid id, CancellationToken ct) =>
        FromResult(await registrations.ApproveAsync(CurrentUserId, id, ct));

    [HttpPost("club-registrations/{id:guid}/reject")]
    public async Task<IActionResult> RejectClubRegistration(Guid id, DecideClubRegistrationRequest request, CancellationToken ct) =>
        FromResult(await registrations.RejectAsync(CurrentUserId, id, request, ct));

    [HttpGet("stats")]
    public async Task<ActionResult<AdminStatsDto>> GetStats(CancellationToken ct)
    {
        var result = await adminService.GetStatsAsync(ct);
        return FromResult(result);
    }

    /// <summary>Der gespeicherte Wartungshinweis, auch ausgeschaltet oder abgelaufen.</summary>
    [HttpGet("wartungshinweis")]
    public async Task<ActionResult<WartungshinweisAdminDto>> GetWartungshinweis(CancellationToken ct) =>
        FromResult(await wartung.GetGespeicherteAsync(ct));

    /// <summary>Setzt den Wartungshinweis (Text, Beginn, Ende, an/aus).</summary>
    [HttpPut("wartungshinweis")]
    public async Task<ActionResult<WartungshinweisAdminDto>> SetWartungshinweis(SetWartungshinweisRequest request, CancellationToken ct) =>
        FromResult(await wartung.SetzenAsync(request, ct));

    /// <summary>Schaltet den Wartungshinweis aus.</summary>
    [HttpDelete("wartungshinweis")]
    public async Task<IActionResult> DisableWartungshinweis(CancellationToken ct) =>
        FromResult(await wartung.AusschaltenAsync(ct));

    /// <summary>Wie und was genutzt wird - nur Zählungen aus vorhandenen Daten, keine Personen.</summary>
    [HttpGet("stats/usage")]
    public async Task<ActionResult<AdminUsageDto>> GetUsageStats(CancellationToken ct) =>
        FromResult(await usageService.GetAsync(ct));

    /// <summary>Zählung der Daten gelöschter Konten - ohne Ids, ohne Namen.</summary>
    [HttpGet("orphaned-data")]
    public async Task<ActionResult<OrphanedDataDto>> GetOrphanedData(CancellationToken ct) =>
        FromResult(await adminService.GetOrphanedDataAsync(CurrentUserId, ct));

    [HttpPost("orphaned-data/purge")]
    public async Task<ActionResult<OrphanedDataPurgeDto>> PurgeOrphanedData(CancellationToken ct)
    {
        var result = await adminService.PurgeOrphanedDataAsync(CurrentUserId, ct);
        // Nur die Anzahl ins Log - keine Konto-Ids.
        if (result.Succeeded)
            logger.LogInformation("Daten gelöschter Konten bereinigt: {Anzahl} Konten.", result.Value!.Konten);
        return FromResult(result);
    }

    [HttpGet("users")]
    public async Task<ActionResult<AdminUserPageDto>> GetUsers([FromQuery] int page = 1, [FromQuery] int pageSize = 50, [FromQuery] string? suche = null, CancellationToken ct = default)
    {
        var result = await adminService.GetUsersAsync(page, pageSize, suche, ct);
        return FromResult(result);
    }

    [HttpPost("users/{id:guid}/lock")]
    public async Task<IActionResult> LockUser(Guid id, CancellationToken ct)
    {
        var result = await adminService.LockUserAsync(id, CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpPost("users/{id:guid}/unlock")]
    public async Task<IActionResult> UnlockUser(Guid id, CancellationToken ct)
    {
        var result = await adminService.UnlockUserAsync(id, ct);
        return FromResult(result);
    }

    [HttpDelete("users/{id:guid}")]
    public async Task<IActionResult> DeleteUser(Guid id, CancellationToken ct)
    {
        var result = await adminService.DeleteUserAsync(id, CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpPost("users/{id:guid}/set-password")]
    public async Task<IActionResult> SetUserPassword(Guid id, SetUserPasswordRequest request, CancellationToken ct)
    {
        var result = await adminService.SetUserPasswordAsync(id, request.NewPassword, ct);
        return FromResult(result);
    }

    [HttpPut("regulations/{id:guid}/source")]
    public async Task<IActionResult> UpdateRegulationSource(Guid id, UpdateRegulationSourceRequest request, CancellationToken ct)
    {
        var result = await adminService.UpdateRegulationSourceAsync(id, request, ct);
        return FromResult(result);
    }

    [HttpPost("regulation-import/scan")]
    public async Task<ActionResult<IReadOnlyList<ParsedExerciseCandidate>>> ScanRegulationImport(CancellationToken ct)
    {
        var result = await importService.ScanAsync(ct);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors });

        return Ok(result.Value);
    }

    /// <summary>
    /// Testmail an eine beliebige Adresse, direkt statt über die Warteschlange:
    /// Die Antwort sagt, ob der Mailserver sie angenommen hat. Höchstens 20 am Tag.
    /// </summary>
    [HttpPost("testmail")]
    public async Task<ActionResult<TestmailErgebnisDto>> SendTestmail(TestmailRequest request, CancellationToken ct)
    {
        var result = await mailTest.SendeAsync(request.An, ct);
        // Ohne Empfänger - der steht im Log des Mailservers, hier genügt das Ergebnis.
        if (result.Succeeded && result.Value!.VersandEingerichtet && !result.Value.Versendet)
            logger.LogWarning("Testmail vom Mailserver nicht angenommen: {Fehler}", result.Value.Fehler);
        return FromResult(result);
    }

    /// <summary>
    /// Test-Push an die eigenen Geräte - über den normalen Weg einer
    /// Benachrichtigung (Glocke, Warteschlange, Versand im Hintergrund).
    /// Die Antwort sagt, an wie viele Geräte er geht.
    /// </summary>
    [HttpPost("testpush")]
    public async Task<ActionResult<TestpushErgebnisDto>> SendTestpush(CancellationToken ct) =>
        Ok(await pushTest.SendeAnMichAsync(CurrentUserId, ct));

    [HttpPost("regulation-import/apply")]
    public async Task<IActionResult> ApplyRegulationImport(ApplyRegulationImportRequest request, CancellationToken ct)
    {
        var result = await importService.ApplyAsync(request, ct);
        return FromResult(result);
    }
}
