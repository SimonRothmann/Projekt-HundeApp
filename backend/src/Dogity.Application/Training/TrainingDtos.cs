using Dogity.Domain.Sports;
using Dogity.Domain.Training;

namespace Dogity.Application.Training;

public record TrainingExerciseDto(
    Guid Id,
    Guid? ExerciseId,
    /// <summary>
    /// Name der Katalog-Übung, oder bei einem Freitext-Eintrag (ExerciseId
    /// null) direkt der eingegebene Freitext - die Anzeige unterscheidet
    /// beide Fälle nicht, einzig ExerciseId verrät, ob es sich um eine
    /// Katalog-Übung handelt.
    /// </summary>
    string ExerciseName,
    int Rating,
    ExerciseDifficulty Difficulty,
    bool Success,
    string? Notes,
    Guid? TrainingPlanItemId,
    /// <summary>
    /// Bewertung eines zugewiesenen Trainers (1-5), getrennt von der
    /// Selbstbewertung <see cref="Rating"/>. Null, solange kein Trainer die
    /// Übung bewertet hat (siehe TrainingExercise.TrainerRating).
    /// </summary>
    int? TrainerRating,
    string? TrainerNote,
    /// <summary>
    /// Englischer Katalogname der Übung (Exercise.NameEn) - null bei
    /// Freitext-Einträgen und bei Übungen ohne englische Bezeichnung.
    /// </summary>
    string? ExerciseNameEn = null);

public record TrainingSessionDto(
    Guid Id,
    Guid DogId,
    DateOnly Date,
    int DurationMinutes,
    string? Notes,
    IReadOnlyList<TrainingExerciseDto> Exercises,
    string? TrainerFeedback,
    DateTimeOffset? FeedbackAt,
    // Uhrzeit + Ort: Grundlage der automatischen Wetter-Ermittlung. Beide
    // optional, weil Trainings auch nachgetragen werden.
    TimeOnly? StartTime,
    double? Latitude,
    double? Longitude,
    string? LocationName,
    double? TemperatureC,
    int? RelativeHumidity,
    double? WindSpeedKmh,
    int? WeatherCode,
    /// <summary>Verfassung des Hundes an diesem Trainingstag; null, wenn nicht angegeben.</summary>
    DogCondition? Condition,
    /// <summary>
    /// Ob zu diesem Training mindestens eine Fährte (GpsTrack) existiert.
    /// Erspart dem Frontend einen GPS-Request pro Trainings-Karte, nur um
    /// festzustellen, dass es nichts anzuzeigen gibt (HTTP-N+1 auf der
    /// Hundeseite, siehe TODO.md Roadmap 5).
    /// </summary>
    bool HasGpsTrack,
    /// <summary>
    /// Antwort des Besitzers auf das Trainer-Feedback (Danke/Verstanden und/oder
    /// Rückfrage); null, solange keine gegeben wurde oder neues Feedback sie
    /// zurückgesetzt hat.
    /// </summary>
    FeedbackReaction? OwnerReaction = null,
    string? OwnerReply = null,
    DateTimeOffset? OwnerReplyAt = null,
    /// <summary>
    /// Wann die Trainer:in das Training als erledigt abgehakt hat (siehe
    /// TrainingSession.TrainerReviewedAt); null, solange nicht. Die Hundeseite
    /// zeigt dann kein "Noch kein Trainer-Feedback" mehr.
    /// </summary>
    DateTimeOffset? TrainerReviewedAt = null,
    /// <summary>
    /// Länge (Meter) der ersten Fährte des Tages - Kurzbild der Tageszeile im
    /// Tagebuch. Nur in der Liste (GetByDog) gefüllt; null ohne Fährte oder
    /// solange die Länge nicht feststeht.
    /// </summary>
    double? TrackLengthMeters = null,
    /// <summary>Untergrund derselben Fährte (kommagetrennte Auswahl); wie TrackLengthMeters nur in der Liste.</summary>
    string? TrackSurface = null,
    /// <summary>
    /// Ob die ansehende Person dieses Training ändern und löschen darf (siehe
    /// TrainingsRechte): Besitzer:innen immer, Trainer:innen nur selbst
    /// eingetragene. Die Hundeseite blendet danach die Bearbeiten-Knöpfe aus.
    /// </summary>
    bool DarfBearbeiten = true,
    /// <summary>
    /// Ob die ansehende Person dieses Training selbst eingetragen hat. Ohne
    /// fremde Kennungen im Frontend: Es kann damit unter mehreren Einheiten
    /// eines Tages die eigene ansprechen (z. B. beim Ändern der Dauer). Nur in
    /// den Lesepfaden (GetByDog, GetById) berechnet, sonst false.
    /// </summary>
    bool VonMir = false,
    /// <summary>
    /// Zahl der Fährten dieses Trainings - mehrere Fährten eines Tages landen in
    /// derselben Einheit. Nur in der Liste (GetByDog) gefüllt, sonst 0.
    /// </summary>
    int TrackCount = 0,
    int? RewardFreeExercises = null);

public record SetFeedbackRequest(string Feedback);

/// <summary>
/// Ein Trainer-Feedback, auf das die Besitzer:in noch nicht reagiert hat
/// (weder Danke/Verstanden noch Rückfrage) - Quelle der Feedback-Karte auf der
/// Startseite. TrainerName ist null, wenn das Konto der Trainer:in nicht mehr
/// da ist. SessionId führt zu <c>/dogs/{DogId}?eintrag={SessionId}</c>.
/// </summary>
public record OpenFeedbackDto(
    Guid SessionId,
    Guid DogId,
    string DogName,
    string? TrainerName,
    string Feedback,
    DateTimeOffset? FeedbackAt);

/// <summary>
/// Antwort des Besitzers auf Trainer-Feedback. Beide Felder ersetzen den
/// bisherigen Stand (null/leer = zurücknehmen), damit das Umschalten einer
/// Reaktion die Rückfrage nicht berührt und umgekehrt.
/// </summary>
public record FeedbackReplyRequest(FeedbackReaction? Reaction, string? Reply);

/// <summary>
/// Strukturierte Trainer-Bewertung einer einzelnen Übung (1-5 Sterne + optionale
/// Notiz), siehe TrainingService.SetExerciseTrainerRatingAsync.
/// </summary>
public record SetExerciseTrainerRatingRequest(int Rating, string? Note);

public record UpdateExerciseNotesRequest(string? Notes);

/// <summary>
/// Eine bereits erfasste Übung nachträglich korrigieren - Bewertung, Erfolg
/// und Notiz in einem Zug. Bis hierher ließ sich nur die Notiz ändern: wer
/// sich beim Eintragen vertippt hatte, musste den ganzen Trainingstag löschen
/// und neu erfassen.
/// </summary>
public record UpdateTrainingExerciseRequest(int Rating, bool Success, string? Notes);

public record UpdateSessionNotesRequest(string? Notes);

/// <summary>
/// Ein vom Trainer zu bewertendes Training eines betreuten Hundes: Gesamt-
/// Feedback UND alle Übungen in einer Ansicht, damit der Trainer alles auf
/// einen Blick bewerten kann. Erscheint auf der Trainerseite, bis die Trainer:in
/// es abgehakt, kommentiert oder alle Übungen bewertet hat (siehe
/// TrainerSessionQueries). HandlerName = Hundeführer, Rating je Übung = dessen Selbstbewertung.
/// </summary>
public record TrainerSessionToRateDto(
    Guid SessionId,
    Guid DogId,
    string DogName,
    string HandlerName,
    DateOnly Date,
    int DurationMinutes,
    string? TrainerFeedback,
    IReadOnlyList<TrainerSessionExerciseDto> Exercises);

public record TrainerSessionExerciseDto(
    Guid ExerciseId,
    string ExerciseName,
    int Rating,
    bool Success,
    int? TrainerRating,
    string? TrainerNote,
    string? ExerciseNameEn = null);

public record CreateTrainingExerciseRequest(
    /// <summary>
    /// Genau eines von ExerciseId/FreeTextLabel muss gesetzt sein (siehe
    /// TrainingService.Validate) - FreeTextLabel deckt spontane Spaß-/
    /// Sonstige Übungen ab, die nicht Teil des Katalogs/einer
    /// Prüfungsordnung sind.
    /// </summary>
    Guid? ExerciseId,
    int Rating,
    ExerciseDifficulty Difficulty,
    bool Success,
    string? Notes,
    /// <summary>
    /// Optionaler Bezug zu einem Wochenziel im Trainingsplan (siehe
    /// TrainingExercise.TrainingPlanItemId) - ordnet diesen Tagebucheintrag
    /// einem Plan-Ziel zu, damit dessen Fortschritt sich aus echten
    /// Trainingseinträgen statt einem separaten Haken ergibt. Die Art muss
    /// zum Plan-Ziel passen: Katalog-Übung zu Katalog-Plan-Ziel, Freitext zu
    /// Freitext-Plan-Ziel (geprüft in TrainingService.ValidatePlanItemsAsync).
    /// </summary>
    Guid? TrainingPlanItemId = null,
    string? FreeTextLabel = null);

/// <summary>
/// Ort + Uhrzeit eines Trainings setzen (nachträglich möglich) - löst die
/// automatische Wetter-Ermittlung aus.
/// </summary>
public record UpdateSessionContextRequest(
    TimeOnly? StartTime,
    double? Latitude,
    double? Longitude,
    string? LocationName,
    DogCondition? Condition = null);

/// <summary>
/// Datum eines Trainings korrigieren - Trainings werden oft erst abends oder
/// Tage später nachgetragen und landen dann auf dem falschen Tag.
///
/// Bewusst ein eigener Request und nicht Teil von
/// <see cref="UpdateSessionContextRequest"/>: das Tagebuch verschiebt einen
/// ganzen Trainingstag und hat Ort und Uhrzeit der einzelnen Einheiten dabei
/// gar nicht in der Hand - müsste es sie mitschicken, könnte es sie mit einem
/// veralteten Stand überschreiben.
/// </summary>
public record UpdateSessionDateRequest(DateOnly Date);

/// <summary>
/// Dauer eines Trainingstags korrigieren: die Minuten des GANZEN Tages, so wie
/// das Tagebuch sie in der Zeile als Summe zeigt.
/// </summary>
public record UpdateSessionDurationRequest(int DurationMinutes);

/// <summary>
/// Ein Ort, an dem schon trainiert wurde. Hundeführer trainieren fast immer an
/// denselben zwei bis fünf Plätzen - deshalb ist die Liste der letzten Orte in
/// der Praxis wertvoller als jede Suche: beim zweiten Mal genügt ein Tippen.
/// </summary>
public record RecentLocationDto(string Name, double Latitude, double Longitude, DateOnly LastUsed);

public record CreateTrainingSessionRequest(
    Guid DogId,
    DateOnly Date,
    int DurationMinutes,
    string? Notes,
    IReadOnlyList<CreateTrainingExerciseRequest> Exercises,
    TimeOnly? StartTime = null,
    double? Latitude = null,
    double? Longitude = null,
    string? LocationName = null,
    /// <summary>
    /// Verfassung des Hundes an diesem Tag. Optional; wird beim Zusammenfassen
    /// mehrerer Einträge desselben Tages nur gesetzt, wenn noch keine da ist.
    /// </summary>
    DogCondition? Condition = null,
    /// <summary>
    /// Optional vom Client vorgegebene Id (siehe ARCHITECTURE.md "Offline
    /// Architektur"): erlaubt es dem Frontend, die Id schon beim Start einer
    /// Fährtenaufnahme zu kennen und sie sofort für den zugehörigen
    /// GpsTrack zu verwenden, ohne auf die Server-Antwort warten zu müssen
    /// - wichtig für die Offline-Warteschlange, da sonst zwei voneinander
    /// abhängige Requests nicht unabhängig nachsynchronisiert werden könnten.
    /// </summary>
    Guid? Id = null,
    /// <summary>
    /// Merkzettel-Einträge des Hundes (<see cref="TrainingNote"/>), die mit diesem Training erledigt sind.
    /// Sie werden mit dem Training in einem Zug abgehakt - auch aus der Offline-Warteschlange, ohne dass die
    /// Kennung des Trainings dem Gerät bekannt sein muss. Nur Besitzer:innen haken ab; fremde oder
    /// bereits erledigte Kennungen werden übergangen.
    /// </summary>
    IReadOnlyList<Guid>? ErledigteMerkzettelIds = null,
    /// <summary>
    /// Vom Gerät vergebene Kennung dieser Anfrage (siehe <see cref="Domain.Training.TrainingExercise.ClientRequestId"/>).
    /// Anders als <c>Id</c> verhindert sie das Zusammenfassen mit der Einheit des Tages nicht. Ältere Clients kennen sie nicht.
    /// </summary>
    Guid? ClientRequestId = null,
    int? RewardFreeExercises = null);

/// <summary>Eine Übung im Verlauf eines Hundes: an wie vielen verschiedenen Tagen geübt und wann zuletzt.</summary>
public record UebungsVerlaufDto(Guid? ExerciseId, string Name, string? NameEn, int Tage, DateOnly Zuletzt);
