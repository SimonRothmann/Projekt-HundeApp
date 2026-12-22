using Dogity.Application.Common;

namespace Dogity.Application.Training;

public interface ITrainingService
{
    /// <summary>
    /// Trainings eines Hundes, optional auf einen Datumsbereich beschränkt
    /// (beide Grenzen inklusiv). Ohne from/to: komplette Historie.
    /// </summary>
    Task<Result<IReadOnlyList<TrainingSessionDto>>> GetByDogAsync(Guid userId, Guid dogId, DateOnly? from = null, DateOnly? to = null, CancellationToken ct = default);
    /// <summary>
    /// Je Übung des Hundes: an wie vielen Tagen und zuletzt wann geübt, über die ganze Historie ("Lange nicht
    /// geübt"). Gelöschte Katalog-Übungen fehlen. Gleiche Zugriffsprüfung wie <see cref="GetByDogAsync"/>.
    /// </summary>
    Task<Result<IReadOnlyList<UebungsVerlaufDto>>> GetUebungsVerlaufAsync(Guid userId, Guid dogId, CancellationToken ct = default);
    Task<Result<TrainingSessionDto>> GetByIdAsync(Guid userId, Guid sessionId, CancellationToken ct = default);
    Task<Result<TrainingSessionDto>> CreateAsync(Guid userId, CreateTrainingSessionRequest request, CancellationToken ct = default);
    /// <summary>
    /// Setzt Uhrzeit und Ort eines Trainings (auch nachträglich) und ermittelt
    /// darauf basierend automatisch das Wetter.
    /// </summary>
    Task<Result<TrainingSessionDto>> SetSessionContextAsync(Guid userId, Guid sessionId, UpdateSessionContextRequest request, CancellationToken ct = default);

    /// <summary>
    /// Verschiebt den Trainingstag, zu dem die angegebene Einheit gehört, auf
    /// ein anderes Datum - also ALLE Einheiten dieses Hundes an diesem Tag.
    ///
    /// An einem Tag können mehrere Einheiten liegen - Fährtenaufnahmen älterer
    /// Clients bekamen wegen der Offline-Warteschlange je eine eigene (siehe
    /// CreateAsync "Tages-Zusammenfassung"), das Tagebuch zeigt sie aber als
    /// EINEN Tag. Nur eine davon zu verschieben würde den Trainingstag
    /// auseinanderreißen.
    ///
    /// Das Wetter wird dabei neu ermittelt - es hing am alten Datum und wäre
    /// danach schlicht die Temperatur eines anderen Tages.
    /// </summary>
    Task<Result<TrainingSessionDto>> MoveTrainingDayAsync(Guid userId, Guid sessionId, DateOnly date, CancellationToken ct = default);

    /// <summary>
    /// Setzt die Dauer des Trainingstags, zu dem die angegebene Einheit gehört.
    /// <paramref name="minuten"/> ist die Tagessumme, wie das Tagebuch sie zeigt;
    /// bei mehreren Einheiten bleibt die Aufteilung auf die anderen bestehen.
    /// Enthält der Tag Einträge, die die Person nicht bearbeiten darf, wird
    /// nichts geändert - sonst stimmte die Summe nicht mehr.
    /// </summary>
    Task<Result<TrainingSessionDto>> SetDayDurationAsync(Guid userId, Guid sessionId, int minuten, CancellationToken ct = default);

    /// <summary>
    /// Trainer-Feedback zu den angegebenen Hunden, auf das noch nicht reagiert
    /// wurde - neuestes zuerst, höchstens eine feste Obergrenze. Berücksichtigt
    /// nur Hunde, die dem Nutzer als Besitzer:in/Mitbesitzer:in gehören (die
    /// übergebenen Ids sind nur eine Vorauswahl, keine Berechtigung).
    /// </summary>
    Task<Result<IReadOnlyList<OpenFeedbackDto>>> GetOpenFeedbackAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, CancellationToken ct = default);

    /// <summary>Je Hund das jüngste Training (Datum, dann Anlegezeit); Hunde ohne Training oder ohne Zugriff fehlen.</summary>
    Task<Result<IReadOnlyDictionary<Guid, LetztesTrainingDto>>> GetLetzteAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, CancellationToken ct = default);

    /// <summary>Zuletzt benutzte Trainingsorte als Schnellauswahl.</summary>
    Task<Result<IReadOnlyList<RecentLocationDto>>> GetRecentLocationsAsync(Guid userId, CancellationToken ct = default);

    Task<Result> DeleteAsync(Guid userId, Guid sessionId, CancellationToken ct = default);

    /// <summary>
    /// Ändert die Tages-/Einheitsnotiz (TrainingSession.Notes) - im Tagebuch
    /// als "Kommentar für den gesamten Tag" bearbeitbar.
    /// </summary>
    Task<Result> UpdateSessionNotesAsync(Guid userId, Guid sessionId, string? notes, CancellationToken ct = default);

    /// <summary>
    /// Ändert die Notiz einer einzelnen durchgeführten Übung (siehe
    /// TrainingExercise.Notes). Editierbar sowohl aus dem Trainingstagebuch
    /// als auch aus dem Trainingsplan-Log. Auth: der Hund der zugehörigen
    /// Trainingseinheit muss dem Nutzer gehören.
    /// </summary>
    Task<Result> UpdateExerciseNotesAsync(Guid userId, Guid exerciseId, string? notes, CancellationToken ct = default);
    Task<Result<TrainingSessionDto>> UpdateExerciseAsync(Guid userId, Guid exerciseId, UpdateTrainingExerciseRequest request, CancellationToken ct = default);

    /// <summary>
    /// Löscht eine einzelne Übung aus einem eingetragenen Training (weich).
    /// Wer die Einheit bearbeiten darf, darf auch die Übung löschen (wie
    /// <see cref="UpdateExerciseAsync"/>). Die Einheit selbst bleibt auch dann
    /// bestehen, wenn es die letzte Übung war. Liefert die aktualisierte Einheit.
    /// </summary>
    Task<Result<TrainingSessionDto>> DeleteExerciseAsync(Guid userId, Guid exerciseId, CancellationToken ct = default);

    /// <summary>
    /// Der Besitzer antwortet auf das Trainer-Feedback eines Eintrags: Danke/
    /// Verstanden und/oder eine kurze Rückfrage. Nur Besitzer:innen des Hundes
    /// und nur, wenn es Feedback gibt; die Trainer:in, die es gegeben hat,
    /// wird benachrichtigt.
    /// </summary>
    Task<Result> ReplyToFeedbackAsync(Guid userId, Guid sessionId, FeedbackReplyRequest request, CancellationToken ct = default);

    /// <summary>Nur für Trainer mit TrainerAssignment auf den Hund - nicht für den Besitzer selbst.</summary>
    Task<Result> SetFeedbackAsync(Guid trainerId, Guid sessionId, SetFeedbackRequest request, CancellationToken ct = default);

    /// <summary>
    /// Setzt die strukturierte Trainer-Bewertung (1-5 + optionale Notiz) einer
    /// einzelnen Übung. Wie <see cref="SetFeedbackAsync"/> nur für einen für den
    /// Hund zugewiesenen Trainer erlaubt, nicht für den Besitzer selbst.
    /// </summary>
    Task<Result> SetExerciseTrainerRatingAsync(Guid trainerId, Guid exerciseId, int rating, string? note, CancellationToken ct = default);

    /// <summary>
    /// "Fertig": hakt das Training ohne Feedback-Text und ohne Sterne ab (setzt
    /// TrainerReviewedAt). Nur für zugewiesene Trainer:innen des Hundes.
    /// </summary>
    Task<Result> MarkSessionReviewedAsync(Guid trainerId, Guid sessionId, CancellationToken ct = default);

    /// <summary>Nimmt "Fertig" zurück (Toast "Rückgängig"). Gleiche Rechte wie <see cref="MarkSessionReviewedAsync"/>.</summary>
    Task<Result> UnmarkSessionReviewedAsync(Guid trainerId, Guid sessionId, CancellationToken ct = default);

    /// <summary>
    /// "Passt so": übernimmt für alle noch unbewerteten Übungen die
    /// Selbsteinschätzung der Hundeführer:in als Trainer-Bewertung und hakt das
    /// Training ab. Vorhandene Trainer-Bewertungen werden nie überschrieben.
    /// Rechte wie <see cref="SetExerciseTrainerRatingAsync"/>.
    /// </summary>
    Task<Result> AcceptSelfRatingsAsync(Guid trainerId, Guid sessionId, CancellationToken ct = default);

    /// <summary>
    /// Trainings betreuter Hunde (per TrainerAssignment), bei denen noch etwas
    /// offen ist - nicht abgehakt, ohne Feedback und mit unbewerteten Übungen
    /// (oder ganz ohne Übungen).
    /// Liefert je Training das Gesamt-Feedback und alle Übungen, damit der
    /// Trainer alles in einer Ansicht bewerten kann. Neueste zuerst.
    /// </summary>
    Task<Result<IReadOnlyList<TrainerSessionToRateDto>>> GetSessionsToRateAsync(Guid trainerId, CancellationToken ct = default);
}
