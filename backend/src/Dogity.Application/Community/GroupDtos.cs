using Dogity.Application.Dogs;
using Dogity.Domain.Community;

namespace Dogity.Application.Community;

/// <summary>
/// Verhältnis der aufrufenden Person zu einer Gruppe. Ohne das zeigte die
/// Vereinsseite an JEDER Gruppe einen "Beitreten"-Knopf - auch der eigenen
/// Trainer:in und bestehenden Mitgliedern.
/// </summary>
public enum GroupRelation
{
    None,
    Pending,
    Member,
    Trainer,
    /// <summary>Eine Trainer:in hat eingeladen, die Person hat noch nicht angenommen.</summary>
    Invited
}

public record GroupDto(
    Guid Id,
    string Name,
    string? Description,
    Guid TrainerId,
    Guid? ClubId,
    int MemberCount,
    string? TrainerName = null,
    GroupRelation MyRelation = GroupRelation.None,
    /// <summary>Höchstalter der Hunde in Wochen (Welpengruppe); null = keine Grenze.</summary>
    int? MaxAgeWeeks = null,
    /// <summary>Nur in "meine Gruppen": Mit-Trainer:innen ohne Vereinszugehörigkeit kennen den Verein sonst nicht.</summary>
    string? ClubName = null);

public record GroupMemberDto(Guid UserId, string Email, string FirstName, string LastName, GroupMemberRole Role, DateTimeOffset JoinedAt);

/// <summary>
/// Ein möglicher Gruppen-Trainer (alle Trainer:innen des Vereins der Gruppe).
/// <paramref name="Email"/> nur für die, die Mitglieder verwalten dürfen (Mitgliederverwaltung, Verwaltung); sonst null -
/// für die Auswahl genügt der Name.
/// </summary>
public record GroupTrainerOptionDto(Guid UserId, string FirstName, string LastName, string? Email);

/// <summary>
/// Eine:r der Trainer:innen einer Gruppe. <paramref name="IsLead"/> markiert
/// die/den Hauptverantwortliche:n aus <see cref="Domain.Community.Group.TrainerId"/> -
/// alle anderen betreuen gleichberechtigt mit.
/// </summary>
/// Eingeladene (<paramref name="IsInvited"/>) sieht nur die Verwaltung der Gruppe, und nur mit der
/// eingegebenen Adresse - ohne Namen, bis sie annehmen.
public record GroupTrainerDto(Guid UserId, string Email, string FirstName, string LastName, bool IsLead, bool IsInvited = false);

public record GroupJoinRequestDto(Guid MemberId, string Email, string FirstName, string LastName, DateTimeOffset RequestedAt);

/// <summary>
/// Pause: nur bei betreuten Hunden (IsTrainerAssigned) und nur der Zeitraum -
/// ohne Betreuung gibt es keinen Einblick, und Grund und Notiz gibt es für
/// Trainer:innen nie.
/// </summary>
public record MemberDogDto(Guid Id, string Name, string? Breed, bool IsTrainerAssigned, DogPauseDto? Pause = null);

/// <param name="Invitations">
/// Offene Einladungen - nur für Personen gefüllt, die die Gruppe verwalten.
/// Mitglieder sehen nicht, wen die Trainer:in sonst noch angefragt hat.
/// </param>
public record GroupDetailDto(
    GroupDto Group,
    IReadOnlyList<GroupMemberDto> Members,
    IReadOnlyList<GroupTrainerDto> Trainers,
    IReadOnlyList<GroupMemberDto> Invitations);

/// <summary>
/// Eine Gruppe aus Sicht des Mitglieds: aktive Mitgliedschaft oder offene
/// Einladung. Grundlage für "Annehmen", "Ablehnen" und "Verlassen" - ohne
/// diese Liste konnte niemand eine vereinsfreie Gruppe je wieder verlassen.
/// </summary>
public record MyGroupMembershipDto(
    Guid GroupId,
    string GroupName,
    string? ClubName,
    string? TrainerName,
    bool IsInvitation,
    DateTimeOffset Since,
    /// <summary>Eine Einladung als Trainer:in statt als Mitglied.</summary>
    bool AsTrainer = false,
    /// <summary>Der Verein der Gruppe (null = vereinsfrei) - die Vereinsseite zeigt Kursteilnehmenden darüber ihren Verein.</summary>
    Guid? ClubId = null);

public record CreateGroupRequest(string Name, string? Description, Guid? ClubId = null);

public record UpdateGroupRequest(string Name, string? Description, int? MaxAgeWeeks = null);

public record AssignGroupTrainerRequest(Guid TrainerId);

/// <summary>Weitere:n Trainer:in per E-Mail-Adresse zur Gruppe hinzufügen.</summary>
public record AddGroupTrainerRequest(string Email);

public record AddMemberRequest(string Email);

public record AssignTrainerRequest(Guid MemberId, Guid DogId);
