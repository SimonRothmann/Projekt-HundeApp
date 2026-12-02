namespace Dogity.Application.Community;

/// <param name="HelperCount">Abgehakte Helfer:innen (auch ehemalige Mitglieder).</param>
/// <param name="TotalMinutes">Summe der Minuten aller Helfer:innen.</param>
public record ClubWorkEventListItemDto(Guid Id, DateOnly Date, string Title, int DurationMinutes, int HelperCount, int TotalMinutes);

/// <param name="Id">Id der Teilnahme (nicht der Person).</param>
/// <param name="Former">Die Person ist nicht mehr im Verein oder hat kein Konto mehr: Die Namen sind leer, die Anzeige schreibt "Ehemaliges Mitglied".</param>
/// <param name="Minutes">Die Minuten, die zählen: die abweichenden, sonst die Dauer des Einsatzes.</param>
/// <param name="Custom">Die Minuten weichen von der Dauer des Einsatzes ab (sind für diese Person eigens gesetzt).</param>
/// <param name="GuestId">Gesetzt bei einer Person ohne Dogity-Konto (<paramref name="Guest"/>); dann ist <paramref name="UserId"/> leer.</param>
public record ClubWorkParticipantDto(Guid Id, Guid? UserId, string FirstName, string LastName, bool Former, int Minutes, bool Custom, Guid? GuestId = null, bool Guest = false);

/// <summary>Eine Person, die zugesagt hat ("Ich helfe mit") - nur für die, die den Einsatz lesen dürfen (Verwaltung, Vorstand).</summary>
public record ClubWorkComingDto(Guid UserId, string FirstName, string LastName);

/// <param name="ComingCount">Zusagen (nur mit Vorschau-Schalter Vereinsleben, sonst 0).</param>
/// <param name="NotComingCount">Absagen ("Kann nicht"); ihre Namen gibt es nicht.</param>
/// <param name="Coming">Die Namen der Zusagen; null ohne Vorschau-Schalter.</param>
public record ClubWorkEventDto(
    Guid Id,
    Guid ClubId,
    string ClubName,
    DateOnly Date,
    string Title,
    string? Note,
    int DurationMinutes,
    IReadOnlyList<ClubWorkParticipantDto> Participants,
    int ComingCount = 0,
    int NotComingCount = 0,
    IReadOnlyList<ClubWorkComingDto>? Coming = null);

/// <param name="IsComing">true = "Ich helfe mit", false = "Kann nicht".</param>
public record ClubWorkSignupRequest(bool IsComing);

/// <param name="Hours">Soll in Stunden je Mitglied und Jahr (1-200); null = kein Soll.</param>
public record SetClubWorkTargetRequest(int? Hours);

public record SaveClubWorkEventRequest(DateOnly Date, string Title, string? Note, int DurationMinutes);

/// <param name="GuestIds">Personen ohne Konto (<see cref="ClubWorkGuestDto"/>) des Vereins.</param>
public record AddClubWorkParticipantsRequest(IReadOnlyList<Guid>? UserIds, IReadOnlyList<Guid>? GuestIds = null);

/// <param name="Minutes">Abweichende Minuten dieser Person; null = die Dauer des Einsatzes.</param>
public record SetClubWorkMinutesRequest(int? Minutes);

/// <summary>Eine Person, die sich abhaken lässt - die Auswahl im Fenster "Helfer:innen hinzufügen".</summary>
public record ClubWorkCandidateDto(Guid UserId, string FirstName, string LastName);

/// <summary>Eine Helfer:in ohne Dogity-Konto, wie die Verwaltung sie angelegt hat (Paket A2).</summary>
public record ClubWorkGuestDto(Guid Id, string FirstName, string LastName);

/// <param name="LastName">Leer, wenn nur ein Vorname bekannt ist.</param>
public record SaveClubWorkGuestRequest(string FirstName, string? LastName);

/// <param name="UserId">Das Mitglied (oder die Person mit Rolle), das die Person ohne Konto ab jetzt ist.</param>
public record AssignClubWorkGuestRequest(Guid UserId);

/// <param name="EventCount">Einsätze, bei denen die Person abgehakt ist (in der Sammelzeile: Teilnahmen aller Ehemaligen).</param>
/// <param name="Guest">Die Person hat kein Dogity-Konto.</param>
/// <param name="Met">Soll erfüllt; null, wenn der Verein kein Soll gesetzt hat.</param>
public record ClubWorkSummaryRowDto(string FirstName, string LastName, int EventCount, int Minutes, bool Guest = false, bool? Met = null);

/// <summary>
/// Die Jahresauswertung: je Person Einsätze und Minuten, nach Minuten absteigend.
/// </summary>
/// <param name="Years">Die Jahre, für die es Einsätze gibt, das neueste zuerst.</param>
/// <param name="EventCount">Einsätze des Jahres (auch ohne Helfer:innen).</param>
/// <param name="ParticipationCount">Abgehakte Teilnahmen im Jahr, alle Personen zusammen.</param>
/// <param name="Former">Eine Sammelzeile für ehemalige Mitglieder, ohne Namen; null, wenn es sie im Jahr nicht gibt.</param>
/// <param name="TargetHours">Soll in Stunden je Mitglied und Jahr; null = kein Soll. Mit Soll steht auch, wer noch nichts geleistet hat, mit 0 Minuten in der Liste.</param>
public record ClubWorkSummaryDto(
    int Year,
    IReadOnlyList<int> Years,
    int EventCount,
    int ParticipationCount,
    int TotalMinutes,
    IReadOnlyList<ClubWorkSummaryRowDto> Rows,
    ClubWorkSummaryRowDto? Former,
    int? TargetHours = null);

public record ClubMyWorkItemDto(Guid Id, DateOnly Date, string Title, int Minutes);

/// <summary>Die eigenen Einsätze eines Mitglieds mit der Summe des laufenden Jahres und dem Soll des Vereins (null = keins).</summary>
public record ClubMyWorkDto(int Year, int YearEventCount, int YearMinutes, IReadOnlyList<ClubMyWorkItemDto> Items, int? TargetHours = null);
