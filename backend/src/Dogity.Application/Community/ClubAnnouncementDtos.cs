namespace Dogity.Application.Community;

/// <param name="GroupId">Die Gruppe, an die sich die Mitteilung richtet; null = der ganze Verein.</param>
/// <param name="AuthorName">Null nach der Kontolöschung der Verfasser:in.</param>
public record ClubAnnouncementDto(
    Guid Id,
    string Title,
    string Body,
    bool IsImportant,
    DateTimeOffset CreatedAt,
    Guid? GroupId,
    string? GroupName,
    string? AuthorName,
    bool CanDelete);

public record AnnouncementGroupDto(Guid Id, string Name);

/// <summary>Wohin die Person schreiben darf: an den ganzen Verein und/oder an diese Gruppen.</summary>
public record AnnouncementTargetsDto(bool CanWriteClub, IReadOnlyList<AnnouncementGroupDto> Groups);

public record SaveClubAnnouncementRequest(Guid? GroupId, string Title, string Body, bool IsImportant);
