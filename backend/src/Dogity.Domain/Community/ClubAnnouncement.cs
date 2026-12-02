using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// Eine Mitteilung an den ganzen Verein oder eine Gruppe (Dogity 2.0 "Vereinsleben"): Einbahn, ohne
/// Antworten und ohne Bearbeiten (ein Tippfehler heißt löschen und neu schreiben). Wer sie schreiben
/// und lesen darf, steht in ClubAnnouncementService.
/// </summary>
public class ClubAnnouncement : Entity
{
    public Guid ClubId { get; set; }
    public Club? Club { get; set; }

    /// <summary>Die Gruppe, an die sich die Mitteilung richtet; null = der ganze Verein.</summary>
    public Guid? GroupId { get; set; }
    public Group? Group { get; set; }

    public string Title { get; set; } = string.Empty;
    public string Body { get; set; } = string.Empty;

    /// <summary>Wichtig = die Empfänger:innen bekommen zusätzlich zur Glocke und zum Push eine Mail.</summary>
    public bool IsImportant { get; set; }

    /// <summary>Wer sie geschrieben hat; null nach der Kontolöschung (die Mitteilung bleibt dem Verein).</summary>
    public Guid? CreatedByUserId { get; set; }
}
