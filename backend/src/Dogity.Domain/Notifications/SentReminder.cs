using Dogity.Domain.Common;

namespace Dogity.Domain.Notifications;

/// <summary>Die Arten automatischer Erinnerungen (siehe Dogity.Application.Reminders).</summary>
public enum ReminderType
{
    /// <summary>Termin einer Gruppe am Folgetag, an Mitglieder.</summary>
    SessionDayBefore,

    /// <summary>Eine gelegte Fährte wurde noch nicht abgelaufen, die Frist (je Art, siehe Ablauffristen) läuft noch.</summary>
    TrackNotWalked,

    /// <summary>Zusammenfassung offener Rückmeldungen, an Trainer:innen.</summary>
    TrainerFeedbackSummary,

    /// <summary>Die Frist eines Gesundheitseintrags (Impfung, Entwurmung ...) läuft in höchstens 14 Tagen ab; an die Besitzer:innen des Hundes.</summary>
    HealthDueAhead,

    /// <summary>Die Frist eines Gesundheitseintrags ist heute.</summary>
    HealthDueToday,

    /// <summary>Tierarzttermin am Folgetag, an die Besitzer:innen des Hundes.</summary>
    HealthVetDayBefore,

    /// <summary>Gemerktes fürs Training (Merkzettel), vor dem Training am Trainingstag; an die Besitzer:innen des Hundes.</summary>
    TrainingNote,

    /// <summary>Einmaliger Anstoß, drei Tage nach dem ersten Hund noch ohne Training; je Konto nur einmal.</summary>
    FirstTraining,

    /// <summary>Vereinspaket: Test- oder Bezahlzeit endet in 8 bis 30 Tagen; an die Admins.</summary>
    VereinspaketFrist30,

    /// <summary>Vereinspaket: Test- oder Bezahlzeit endet in höchstens 7 Tagen; an die Admins.</summary>
    VereinspaketFrist7,

    /// <summary>Vereinspaket: seit höchstens drei Tagen abgelaufen; an die Admins.</summary>
    VereinspaketAbgelaufen,

    /// <summary>Trainingstag laut selbst angegebenem Rhythmus, mit einem oder mehreren Hunden; an die Besitzer:innen.</summary>
    TrainingDay,

    /// <summary>Das zweite Training blieb aus; je Konto nur einmal.</summary>
    SecondTraining,

    /// <summary>Ein Hund hat länger pausiert als sonst; einmal je Pause (Bezug Hund, Tag des letzten Trainings).</summary>
    TrainingBreak,

    /// <summary>Wochenrückblick am Sonntagabend.</summary>
    WeeklyReview
}

/// <summary>
/// Merkt sich, dass eine Erinnerung schon versendet wurde - damit sie bei einem
/// Neustart, bei zwei Läufen kurz hintereinander oder auf zwei Instanzen nicht
/// ein zweites Mal kommt. Der eindeutige Index (UserId, Type, ReferenceId, DayKey)
/// ist die eigentliche Sperre: Wer als Zweiter einfügt, scheitert und sendet nicht.
///
/// Gespeichert wird bewusst nur das Nötige, kein Text: Der Satz steht als
/// Benachrichtigung in der Glocke, hier genügt "wofür, für wen, wann".
/// </summary>
public class SentReminder : Entity
{
    /// <summary>Wert von <see cref="DayKey"/> bei Erinnerungen, die je Bezug nur einmal kommen.</summary>
    public static readonly DateOnly KeinTag = DateOnly.MinValue;

    /// <summary>
    /// Wert von <see cref="DayKey"/> der zweiten Stufe einer Erinnerung, die je Bezug zweimal kommt
    /// (Schweißfährte: Stehzeit erreicht, dann kurz vor Fristende) - der Schlüssel unterscheidet die Stufen.
    /// </summary>
    public static readonly DateOnly ZweiteStufe = DateOnly.MinValue.AddDays(1);

    public Guid UserId { get; set; }
    public ReminderType Type { get; set; }

    /// <summary>
    /// Worauf sich die Erinnerung bezieht: die Id des Termins bzw. der Fährte bzw.
    /// des Gesundheitseintrags bzw. des Hundes (Merkzettel, Trainingspause); beim Anstoß zum ersten und zum zweiten Training, beim Trainingstag, beim Wochenrückblick und bei der Zusammenfassung (kein einzelner Bezug) <see cref="Guid.Empty"/>.
    /// </summary>
    public Guid ReferenceId { get; set; }

    /// <summary>
    /// Der Kalendertag in Vereinszeit bei Erinnerungen, die täglich neu fällig
    /// werden können (Zusammenfassung), beim Termin der Termintag (ein verschobener
    /// Termin wird erneut erinnert), bei den Gesundheitserinnerungen der Tag der Frist bzw.
    /// des Tierarzttermins (wer das Datum eines Eintrags nachträglich ändert, wird zum neuen
    /// Datum erneut erinnert), beim Merkzettel und beim Trainingstag der Trainingstag, beim Wochenrückblick der Sonntag, bei der Trainingspause der Tag des letzten Trainings; sonst <see cref="KeinTag"/>. Der Schlüssel
    /// ist der Tag und nicht die Stunde: Ändert jemand die Uhrzeit nach dem
    /// Versand, kommt am selben Tag keine zweite.
    /// </summary>
    public DateOnly DayKey { get; set; } = KeinTag;
}
