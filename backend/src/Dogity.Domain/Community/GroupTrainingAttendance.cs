using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// "War beim Gruppentraining dabei": Die Trainer:in hakt ab, wer zu einem
/// <see cref="GroupTrainingSession"/> gekommen ist (Dogity 2.0 "Vereinsleben").
/// Daraus wird nie von selbst ein Tagebucheintrag - die Person bekommt einen
/// Vorschlag und bestätigt ihn mit einem Tipp (oder verwirft ihn). Je (Termin,
/// Person) gibt es genau eine Zeile.
///
/// Ob und wie die Person den Vorschlag übernommen hat, sehen Trainer:innen nie:
/// Das Tagebuch bleibt privat (<see cref="TrainingSessionId"/> und
/// <see cref="DecidedAt"/> verlassen die Mitglieder-Sicht nicht).
/// </summary>
public class GroupTrainingAttendance : Entity
{
    public Guid GroupTrainingSessionId { get; set; }
    public GroupTrainingSession? Session { get; set; }

    public Guid UserId { get; set; }

    /// <summary>Die Trainer:in, die abgehakt hat; wird mit deren Konto geleert.</summary>
    public Guid? MarkedByUserId { get; set; }

    /// <summary>
    /// Der Tagebucheintrag nach der Übernahme (bei Zusammenführung am selben Tag die Einheit des Tages).
    /// Bewusst ohne Fremdschlüssel: Das Tagebuch gehört der Person, der Verweis ist nur ein Merker.
    /// </summary>
    public Guid? TrainingSessionId { get; set; }

    /// <summary>Wann die Person übernommen oder verworfen hat; null = Vorschlag offen.</summary>
    public DateTimeOffset? DecidedAt { get; set; }
}
