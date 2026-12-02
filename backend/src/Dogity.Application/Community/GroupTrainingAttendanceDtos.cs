namespace Dogity.Application.Community;

/// <summary>
/// Ein aktives Gruppenmitglied in der Anwesenheitsliste eines Termins. <paramref name="Attending"/> ist die
/// Zu-/Absage (null = noch keine Antwort), <paramref name="Present"/> ob die Trainer:in es abgehakt hat.
/// </summary>
public record AttendanceMemberDto(Guid UserId, string FirstName, string LastName, bool? Attending, bool Present);

/// <summary>
/// Die Anwesenheitsliste eines Termins. <paramref name="Saved"/>: Es wurde schon einmal gespeichert - nur dann
/// zeigt die Oberfläche den gespeicherten Stand statt der Zusager:innen als Vorauswahl.
/// </summary>
public record SessionAttendanceDto(IReadOnlyList<AttendanceMemberDto> Members, bool Saved);

public record SetAttendanceRequest(IReadOnlyList<Guid> UserIds);

/// <summary>Ein offener Vorschlag "Training ins Tagebuch übernehmen" für das Mitglied; <paramref name="Items"/> sind die Namen des Inhalts in Reihenfolge.</summary>
public record OpenAttendanceDto(
    Guid Id, string GroupName, DateTimeOffset StartsAt, int DurationMinutes, string? Location, IReadOnlyList<string> Items);

/// <summary>Bewertung wie im Eintragen-Fenster (Sammelbewertung); der Hund muss ein eigener, aktiver Hund sein.</summary>
public record TakeAttendanceIntoDiaryRequest(Guid DogId, int Rating, bool Success);
