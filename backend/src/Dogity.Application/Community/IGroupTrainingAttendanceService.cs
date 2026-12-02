using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>Anwesenheit im Gruppentraining und ihre Übernahme ins Tagebuch (siehe <see cref="GroupTrainingAttendanceService"/>).</summary>
public interface IGroupTrainingAttendanceService
{
    /// <summary>Die Mitglieder der Gruppe mit Antwort und Anwesenheit. Nur wer die Namen zum Termin sehen darf, sonst 404.</summary>
    Task<Result<SessionAttendanceDto>> GetAsync(Guid userId, Guid sessionId, CancellationToken ct = default);

    /// <summary>Setzt die Menge der Anwesenden; Neue bekommen einen Hinweis, sobald der Termin begonnen hat.</summary>
    Task<Result<SessionAttendanceDto>> SetAsync(Guid userId, Guid sessionId, IReadOnlyList<Guid> userIds, CancellationToken ct = default);

    /// <summary>Die eigenen, noch nicht entschiedenen Vorschläge.</summary>
    Task<Result<IReadOnlyList<OpenAttendanceDto>>> GetOpenAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Legt über den TrainingService den Tagebucheintrag an und schließt den Vorschlag.</summary>
    Task<Result> TakeIntoDiaryAsync(Guid userId, Guid attendanceId, TakeAttendanceIntoDiaryRequest request, CancellationToken ct = default);

    Task<Result> DismissAsync(Guid userId, Guid attendanceId, CancellationToken ct = default);
}
