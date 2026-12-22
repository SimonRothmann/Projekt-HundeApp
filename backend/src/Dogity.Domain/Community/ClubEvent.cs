using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// Ein vereinsweiter Termin ohne Gruppe (Mitgliederversammlung, Fest) - Teil des Vereinskalenders
/// (Dogity 2.0 "Vereinsleben"). Die Verwaltung pflegt ihn, jedes Mitglied kann zu- oder absagen.
/// Der Status ist derselbe wie beim Gruppentermin: geplant oder abgesagt.
/// </summary>
public class ClubEvent : Entity
{
    public Guid ClubId { get; set; }
    public Club? Club { get; set; }

    public string Title { get; set; } = string.Empty;
    public DateTimeOffset StartsAt { get; set; }
    public int DurationMinutes { get; set; } = 120;

    public string? Location { get; set; }
    public string? Notes { get; set; }

    /// <summary>Auf der öffentlichen Vereinsseite zeigen (nur Titel, Zeit, Ort - keine Notizen, keine Zusagen).</summary>
    public bool Oeffentlich { get; set; }

    public GroupTrainingSessionStatus Status { get; set; } = GroupTrainingSessionStatus.Planned;
    public Guid? CreatedByUserId { get; set; }

    /// <summary>Zu- und Absagen der Mitglieder (eine je Person).</summary>
    public ICollection<ClubEventResponse> Responses { get; set; } = new List<ClubEventResponse>();
}

/// <summary>
/// Die Zu- oder Absage eines Mitglieds zu einem <see cref="ClubEvent"/>. Je (Termin, Person) genau
/// eine Zeile - wer es sich anders überlegt, ändert sie. Keine Antwort heißt "offen".
/// </summary>
public class ClubEventResponse : Entity
{
    public Guid ClubEventId { get; set; }
    public ClubEvent? Event { get; set; }

    public Guid UserId { get; set; }

    /// <summary>true = "Ich komme", false = "Kann nicht".</summary>
    public bool IsAttending { get; set; }

    public DateTimeOffset RespondedAt { get; set; } = DateTimeOffset.UtcNow;
}
