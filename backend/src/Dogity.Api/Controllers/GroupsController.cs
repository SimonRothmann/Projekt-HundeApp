using Dogity.Application.Community;
using Microsoft.AspNetCore.Mvc;

namespace Dogity.Api.Controllers;

[Route("api/groups")]
public class GroupsController(IGroupService groupService, IClubService clubService, ITrainerOpenCountsService openCounts) : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<GroupDto>>> GetMyGroups(CancellationToken ct)
    {
        var result = await groupService.GetMyGroupsAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpGet("my-trainer-status")]
    public async Task<ActionResult<object>> GetMyTrainerStatus(CancellationToken ct)
    {
        var isTrainer = await groupService.IsTrainerAsync(CurrentUserId, ct);
        // Auch ohne Trainer-Rolle gibt es Offenes: die Beitrittsanfragen der Mitgliederverwaltung.
        var managesMembers = await clubService.ManagesMembersAsync(CurrentUserId, ct);
        // Für den Reiter "Verein" (Vorschau Vereinsleben): Mitglied in mindestens einem Verein.
        var clubMember = await clubService.IsMemberAnywhereAsync(CurrentUserId, ct);
        return Ok(new { isTrainer, managesMembers, clubMember });
    }

    /// <summary>Zahlen für "Zu erledigen" auf der Trainer-Übersicht (siehe TrainerOpenCountsService).</summary>
    [HttpGet("open-counts")]
    public async Task<ActionResult<TrainerOpenCountsDto>> GetOpenCounts(CancellationToken ct)
    {
        var result = await openCounts.GetAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpGet("my-clubs")]
    public async Task<ActionResult<IReadOnlyList<ClubDto>>> GetMyClubs(CancellationToken ct)
    {
        var result = await clubService.GetMyClubsAsync(CurrentUserId, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<GroupDetailDto>> GetDetail(Guid id, CancellationToken ct)
    {
        var result = await groupService.GetDetailAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpPost]
    public async Task<ActionResult<GroupDto>> Create(CreateGroupRequest request, CancellationToken ct)
    {
        var result = await groupService.CreateAsync(CurrentUserId, request, ct);
        if (!result.Succeeded)
            return BadRequest(new { errors = result.Errors });

        return CreatedAtAction(nameof(GetDetail), new { id = result.Value!.Id }, result.Value);
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<GroupDto>> Update(Guid id, UpdateGroupRequest request, CancellationToken ct)
    {
        var result = await groupService.UpdateGroupAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var result = await groupService.DeleteGroupAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}/trainers")]
    public async Task<ActionResult<IReadOnlyList<GroupTrainerOptionDto>>> GetAssignableTrainers(Guid id, CancellationToken ct)
    {
        var result = await groupService.GetAssignableTrainersAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpPut("{id:guid}/trainer")]
    public async Task<IActionResult> AssignTrainer(Guid id, AssignGroupTrainerRequest request, CancellationToken ct)
    {
        var result = await groupService.AssignGroupTrainerAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/co-trainers")]
    public async Task<IActionResult> AddCoTrainer(Guid id, AddGroupTrainerRequest request, CancellationToken ct)
    {
        var result = await groupService.AddGroupTrainerAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/co-trainers/{trainerUserId:guid}")]
    public async Task<IActionResult> RemoveCoTrainer(Guid id, Guid trainerUserId, CancellationToken ct)
    {
        var result = await groupService.RemoveGroupTrainerAsync(CurrentUserId, id, trainerUserId, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/members")]
    public async Task<IActionResult> AddMember(Guid id, AddMemberRequest request, CancellationToken ct)
    {
        var result = await groupService.AddMemberAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/members/{memberId:guid}")]
    public async Task<IActionResult> RemoveMember(Guid id, Guid memberId, CancellationToken ct)
    {
        var result = await groupService.RemoveMemberAsync(CurrentUserId, id, memberId, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/co-trainer-invitation/accept")]
    public async Task<IActionResult> AcceptTrainerInvitation(Guid id, CancellationToken ct) =>
        FromResult(await groupService.RespondToTrainerInvitationAsync(CurrentUserId, id, accept: true, ct));

    [HttpPost("{id:guid}/co-trainer-invitation/decline")]
    public async Task<IActionResult> DeclineTrainerInvitation(Guid id, CancellationToken ct) =>
        FromResult(await groupService.RespondToTrainerInvitationAsync(CurrentUserId, id, accept: false, ct));

    [HttpGet("{id:guid}/members/{memberId:guid}/dogs")]
    public async Task<ActionResult<IReadOnlyList<MemberDogDto>>> GetMemberDogs(Guid id, Guid memberId, CancellationToken ct)
    {
        var result = await groupService.GetMemberDogsAsync(CurrentUserId, id, memberId, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/trainer-assignments")]
    public async Task<IActionResult> AssignTrainerToDog(Guid id, AssignTrainerRequest request, CancellationToken ct)
    {
        var result = await groupService.AssignTrainerToDogAsync(CurrentUserId, id, request, ct);
        return FromResult(result);
    }

    [HttpDelete("{id:guid}/trainer-assignments/{trainerUserId:guid}/{dogId:guid}")]
    public async Task<IActionResult> RemoveTrainerFromDog(Guid id, Guid trainerUserId, Guid dogId, CancellationToken ct)
    {
        var result = await groupService.RemoveTrainerFromDogAsync(CurrentUserId, id, trainerUserId, dogId, ct);
        return FromResult(result);
    }

    /// <summary>Eigene Gruppen und offene Einladungen - die Sicht des Mitglieds.</summary>
    [HttpGet("memberships")]
    public async Task<ActionResult<IReadOnlyList<MyGroupMembershipDto>>> GetMyMemberships(CancellationToken ct) =>
        FromResult(await groupService.GetMyMembershipsAsync(CurrentUserId, ct));

    [HttpPost("{id:guid}/invitation/accept")]
    public async Task<IActionResult> AcceptInvitation(Guid id, CancellationToken ct) =>
        FromResult(await groupService.RespondToInvitationAsync(CurrentUserId, id, accept: true, ct));

    [HttpPost("{id:guid}/invitation/decline")]
    public async Task<IActionResult> DeclineInvitation(Guid id, CancellationToken ct) =>
        FromResult(await groupService.RespondToInvitationAsync(CurrentUserId, id, accept: false, ct));

    /// <summary>Gruppe verlassen (oder eigene Anfrage zurückziehen).</summary>
    [HttpDelete("{id:guid}/membership")]
    public async Task<IActionResult> Leave(Guid id, CancellationToken ct) =>
        FromResult(await groupService.LeaveGroupAsync(CurrentUserId, id, ct));

    [HttpPost("{id:guid}/join-requests")]
    public async Task<IActionResult> RequestJoin(Guid id, CancellationToken ct)
    {
        var result = await groupService.RequestJoinGroupAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpGet("{id:guid}/join-requests")]
    public async Task<ActionResult<IReadOnlyList<GroupJoinRequestDto>>> GetJoinRequests(Guid id, CancellationToken ct)
    {
        var result = await groupService.GetGroupJoinRequestsAsync(CurrentUserId, id, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/join-requests/{memberId:guid}/approve")]
    public async Task<IActionResult> ApproveJoinRequest(Guid id, Guid memberId, CancellationToken ct)
    {
        var result = await groupService.DecideGroupJoinRequestAsync(CurrentUserId, id, memberId, approve: true, ct);
        return FromResult(result);
    }

    [HttpPost("{id:guid}/join-requests/{memberId:guid}/reject")]
    public async Task<IActionResult> RejectJoinRequest(Guid id, Guid memberId, CancellationToken ct)
    {
        var result = await groupService.DecideGroupJoinRequestAsync(CurrentUserId, id, memberId, approve: false, ct);
        return FromResult(result);
    }
}
