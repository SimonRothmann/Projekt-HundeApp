using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Dogs;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

/// <summary>
/// Use Cases für die Trainer-Übersicht (siehe FEATURE_MODULE.md "Community":
/// Gruppen, Trainer). Ein Trainer legt Gruppen an, verwaltet Mitglieder und
/// kann sich per <see cref="TrainerAssignment"/> als Trainer für den Hund
/// eines Mitglieds eintragen - das gewährt anschließend Zugriff auf
/// Training/Ziele dieses Hundes (siehe <see cref="DogAccessQueries"/>).
/// </summary>
public class GroupService(IApplicationDbContext db, IUserLookupService userLookup, ITrainerRoleService trainerRoles, INotificationService notifications, Vorschau vorschau, TimeProvider timeProvider) : IGroupService
{
    public async Task<Result<IReadOnlyList<GroupDto>>> GetMyGroupsAsync(Guid trainerId, CancellationToken ct = default)
    {
        // Sichtbar sind die Gruppen, in denen man Trainer:in ist: die eigenen,
        // die mit-betreuten und alle Gruppen der Vereine, in denen man
        // Ausbildungswart:in oder Verwaltung ist - so können diese die Gruppen
        // des Vereins sehen, bearbeiten und einer/m Trainer:in zuweisen. Wer im
        // Verein nur Training hat, sieht allein die eigenen.
        var rows = await db.Groups
            .Where(g => db.GruppenIdsDerTrainerin(trainerId).Contains(g.Id))
            .Select(g => new
            {
                g.Id,
                g.Name,
                g.Description,
                g.TrainerId,
                g.ClubId,
                g.MaxAgeWeeks,
                ClubName = db.Clubs.Where(c => c.Id == g.ClubId).Select(c => c.Name).FirstOrDefault(),
                MemberCount = g.Members.Count(m => m.Status == GroupMemberStatus.Active)
            })
            .AsNoTracking()
            .ToListAsync(ct);

        var trainerLookup = await userLookup.FindByIdsAsync(rows.Select(r => r.TrainerId).Distinct().ToList(), ct);
        var groups = rows
            .Select(r => new GroupDto(r.Id, r.Name, r.Description, r.TrainerId, r.ClubId, r.MemberCount, TrainerDisplayName(trainerLookup, r.TrainerId), MaxAgeWeeks: r.MaxAgeWeeks, ClubName: r.ClubName))
            .ToList();

        return Result<IReadOnlyList<GroupDto>>.Success(groups);
    }

    private static string? TrainerDisplayName(IReadOnlyDictionary<Guid, UserLookupResult> lookup, Guid trainerId) =>
        lookup.TryGetValue(trainerId, out var info) ? $"{info.FirstName} {info.LastName}".Trim() : null;

    private static GroupTrainerDto ToTrainerDto(IReadOnlyDictionary<Guid, UserLookupResult> lookup, Guid userId, bool isLead, bool mitEmail) =>
        lookup.TryGetValue(userId, out var info)
            ? new GroupTrainerDto(userId, mitEmail ? info.Email : "", info.FirstName, info.LastName, isLead)
            : new GroupTrainerDto(userId, "(unbekannt)", "", "", isLead);

    /// <summary>
    /// "Trainer-Sein" ist bewusst rein datengetrieben (siehe TODO.md
    /// "Rollenswitch"): wer eine Gruppe leitet, eine Gruppe mit-betreut oder
    /// als Trainer:in einem Verein zugewiesen ist, bekommt die
    /// Trainer-Perspektive im Frontend.
    ///
    /// Dieselbe Abfrage bestimmt auch die Identity-Rolle TRAINER
    /// (siehe <see cref="ITrainerRoleService"/>) - deshalb steht sie an einer
    /// gemeinsamen Stelle und nicht zweimal hier.
    /// </summary>
    public Task<bool> IsTrainerAsync(Guid userId, CancellationToken ct = default) =>
        db.IsAnyTrainerAsync(userId, ct);

    public async Task<Result<GroupDetailDto>> GetDetailAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var group = await GetAccessibleGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result<GroupDetailDto>.NotFound("Gruppe nicht gefunden.");

        // Offene Einladungen, die anderen Mitglieder und E-Mail-Adressen sieht nur, wer die Gruppe verwaltet
        // (docs/BERECHTIGUNGEN.md, "Wer sieht was").
        var verwaltet = await GetManageableGroupAsync(userId, groupId, ct) is not null;
        List<GroupMember> invited = !verwaltet
            ? []
            : await db.GroupMembers
                .Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Invited)
                .AsNoTracking()
                .ToListAsync(ct);
        List<GroupTrainer> invitedTrainers = !verwaltet
            ? []
            : await db.GroupTrainers
                .IgnoreQueryFilters()
                .Where(t => t.GroupId == groupId && t.DeletedAt == null && t.Status == GroupTrainerStatus.Invited)
                .AsNoTracking()
                .ToListAsync(ct);

        var coTrainerIds = group.Trainers.Select(t => t.UserId).ToList();
        var lookupIds = group.Members.Select(m => m.UserId)
            .Concat(invited.Select(m => m.UserId))
            .Concat(invitedTrainers.Select(t => t.UserId))
            .Append(group.TrainerId)
            .Concat(coTrainerIds)
            .ToList();
        var memberLookup = await userLookup.FindByIdsAsync(lookupIds, ct);
        GroupMemberDto ToMemberDto(GroupMember m) =>
            memberLookup.TryGetValue(m.UserId, out var info)
                ? new GroupMemberDto(m.UserId, info.Email, info.FirstName, info.LastName, m.Role, m.JoinedAt)
                : new GroupMemberDto(m.UserId, "(unbekannt)", "", "", m.Role, m.JoinedAt);
        var members = group.Members.Where(m => verwaltet || m.UserId == userId).Select(ToMemberDto).ToList();

        // Vor der Zusage nur die eingegebene Adresse - der Name gehört der
        // eingeladenen Person, bis sie annimmt. Vorher ließ sich über eine
        // selbst angelegte Gruppe zu jeder Adresse der Name erfragen.
        string EingeladeneAdresse(Guid id, string? eingegeben) =>
            eingegeben ?? (memberLookup.TryGetValue(id, out var info) ? info.Email : "(unbekannt)");

        // Hauptverantwortliche:r zuerst, danach die weiteren Trainer:innen
        // alphabetisch - die Liste steht so in der Oberfläche.
        var trainers = new List<GroupTrainerDto> { ToTrainerDto(memberLookup, group.TrainerId, isLead: true, mitEmail: verwaltet) };
        trainers.AddRange(coTrainerIds
            .Where(id => id != group.TrainerId)
            .Select(id => ToTrainerDto(memberLookup, id, isLead: false, mitEmail: verwaltet))
            .OrderBy(t => t.FirstName)
            .ThenBy(t => t.LastName));
        trainers.AddRange(invitedTrainers.Select(t =>
            new GroupTrainerDto(t.UserId, EingeladeneAdresse(t.UserId, t.InvitedEmail), "", "", IsLead: false, IsInvited: true)));

        var dto = new GroupDetailDto(
            new GroupDto(group.Id, group.Name, group.Description, group.TrainerId, group.ClubId, group.Members.Count, TrainerDisplayName(memberLookup, group.TrainerId), MaxAgeWeeks: group.MaxAgeWeeks),
            members,
            trainers,
            invited.Select(m => new GroupMemberDto(m.UserId, EingeladeneAdresse(m.UserId, m.InvitedEmail), "", "", m.Role, m.JoinedAt)).ToList());
        return Result<GroupDetailDto>.Success(dto);
    }

    public async Task<Result<GroupDto>> CreateAsync(Guid trainerId, CreateGroupRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return Result<GroupDto>.Failure("Name ist erforderlich.");

        if (request.ClubId is { } clubId)
        {
            var isClubTrainer = await db.IsClubTrainerAsync(trainerId, clubId, ct);
            if (!isClubTrainer)
                return Result<GroupDto>.Failure("Du bist für diesen Verein nicht als Trainer eingetragen.");
        }

        var group = new Group
        {
            TrainerId = trainerId,
            Name = request.Name.Trim(),
            Description = request.Description,
            ClubId = request.ClubId
        };
        db.Groups.Add(group);
        await db.SaveChangesAsync(ct);
        await trainerRoles.SyncAsync(trainerId, ct);

        return Result<GroupDto>.Success(new GroupDto(group.Id, group.Name, group.Description, group.TrainerId, group.ClubId, 0));
    }

    public async Task<Result<GroupDto>> UpdateGroupAsync(Guid userId, Guid groupId, UpdateGroupRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
            return Result<GroupDto>.Failure("Name ist erforderlich.");
        var (min, max) = (GroupRegistrationRules.MinHoechstalterWochen, GroupRegistrationRules.MaxHoechstalterWochen);
        if (request.MaxAgeWeeks < min || request.MaxAgeWeeks > max)
            return Result<GroupDto>.Failure($"Das Höchstalter muss zwischen {min} und {max} Wochen liegen.");

        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result<GroupDto>.NotFound("Gruppe nicht gefunden.");

        group.Name = request.Name.Trim();
        group.Description = Texte.NullIfBlank(request.Description);
        group.MaxAgeWeeks = request.MaxAgeWeeks;
        await db.SaveChangesAsync(ct);

        var memberCount = await db.GroupMembers.CountAsync(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Active, ct);
        var trainerLookup = await userLookup.FindByIdsAsync(new[] { group.TrainerId }, ct);
        return Result<GroupDto>.Success(new GroupDto(group.Id, group.Name, group.Description, group.TrainerId, group.ClubId, memberCount, TrainerDisplayName(trainerLookup, group.TrainerId), MaxAgeWeeks: group.MaxAgeWeeks));
    }

    /// <summary>
    /// Gruppe auflösen. Bis hierher ließ sich eine Gruppe nur ANLEGEN - eine
    /// versehentlich erstellte blieb dem Verein für immer erhalten, samt
    /// "Beitreten"-Knopf für alle Mitglieder.
    ///
    /// Mitgliedschaften und Mit-Betreuungen werden mit gelöst. Die
    /// Trainingsdaten der Hunde bleiben unangetastet - sie hängen am Hund,
    /// nicht an der Gruppe. Bestehende Betreuungen einzelner Hunde
    /// (TrainerAssignment) bleiben ebenfalls: Sie überdauern einen
    /// Gruppenwechsel bewusst und lassen sich einzeln beenden.
    /// </summary>
    public async Task<Result> DeleteGroupAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        var plannedSessions = await db.GroupTrainingSessions
            .CountAsync(s => s.GroupId == groupId && s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt > DateTimeOffset.UtcNow, ct);
        if (plannedSessions > 0)
            return Result.Failure($"Für diese Gruppe stehen noch {plannedSessions} Termine im Kalender. Bitte zuerst absagen oder löschen.");

        var now = DateTimeOffset.UtcNow;
        var members = await db.GroupMembers.Where(m => m.GroupId == groupId).ToListAsync(ct);
        foreach (var m in members) m.DeletedAt = now;

        var coTrainers = await db.GroupTrainers.Where(t => t.GroupId == groupId).ToListAsync(ct);
        foreach (var t in coTrainers) t.DeletedAt = now;

        // Die Anmeldungen gehören der Gruppe und gehen mit ihr - endgültig, es
        // sind Daten von Menschen ohne Konto (siehe GroupRegistrationErasure).
        await GroupRegistrationErasure.EntfernenFuerGruppenAsync(db, [groupId], ct);

        group.DeletedAt = now;
        await db.SaveChangesAsync(ct);

        // Wer nur diese eine Gruppe geleitet hat, ist jetzt nirgends mehr
        // Trainer:in und verliert das Kennzeichen.
        await trainerRoles.SyncAsync(coTrainers.Select(t => t.UserId).Append(group.TrainerId), ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<GroupTrainerOptionDto>>> GetAssignableTrainersAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result<IReadOnlyList<GroupTrainerOptionDto>>.NotFound("Gruppe nicht gefunden.");

        // Ohne Verein gibt es keinen Trainer-Pool - nur der/die aktuelle Trainer:in.
        if (group.ClubId is not { } clubId)
            return Result<IReadOnlyList<GroupTrainerOptionDto>>.Success(Array.Empty<GroupTrainerOptionDto>());

        var trainerIds = await db.ClubTrainers
            .Where(t => t.ClubId == clubId)
            .MitRolle(ClubRollen.Trainer)
            .Select(t => t.UserId)
            .ToListAsync(ct);

        // Die Adresse sehen nur, die auch die Mitgliederliste lesen: Für die Auswahl
        // (etwa der Ausbildungswart:in) genügt der Name.
        var mitEmail = await db.CanManageMembersAsync(userId, clubId, ct);
        var lookup = await userLookup.FindByIdsAsync(trainerIds, ct);
        var dtos = trainerIds
            .Select(id => lookup.TryGetValue(id, out var info)
                ? new GroupTrainerOptionDto(id, info.FirstName, info.LastName, mitEmail ? info.Email : null)
                : new GroupTrainerOptionDto(id, "", "", mitEmail ? "(unbekannt)" : null))
            .OrderBy(t => t.FirstName)
            .ThenBy(t => t.LastName)
            .ToList();

        return Result<IReadOnlyList<GroupTrainerOptionDto>>.Success(dtos);
    }

    public async Task<Result> AssignGroupTrainerAsync(Guid userId, Guid groupId, AssignGroupTrainerRequest request, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        if (group.ClubId is not { } clubId)
            return Result.Failure("Nur Vereinsgruppen können einer/m anderen Trainer:in zugewiesen werden.");

        var isClubTrainer = await db.IsClubTrainerAsync(request.TrainerId, clubId, ct);
        if (!isClubTrainer)
            return Result.Failure("Die/der gewählte Trainer:in gehört nicht zu diesem Verein.");

        var previousTrainerId = group.TrainerId;
        group.TrainerId = request.TrainerId;
        await db.SaveChangesAsync(ct);
        await BeendeBetreuungenInGruppeAsync(groupId, previousTrainerId, ct);
        // Beide Seiten abgleichen: die/der bisherige Hauptverantwortliche kann
        // dadurch das Trainer-Kennzeichen verlieren, die/der neue es bekommen.
        await trainerRoles.SyncAsync([previousTrainerId, request.TrainerId], ct);
        return Result.Success();
    }

    public async Task<Result> AddGroupTrainerAsync(Guid userId, Guid groupId, AddGroupTrainerRequest request, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        if (string.IsNullOrWhiteSpace(request.Email))
            return Result.Failure("E-Mail-Adresse ist erforderlich.");

        var user = await userLookup.FindByEmailAsync(request.Email.Trim(), userId, ct);
        if (user is null)
            return Result.Failure("Kein Benutzer mit dieser E-Mail-Adresse gefunden.");

        if (user.UserId == group.TrainerId)
            return Result.Failure("Diese Person ist bereits hauptverantwortlich für diese Gruppe.");

        // Auch weichgelöschte und eingeladene Zeilen ansehen: sonst scheitert
        // das erneute Einladen am Unique-Index.
        var existing = await db.GroupTrainers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.GroupId == groupId && t.UserId == user.UserId, ct);

        if (existing is { DeletedAt: null })
            return Result.Failure(existing.Status == GroupTrainerStatus.Invited
                ? "Diese Person ist bereits als Trainer:in eingeladen."
                : "Diese Person ist bereits Trainer:in dieser Gruppe.");

        // Eine Einladung, keine Eintragung (siehe GroupTrainerStatus.Invited):
        // Trainer:in wird, wer annimmt - auch wer es früher schon einmal war.
        var eingegeben = request.Email.Trim();
        if (existing is not null)
        {
            existing.DeletedAt = null;
            existing.Status = GroupTrainerStatus.Invited;
            existing.InvitedEmail = eingegeben;
            existing.UpdatedAt = DateTimeOffset.UtcNow;
        }
        else
        {
            db.GroupTrainers.Add(new GroupTrainer
            {
                GroupId = groupId,
                UserId = user.UserId,
                Status = GroupTrainerStatus.Invited,
                InvitedEmail = eingegeben,
            });
        }

        await db.SaveChangesAsync(ct);
        var einladende = TrainerDisplayName(await userLookup.FindByIdsAsync([userId], ct), userId);
        await notifications.CreateAsync(
            user.UserId,
            einladende is null
                ? Meldung.Von("Eine Trainer:in lädt dich ein, Trainer:in der Gruppe \"{gruppe}\" zu werden.", ("gruppe", group.Name))
                : Meldung.Von("{name} lädt dich ein, Trainer:in der Gruppe \"{gruppe}\" zu werden.", ("name", einladende), ("gruppe", group.Name)),
            "/clubs",
            ct,
            wichtig: true);
        return Result.Success();
    }

    public async Task<Result> RespondToTrainerInvitationAsync(Guid userId, Guid groupId, bool accept, CancellationToken ct = default)
    {
        // IgnoreQueryFilters nimmt auch den Filter der Gruppe weg - deshalb
        // "nicht gelöscht" hier ausdrücklich für beide.
        var row = await db.GroupTrainers
            .IgnoreQueryFilters()
            .Where(t => t.Group!.DeletedAt == null)
            .FirstOrDefaultAsync(t => t.GroupId == groupId && t.UserId == userId
                && t.DeletedAt == null && t.Status == GroupTrainerStatus.Invited, ct);
        if (row is null)
            return Result.NotFound("Einladung nicht gefunden.");

        if (accept)
        {
            row.Status = GroupTrainerStatus.Active;
            row.UpdatedAt = DateTimeOffset.UtcNow;
        }
        else
        {
            row.DeletedAt = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync(ct);
        if (accept)
            await trainerRoles.SyncAsync(userId, ct);
        return Result.Success();
    }

    public async Task<Result> RemoveGroupTrainerAsync(Guid userId, Guid groupId, Guid trainerUserId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        if (trainerUserId == group.TrainerId)
            return Result.Failure("Die/der Hauptverantwortliche kann nicht entfernt werden - erst eine andere Person zuweisen.");

        // Einschließlich offener Einladungen - sie lassen sich so zurückziehen.
        var entry = await db.GroupTrainers
            .IgnoreQueryFilters()
            .FirstOrDefaultAsync(t => t.GroupId == groupId && t.UserId == trainerUserId && t.DeletedAt == null, ct);
        if (entry is null)
            return Result.NotFound("Trainer-Zuordnung nicht gefunden.");

        entry.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        await BeendeBetreuungenInGruppeAsync(groupId, trainerUserId, ct);
        await trainerRoles.SyncAsync(trainerUserId, ct);
        return Result.Success();
    }

    /// <summary>
    /// Die Betreuungen, die diese Person bei Mitgliedern der Gruppe hält, enden mit ihrer Aufgabe dort - außer sie
    /// bestehen über eine Gruppe weiter. Läuft NACH dem Speichern, damit die Abfrage den neuen Stand liest.
    /// </summary>
    private async Task BeendeBetreuungenInGruppeAsync(Guid groupId, Guid trainerId, CancellationToken ct)
    {
        var mitglieder = db.GroupMembers
            .Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Active)
            .Select(m => m.UserId);
        var betreuungen = await db.TrainerAssignments
            .Where(a => a.TrainerId == trainerId && mitglieder.Contains(a.MemberId))
            .OhneGemeinsameGruppe(db)
            .ToListAsync(ct);
        foreach (var b in betreuungen) b.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
    }

    public async Task<Result> AddMemberAsync(Guid trainerId, Guid groupId, AddMemberRequest request, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(trainerId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        var user = await userLookup.FindByEmailAsync(request.Email, trainerId, ct);
        if (user is null)
            return Result.Failure("Kein Benutzer mit dieser E-Mail-Adresse gefunden.");

        // Der Kern (Einladung statt Aufnahme, Wiederbelebung entfernter Zeilen,
        // "hat selbst schon angefragt") steht in GroupInvitations - dieselbe
        // Regel gilt, wenn ein Vereinsbeitritt mit Gruppe freigegeben wird.
        var outcome = await GroupInvitations.PrepareAsync(db, groupId, user.UserId, request.Email.Trim(), ct);
        switch (outcome)
        {
            case GroupInvitationOutcome.AlreadyMember:
                return Result.Failure("Dieser Benutzer ist bereits Mitglied der Gruppe.");
            case GroupInvitationOutcome.AlreadyInvited:
                return Result.Failure("Diese Person ist bereits eingeladen.");
        }

        await db.SaveChangesAsync(ct);
        if (outcome == GroupInvitationOutcome.JoinedDirectly)
            return Result.Success();

        var einladende = await userLookup.FindByIdsAsync([trainerId], ct);
        var name = TrainerDisplayName(einladende, trainerId);
        await notifications.CreateAsync(
            user.UserId,
            name is null
                ? Meldung.Von("Eine Trainer:in lädt dich in die Gruppe \"{gruppe}\" ein.", ("gruppe", group.Name))
                : Meldung.Von("{name} lädt dich in die Gruppe \"{gruppe}\" ein.", ("name", name), ("gruppe", group.Name)),
            "/clubs",
            ct,
            wichtig: true);
        return Result.Success();
    }

    public async Task<Result> RemoveMemberAsync(Guid trainerId, Guid groupId, Guid memberId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(trainerId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        var member = await db.GroupMembers.FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == memberId, ct);
        if (member is null)
            return Result.NotFound("Mitglied nicht gefunden.");

        member.DeletedAt = DateTimeOffset.UtcNow;
        await EndSupervisionsViaGroupAsync(group, memberId, ct);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<IReadOnlyList<(Guid GroupId, string GroupName, string? ClubName)>> GetMyOpenInvitationsAsync(Guid userId, CancellationToken ct = default)
    {
        // Die Startseite fragt das bei jedem Öffnen: nur die drei Felder der Karte,
        // ohne Trainer-Einladungen und ohne Namensabfrage wie in GetMyMembershipsAsync.
        var rows = await db.GroupMembers
            .Where(m => m.UserId == userId && m.Status == GroupMemberStatus.Invited)
            .Select(m => new
            {
                m.GroupId,
                GroupName = m.Group!.Name,
                ClubName = db.Clubs.Where(c => c.Id == m.Group.ClubId).Select(c => c.Name).FirstOrDefault(),
            })
            .AsNoTracking()
            .ToListAsync(ct);
        return rows.Select(r => (r.GroupId, r.GroupName, r.ClubName)).ToList();
    }

    public async Task<Result<IReadOnlyList<MyGroupMembershipDto>>> GetMyMembershipsAsync(Guid userId, CancellationToken ct = default)
    {
        var rows = await db.GroupMembers
            .Where(m => m.UserId == userId
                && (m.Status == GroupMemberStatus.Active || m.Status == GroupMemberStatus.Invited))
            .Select(m => new
            {
                m.GroupId,
                m.Status,
                m.JoinedAt,
                GroupName = m.Group!.Name,
                m.Group.TrainerId,
                ClubName = db.Clubs.Where(c => c.Id == m.Group.ClubId).Select(c => c.Name).FirstOrDefault(),
                m.Group.ClubId,
            })
            .AsNoTracking()
            .ToListAsync(ct);

        // Einladungen als Trainer:in - angenommen werden sie hier wie die als
        // Mitglied (siehe GroupTrainerStatus.Invited).
        var trainerEinladungen = await db.GroupTrainers
            .IgnoreQueryFilters()
            .Where(t => t.UserId == userId && t.DeletedAt == null && t.Status == GroupTrainerStatus.Invited
                && t.Group!.DeletedAt == null)
            .Select(t => new
            {
                t.GroupId,
                GroupName = t.Group!.Name,
                t.Group.TrainerId,
                ClubName = db.Clubs.Where(c => c.Id == t.Group.ClubId).Select(c => c.Name).FirstOrDefault(),
                Since = t.UpdatedAt ?? t.CreatedAt,
            })
            .AsNoTracking()
            .ToListAsync(ct);

        var lookup = await userLookup.FindByIdsAsync(
            rows.Select(r => r.TrainerId).Concat(trainerEinladungen.Select(r => r.TrainerId)).Distinct().ToList(), ct);
        var dtos = rows
            .Select(r => new MyGroupMembershipDto(
                r.GroupId, r.GroupName, r.ClubName, TrainerDisplayName(lookup, r.TrainerId),
                r.Status == GroupMemberStatus.Invited, r.JoinedAt, ClubId: r.ClubId))
            .Concat(trainerEinladungen.Select(r => new MyGroupMembershipDto(
                r.GroupId, r.GroupName, r.ClubName, TrainerDisplayName(lookup, r.TrainerId),
                IsInvitation: true, r.Since, AsTrainer: true)))
            // Einladungen zuerst - auf sie wartet jemand.
            .OrderByDescending(d => d.IsInvitation)
            .ThenBy(d => d.GroupName)
            .ToList();

        return Result<IReadOnlyList<MyGroupMembershipDto>>.Success(dtos);
    }

    public async Task<Result> RespondToInvitationAsync(Guid userId, Guid groupId, bool accept, CancellationToken ct = default)
    {
        var row = await db.GroupMembers.FirstOrDefaultAsync(
            m => m.GroupId == groupId && m.UserId == userId && m.Status == GroupMemberStatus.Invited, ct);
        if (row is null)
            return Result.NotFound("Einladung nicht gefunden.");

        if (accept)
        {
            row.Status = GroupMemberStatus.Active;
            row.JoinedAt = DateTimeOffset.UtcNow;
        }
        else
        {
            row.DeletedAt = DateTimeOffset.UtcNow;
        }

        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    /// <summary>
    /// Die Gruppe verlassen - oder eine eigene, noch offene Anfrage
    /// zurückziehen. Mit der Mitgliedschaft enden auch die Betreuungen, die an
    /// ihr hingen: Die Einwilligung in den Blick der Trainer:in ins Tagebuch
    /// muss sich so leicht zurücknehmen lassen, wie sie gegeben wurde.
    /// </summary>
    public async Task<Result> LeaveGroupAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.Groups.FirstOrDefaultAsync(g => g.Id == groupId, ct);
        var row = group is null
            ? null
            : await db.GroupMembers.FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == userId, ct);
        if (group is null || row is null)
            return Result.NotFound("Mitgliedschaft nicht gefunden.");

        row.DeletedAt = DateTimeOffset.UtcNow;
        await EndSupervisionsViaGroupAsync(group, userId, ct);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    /// <summary>
    /// Beendet die Betreuungen der Hunde eines Mitglieds durch die
    /// Trainer:innen dieser Gruppe und durch Personen ihres Vereins, sobald das
    /// Mitglied die Gruppe verlässt oder entfernt wird.
    ///
    /// Vorher blieben sie stehen: Wer aus der Gruppe genommen wurde, hatte die
    /// Trainer:in weiter im Tagebuch - ohne jeden Weg, das zu ändern. Betreut
    /// dieselbe Person das Mitglied über eine andere Gruppe weiter, bleibt die
    /// Betreuung bestehen; sie hängt nicht an einer bestimmten Gruppe.
    ///
    /// Speichert nicht selbst - der Aufrufer speichert zusammen mit der
    /// Mitgliedschaft, damit beides nur gemeinsam gilt.
    /// </summary>
    private async Task EndSupervisionsViaGroupAsync(Group group, Guid memberId, CancellationToken ct)
    {
        // Wer die Gruppe betreut, und - gehört sie zu einem Verein - alle, die
        // zum Verein gehören: Deren Betreuung kann auch eine Altzeile sein, die
        // über keine Gruppe mehr besteht (siehe GehoertZurGruppeAsync).
        var trainerIds = db.GruppenTrainerinnen().Where(p => p.GroupId == group.Id).Select(p => p.UserId);
        if (group.ClubId is { } clubId)
            trainerIds = trainerIds.Union(db.VereinsPersonenIds(clubId));

        var assignments = await db.TrainerAssignments
            .Where(a => a.MemberId == memberId && trainerIds.Contains(a.TrainerId))
            .OhneGemeinsameGruppe(db, ausser: group.Id)
            .ToListAsync(ct);
        var now = DateTimeOffset.UtcNow;
        foreach (var a in assignments) a.DeletedAt = now;
    }

    public async Task<Result<IReadOnlyList<MemberDogDto>>> GetMemberDogsAsync(Guid trainerId, Guid groupId, Guid memberId, CancellationToken ct = default)
    {
        var isMember = await IsGroupMemberAsync(trainerId, groupId, memberId, ct);
        if (!isMember)
            return Result<IReadOnlyList<MemberDogDto>>.Failure("Mitglied nicht in dieser Gruppe gefunden.");

        var dogs = await db.DogOwners
            .Where(o => o.UserId == memberId)
            .Select(o => o.Dog!)
            .Select(d => new
            {
                d.Id,
                d.Name,
                d.Breed,
                IsTrainerAssigned = db.TrainerAssignments.Any(t => t.TrainerId == trainerId && t.DogId == d.Id),
            })
            .ToListAsync(ct);

        // Die Pause (nur der Zeitraum) sieht nur, wer den Hund betreut - das
        // ist der Einblick, den die Familie dieser Trainer:in gewährt hat.
        var betreute = dogs.Where(d => d.IsTrainerAssigned).Select(d => d.Id).ToList();
        var pausen = await db.ActivePausesAsync(betreute, await db.HeuteAsync(trainerId, timeProvider, ct), ct);

        return Result<IReadOnlyList<MemberDogDto>>.Success(dogs
            .Select(d => new MemberDogDto(
                d.Id,
                d.Name,
                d.Breed,
                d.IsTrainerAssigned,
                d.IsTrainerAssigned && pausen.TryGetValue(d.Id, out var pause) ? DogPauseQueries.ToDto(pause, zeigeDetails: false) : null))
            .ToList());
    }

    public async Task<Result> AssignTrainerToDogAsync(Guid trainerId, Guid groupId, AssignTrainerRequest request, CancellationToken ct = default)
    {
        var isMember = await IsGroupMemberAsync(trainerId, groupId, request.MemberId, ct);
        if (!isMember)
            return Result.Failure("Mitglied nicht in dieser Gruppe gefunden.");

        var ownsDog = await db.IstBesitzerAsync(request.MemberId, request.DogId, ct);
        if (!ownsDog)
            return Result.Failure("Hund gehört nicht zu diesem Mitglied.");

        // Auch entfernte Zeilen ansehen (Soft-Delete + eindeutiger Index) -
        // sonst ließe sich eine beendete Betreuung nie wieder aufnehmen.
        var (existing, isActive) = await db.TrainerAssignments
            .FindIncludingRemovedAsync(t => t.TrainerId == trainerId && t.DogId == request.DogId, ct);
        if (isActive)
            return Result.Failure("Du betreust diesen Hund bereits.");

        if (existing is not null)
        {
            existing.DeletedAt = null;
            existing.MemberId = request.MemberId;
            existing.StartDate = Vereinszeit.Tag(timeProvider.GetUtcNow());
        }
        else
        {
            db.TrainerAssignments.Add(new TrainerAssignment
            {
                TrainerId = trainerId,
                MemberId = request.MemberId,
                DogId = request.DogId,
                StartDate = Vereinszeit.Tag(timeProvider.GetUtcNow())
            });
        }

        await db.SaveChangesAsync(ct);

        // Wer ab jetzt ins Tagebuch schaut, soll das Mitglied erfahren - und
        // nicht erst, wenn eine Bewertung auftaucht.
        var hundName = await db.Dogs.Where(d => d.Id == request.DogId).Select(d => d.Name).FirstOrDefaultAsync(ct);
        var trainerName = TrainerDisplayName(await userLookup.FindByIdsAsync([trainerId], ct), trainerId);
        // Ohne Namen (Konto weg) oder ohne Hund (gelöscht) je ein eigener ganzer Satz -
        // "deinen Hund" als eingesetzter Satzteil ließe sich nicht übersetzen.
        var meldung = trainerName is null
            ? hundName is null
                ? Meldung.Von("Eine Trainer:in betreut jetzt deinen Hund und sieht Tagebuch, Ziele und Fährten.")
                : Meldung.Von("Eine Trainer:in betreut jetzt {hund} und sieht Tagebuch, Ziele und Fährten.", ("hund", hundName))
            : hundName is null
                ? Meldung.Von("{name} betreut jetzt deinen Hund und sieht Tagebuch, Ziele und Fährten.", ("name", trainerName))
                : Meldung.Von("{name} betreut jetzt {hund} und sieht Tagebuch, Ziele und Fährten.", ("name", trainerName), ("hund", hundName));
        await notifications.CreateAsync(
            request.MemberId,
            meldung,
            "/clubs",
            ct);
        return Result.Success();
    }

    /// <summary>
    /// Betreuung eines Hundes wieder beenden. Bis hierher ließ sich eine
    /// <see cref="TrainerAssignment"/> nur ANLEGEN - einmal betreut, behielt
    /// eine Trainer:in dauerhaft Zugriff auf Tagebuch, Ziele und Trainingsplan
    /// des Hundes, auch nach einem Gruppen- oder Vereinswechsel.
    ///
    /// Beenden darf es die Trainer:in selbst und jede:r, die die Gruppe
    /// verwaltet (Hauptverantwortliche, weitere Trainer:innen, Vereinstrainer:innen) -
    /// aber nur eine Betreuung, die zu DIESER Gruppe gehört (siehe
    /// <see cref="GehoertZurGruppeAsync"/>).
    /// </summary>
    public async Task<Result> RemoveTrainerFromDogAsync(Guid userId, Guid groupId, Guid trainerUserId, Guid dogId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(userId, groupId, ct);
        if (group is null && userId != trainerUserId)
            return Result.NotFound("Gruppe nicht gefunden.");

        var assignment = await db.TrainerAssignments
            .FirstOrDefaultAsync(t => t.TrainerId == trainerUserId && t.DogId == dogId, ct);
        // Dieselbe Antwort, ob es die Betreuung nicht gibt oder sie nur nicht
        // zu dieser Gruppe gehört - sonst ließe sich darüber ausprobieren,
        // wer wen betreut.
        if (assignment is null || (userId != trainerUserId && !await GehoertZurGruppeAsync(group!, assignment, ct)))
            return Result.NotFound("Betreuung nicht gefunden.");

        assignment.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    /// <summary>
    /// Ob eine Betreuung zu dieser Gruppe gehört: Das betreute Mitglied ist
    /// aktives Mitglied der Gruppe, und die betreuende Person ist hier
    /// Trainer:in - oder gehört zum Verein der Gruppe. Das Zweite deckt
    /// Betreuungen ab, die vor den Vereinsrollen über die damals für alle
    /// Gruppen zuständige Trainer-Rolle entstanden sind und die heute über
    /// keine Gruppe mehr bestehen; ohne sie ließen sie sich von der
    /// Gruppenleitung nicht beenden. Wer keinem Verein angehört, bleibt davon
    /// ausgenommen.
    ///
    /// Vorher genügte es, IRGENDEINE Gruppe zu verwalten - und eine Gruppe
    /// anlegen kann jede:r. Mit einer eigenen, leeren Gruppe ließ sich so jede
    /// fremde Betreuung beenden. Nur das Mitglied zu prüfen reicht auch nicht:
    /// Dann könnte die Verwaltung einer Gruppe die Betreuung durch eine
    /// Trainer:in aus einer ANDEREN Gruppe desselben Mitglieds beenden.
    /// </summary>
    private async Task<bool> GehoertZurGruppeAsync(Group group, TrainerAssignment assignment, CancellationToken ct)
    {
        var istMitglied = await db.GroupMembers.AnyAsync(
            m => m.GroupId == group.Id && m.UserId == assignment.MemberId && m.Status == GroupMemberStatus.Active, ct);
        if (!istMitglied) return false;
        if (await db.GruppenTrainerinnen().AnyAsync(p => p.GroupId == group.Id && p.UserId == assignment.TrainerId, ct)) return true;
        return group.ClubId is { } clubId
            && await db.GehoertZumVereinAsync(assignment.TrainerId, clubId, ct);
    }

    public async Task<Result<IReadOnlyList<GroupDto>>> GetGroupsByClubAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        var isClubMember = await db.ClubMemberships.AnyAsync(
            m => m.ClubId == clubId && m.UserId == userId && m.Status == ClubMembershipStatus.Approved, ct);
        // Jede Rolle im Verein genügt, um seine Gruppen zu sehen (auch Vorstand).
        var clubRoles = await db.GetClubRolesAsync(userId, clubId, ct);

        // Wer nur über eine Gruppe im Verein ist (Kursteilnehmende), sieht ausschließlich die eigenen Gruppen.
        var nurUeberGruppe = !isClubMember && clubRoles == 0;
        if (nurUeberGruppe && !await db.IstGruppenMitgliedImVereinAsync(userId, clubId, ct))
            return Result<IReadOnlyList<GroupDto>>.NotFound("Keine Berechtigung für diesen Verein.");

        // Trainer:in einer Gruppe: die eine Definition (GruppenIdsDerTrainerin),
        // hier auf die Gruppen dieses Vereins begrenzt.
        var meineTrainerGruppen = (await db.Groups
            .Where(g => g.ClubId == clubId && db.GruppenIdsDerTrainerin(userId).Contains(g.Id))
            .Select(g => g.Id)
            .ToListAsync(ct)).ToHashSet();

        var rows = await db.Groups
            .Where(g => g.ClubId == clubId
                && (!nurUeberGruppe || g.Members.Any(m => m.UserId == userId && m.Status == GroupMemberStatus.Active)))
            .Select(g => new
            {
                g.Id,
                g.Name,
                g.Description,
                g.TrainerId,
                g.ClubId,
                MemberCount = g.Members.Count(m => m.Status == GroupMemberStatus.Active),
                // Verhältnis der aufrufenden Person - sonst bietet die
                // Vereinsseite auch der Trainer:in einen Beitritt an.
                MyMembership = g.Members
                    .Where(m => m.UserId == userId)
                    .Select(m => (GroupMemberStatus?)m.Status)
                    .FirstOrDefault(),
            })
            .AsNoTracking()
            .ToListAsync(ct);

        var trainerLookup = await userLookup.FindByIdsAsync(rows.Select(r => r.TrainerId).Distinct().ToList(), ct);
        var groups = rows
            .Select(r => new GroupDto(
                r.Id, r.Name, r.Description, r.TrainerId, r.ClubId, r.MemberCount,
                TrainerDisplayName(trainerLookup, r.TrainerId),
                meineTrainerGruppen.Contains(r.Id)
                    ? GroupRelation.Trainer
                    : r.MyMembership switch
                    {
                        GroupMemberStatus.Active => GroupRelation.Member,
                        GroupMemberStatus.Pending => GroupRelation.Pending,
                        GroupMemberStatus.Invited => GroupRelation.Invited,
                        _ => GroupRelation.None,
                    }))
            .ToList();

        return Result<IReadOnlyList<GroupDto>>.Success(groups);
    }

    public async Task<Result> RequestJoinGroupAsync(Guid userId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.Groups.FirstOrDefaultAsync(g => g.Id == groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        // Gast und Gruppe eines echten Vereins (oder umgekehrt): wie "gibt es nicht".
        var imGastVerein = await db.Clubs.AnyAsync(c => c.Id == group.ClubId && c.GuestUntil != null, ct);
        if (imGastVerein != await userLookup.IsGuestAsync(userId, ct))
            return Result.NotFound("Gruppe nicht gefunden.");

        // Wer die Gruppe ohnehin betreut, braucht keinen Beitritt - vorher
        // konnte sich eine Trainer:in bei ihrer eigenen Gruppe bewerben und
        // fand die Anfrage anschließend in ihrer eigenen Freigabeliste wieder.
        if (await GetManageableGroupAsync(userId, groupId, ct) is not null)
            return Result.Failure("Du betreust diese Gruppe bereits als Trainer:in.");

        // Einschließlich entfernter Zeilen suchen: Eine ABGELEHNTE Anfrage wird
        // weich gelöscht (siehe DecideGroupJoinRequestAsync). Ohne das hier
        // hätte dieselbe Person sich nie wieder bewerben können - der Insert
        // wäre am eindeutigen Index gescheitert, und niemand hätte gesehen,
        // warum.
        var (existing, isActive) = await db.GroupMembers
            .FindIncludingRemovedAsync(m => m.GroupId == groupId && m.UserId == userId, ct);
        if (isActive)
        {
            switch (existing!.Status)
            {
                case GroupMemberStatus.Pending:
                    return Result.Failure("Du hast bereits eine ausstehende Beitrittsanfrage für diese Gruppe.");
                case GroupMemberStatus.Invited:
                    // Eingeladen und jetzt selbst beitreten wollen - das ist
                    // die Zusage, eine zweite Freigabe braucht es nicht.
                    existing.Status = GroupMemberStatus.Active;
                    existing.JoinedAt = DateTimeOffset.UtcNow;
                    await db.SaveChangesAsync(ct);
                    return Result.Success();
                default:
                    return Result.Failure("Du bist bereits Mitglied dieser Gruppe.");
            }
        }

        if (existing is not null)
        {
            existing.DeletedAt = null;
            existing.Status = GroupMemberStatus.Pending;
            existing.JoinedAt = DateTimeOffset.UtcNow;
        }
        else
        {
            db.GroupMembers.Add(new GroupMember { GroupId = groupId, UserId = userId, Status = GroupMemberStatus.Pending });
        }

        await db.SaveChangesAsync(ct);

        // Wer die Gruppe leitet oder mit-betreut, erfährt von der Anfrage (Glocke, Push und Mail), statt
        // zufällig auf der Anfragen-Seite nachzuschauen.
        if (vorschau.Vereinsleben)
        {
            var betreuung = await db.GroupTrainers
                .Where(t => t.GroupId == groupId && t.Status == GroupTrainerStatus.Active)
                .Select(t => t.UserId).ToListAsync(ct);
            betreuung.Add(group.TrainerId);
            var empfaenger = betreuung.Where(id => id != userId).Distinct().ToList();
            if (empfaenger.Count > 0)
            {
                var anfragende = await userLookup.FindByIdsAsync([userId], ct);
                var name = anfragende.TryGetValue(userId, out var info) && !string.IsNullOrWhiteSpace(info.FirstName)
                    ? $"{info.FirstName} {info.LastName}".Trim()
                    : null;
                var anfrage = name is null
                    ? Meldung.Von("Jemand möchte der Gruppe \"{gruppe}\" beitreten.", ("gruppe", group.Name))
                    : Meldung.Von("{name} möchte der Gruppe \"{gruppe}\" beitreten.", ("name", name), ("gruppe", group.Name));
                foreach (var id in empfaenger)
                    await notifications.CreateAsync(id, anfrage, "/trainer/anfragen", ct, wichtig: true);
            }
        }
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<GroupJoinRequestDto>>> GetGroupJoinRequestsAsync(Guid trainerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(trainerId, groupId, ct);
        if (group is null)
            return Result<IReadOnlyList<GroupJoinRequestDto>>.NotFound("Gruppe nicht gefunden.");

        var pending = await db.GroupMembers
            .Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Pending)
            .Select(m => new { m.UserId, m.JoinedAt })
            .AsNoTracking()
            .ToListAsync(ct);

        var lookup = await userLookup.FindByIdsAsync(pending.Select(p => p.UserId).ToList(), ct);
        var dtos = pending
            .Select(p => lookup.TryGetValue(p.UserId, out var info)
                ? new GroupJoinRequestDto(p.UserId, info.Email, info.FirstName, info.LastName, p.JoinedAt)
                : new GroupJoinRequestDto(p.UserId, "(unbekannt)", "", "", p.JoinedAt))
            .ToList();

        return Result<IReadOnlyList<GroupJoinRequestDto>>.Success(dtos);
    }

    public async Task<Result> DecideGroupJoinRequestAsync(Guid trainerId, Guid groupId, Guid memberId, bool approve, CancellationToken ct = default)
    {
        var group = await GetManageableGroupAsync(trainerId, groupId, ct);
        if (group is null)
            return Result.NotFound("Gruppe nicht gefunden.");

        var memberRow = await db.GroupMembers.FirstOrDefaultAsync(m => m.GroupId == groupId && m.UserId == memberId && m.Status == GroupMemberStatus.Pending, ct);
        if (memberRow is null)
            return Result.NotFound("Beitrittsanfrage nicht gefunden.");

        if (approve)
            memberRow.Status = GroupMemberStatus.Active;
        else
            memberRow.DeletedAt = DateTimeOffset.UtcNow;

        await db.SaveChangesAsync(ct);

        // Wer um Aufnahme gebeten hat, wartet auf diese Antwort - bis hierher
        // erfuhr er sie nur, indem er die Gruppe wieder aufrief. Auch per Mail.
        await notifications.CreateAsync(
            memberId,
            approve
                ? Meldung.Von("Dein Beitritt zur Gruppe \"{gruppe}\" wurde angenommen.", ("gruppe", group.Name))
                : Meldung.Von("Dein Beitritt zur Gruppe \"{gruppe}\" wurde abgelehnt.", ("gruppe", group.Name)),
            "/clubs",
            ct,
            wichtig: true);
        return Result.Success();
    }

    // Nur von GetDetailAsync (reiner Lesezugriff) verwendet - daher AsNoTracking.
    // Nur Active-Mitglieder zählen als Mitglieder (Pending = noch nicht freigegebene Anfragen).
    // Zugriff hat: der/die Gruppen-Trainer:in, aktive Mitglieder ODER wer alle
    // Gruppen des Vereins verwaltet, dem die Gruppe gehört.
    private async Task<Group?> GetAccessibleGroupAsync(Guid userId, Guid groupId, CancellationToken ct) =>
        await db.Groups
            .Include(g => g.Members.Where(m => m.Status == GroupMemberStatus.Active))
            .Include(g => g.Trainers)
            .Where(g => g.Id == groupId)
            .Where(g => db.GruppenIdsDerTrainerin(userId).Contains(g.Id)
                || g.Members.Any(m => m.UserId == userId && m.Status == GroupMemberStatus.Active))
            .AsNoTracking()
            .FirstOrDefaultAsync(ct);

    // Ob der/die Nutzer:in die Gruppe verwalten darf: als Hauptverantwortliche:r,
    // als weitere:r Trainer:in dieser Gruppe ODER als Ausbildungswart:in/Verwaltung
    // des Vereins, dem die Gruppe gehört. Die Regel selbst steht
    // in ClubAccessQueries, weil auch die Anmeldungen zur Gruppe sie brauchen.
    // Liefert die getrackte Entität zurück, damit Aufrufer sie direkt ändern können.
    private Task<Group?> GetManageableGroupAsync(Guid userId, Guid groupId, CancellationToken ct) =>
        db.GetManageableGroupAsync(userId, groupId, ct);

    private async Task<bool> IsGroupMemberAsync(Guid trainerId, Guid groupId, Guid memberId, CancellationToken ct)
    {
        var canManage = await GetManageableGroupAsync(trainerId, groupId, ct) is not null;
        if (!canManage) return false;

        return await db.GroupMembers.AnyAsync(m => m.GroupId == groupId && m.UserId == memberId && m.Status == GroupMemberStatus.Active, ct);
    }
}
