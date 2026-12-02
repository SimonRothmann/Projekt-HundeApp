using Dogity.Domain.Community;

namespace Dogity.Application.Community;

public record SessionItemDto(Guid Id, Guid? ExerciseId, string? FreeText, int SortOrder, GroupTrainingExerciseDto? Exercise);

public record SessionTrainerDto(Guid UserId, string FirstName, string LastName);

/// <summary>
/// Zu- oder Absage einer Person - nur in der Trainer-Sicht gefüllt (siehe
/// <see cref="GroupTrainingSessionDto.Responses"/>).
/// </summary>
public record SessionResponseDto(Guid UserId, string FirstName, string LastName, bool IsAttending);

public record GroupTrainingSessionDto(
    Guid Id,
    Guid ClubId,
    Guid GroupId,
    string GroupName,
    GroupTrainingCategory Category,
    DateTimeOffset StartsAt,
    int DurationMinutes,
    string? Location,
    string? Notes,
    GroupTrainingSessionStatus Status,
    int PlannedMinutes,
    IReadOnlyList<SessionItemDto> Items,
    IReadOnlyList<SessionTrainerDto> Trainers,
    /// <summary>Eigene Antwort des Aufrufers: true = kommt, false = kann nicht, null = noch offen.</summary>
    bool? MyResponse,
    /// <summary>Zählung über aktive Gruppenmitglieder - für Mitglieder und Trainer:innen gleich.</summary>
    int AttendingCount,
    int DecliningCount,
    /// <summary>Noch keine Antwort - NUR für Trainer:innen, für Mitglieder 0 (sonst wäre die Gruppengröße ablesbar).</summary>
    int OpenCount,
    /// <summary>
    /// Wer zu- bzw. abgesagt hat, mit Namen - NUR für Trainer:innen des
    /// Vereins bzw. des Termins. Für Mitglieder leer: sie sehen Zahlen, keine Personen.
    /// </summary>
    IReadOnlyList<SessionResponseDto> Responses,
    /// <summary>
    /// Anzahl der Anmeldungen der Gruppe (siehe GroupRegistration) - NUR für
    /// Personen, die die Gruppe verwalten dürfen, für alle anderen 0: Wer die
    /// Anmeldungen nicht sehen darf, soll auch nicht ablesen können, wie viele es sind.
    /// </summary>
    int RegistrationCount = 0,
    /// <summary>
    /// Ob der Aufrufer diesen Termin ändern, absagen und löschen darf - dieselbe Regel, mit der
    /// der Server diese Aktionen zulässt (Trainer-Rolle im Verein UND Trainer:in der Gruppe).
    /// Die Terminliste zeigt auch Termine fremder Gruppen, in die jemand als Termin-Trainer:in
    /// eingetragen ist; für die gibt es die Knöpfe nicht, der Server antwortete 404.
    /// </summary>
    bool KannVerwalten = false,
    /// <summary>
    /// Wie viele aktive Mitglieder als anwesend abgehakt sind (Vereinsleben, hinter dem Vorschau-Schalter) -
    /// nur gefüllt, wo der Aufrufer die Anwesenheit setzen darf (Namen sehen, Termin geplant, im Zeitfenster
    /// von GroupTrainingAttendanceService.ImFenster); sonst null, dann zeigt die Oberfläche keinen Knopf.
    /// </summary>
    int? PresentCount = null,
    /// <summary>
    /// Gemeinsame Id der Serie, aus der der Termin stammt (Vereinsleben, hinter dem Vorschau-Schalter; sonst null),
    /// und wie viele geplante Termine derselben Serie noch danach kommen.
    /// </summary>
    Guid? SeriesId = null,
    int SeriesFollowingCount = 0);

/// <summary>Antwort eines Mitglieds auf einen Termin ("Ich komme" / "Kann nicht").</summary>
public record RespondToSessionRequest(bool Attending);

/// <summary>Eine Inhaltsposition: entweder ExerciseId (Baustein) ODER FreeText.</summary>
public record SessionContentInput(Guid? ExerciseId = null, string? FreeText = null);

public record CreateSessionRequest(
    Guid GroupId,
    GroupTrainingCategory Category,
    DateTimeOffset StartsAt,
    int DurationMinutes,
    string? Location,
    string? Notes,
    IReadOnlyList<Guid> TrainerUserIds,
    IReadOnlyList<SessionContentInput> Items);

public record UpdateSessionRequest(
    GroupTrainingCategory Category,
    DateTimeOffset StartsAt,
    int DurationMinutes,
    string? Location,
    string? Notes,
    IReadOnlyList<Guid> TrainerUserIds,
    IReadOnlyList<SessionContentInput> Items);

/// <summary>
/// Serien-Generator: erzeugt für jeden übergebenen Zeitpunkt einen
/// eigenständigen Termin mit gleichem Inhalt/Trainer/Ort. Das Frontend rechnet
/// „Wochentag + Uhrzeit + Zeitraum" (zeitzonen-korrekt im Browser) in die
/// konkreten <see cref="Starts"/> um.
/// </summary>
public record GenerateSeriesRequest(
    Guid GroupId,
    GroupTrainingCategory Category,
    IReadOnlyList<DateTimeOffset> Starts,
    int DurationMinutes,
    string? Location,
    IReadOnlyList<Guid> TrainerUserIds,
    IReadOnlyList<SessionContentInput> Items,
    // true = pro Termin einen frischen Mix aus der Bibliothek generieren
    // (abwechslungsreiche Serie); dann werden Items ignoriert.
    bool AutoGenerateContent = false);

/// <summary>
/// Serie ab einem Termin ändern (Vereinsleben VL6): <paramref name="StartTime"/> "HH:mm" in Vereinszeit,
/// <paramref name="DurationMinutes"/> und <paramref name="Location"/> - null = unverändert, leerer Ort =
/// Ort entfernen. Inhalte, Trainer:innen und Zu-/Absagen bleiben, wie sie sind.
/// </summary>
public record UpdateSeriesRequest(Guid FromSessionId, string? StartTime = null, int? DurationMinutes = null, string? Location = null);

/// <summary>Serie ab einem Termin absagen (Vereinsleben VL6).</summary>
public record CancelSeriesRequest(Guid FromSessionId);
