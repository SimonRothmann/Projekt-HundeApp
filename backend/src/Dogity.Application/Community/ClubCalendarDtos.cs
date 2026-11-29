namespace Dogity.Application.Community;

/// <summary>Die Arten von Einträgen im Vereinskalender (Wert von <see cref="ClubCalendarEntryDto.Art"/>).</summary>
public static class KalenderArt
{
    public const string Gruppentermin = "gruppentermin";
    public const string Vereinstermin = "vereinstermin";
    public const string Pruefung = "pruefung";
    public const string Arbeitseinsatz = "arbeitseinsatz";
}

/// <summary>
/// Ein Eintrag im Vereinskalender - nur Eckdaten, keine Starterliste, keine Helfer:innen.
/// <para>
/// Zeit: <see cref="Date"/> ist immer der Tag in Vereinszeit. Mit Uhrzeit steht der Beginn in
/// <see cref="StartsAt"/> (und, wenn bekannt, die <see cref="DurationMinutes"/>); ohne Uhrzeit (Prüfungstag ohne
/// Beginn, Arbeitseinsatz) ist <see cref="Ganztags"/> gesetzt und <see cref="StartsAt"/> leer.
/// </para>
/// </summary>
/// <param name="Titel">Gruppenname, Titel des Vereinstermins oder des Einsatzes; beim Prüfungstag leer (die Oberfläche benennt ihn).</param>
/// <param name="MyResponse">Eigene Zu-/Absage (nur Gruppen- und Vereinstermin): true = kommt, false = kann nicht, null = offen.</param>
/// <param name="Zusagen">Zahl der Zusagen - nur Vereinstermin und nur für die Verwaltung, ohne Namen.</param>
/// <param name="KannVerwalten">Ob der Aufrufer diesen Vereinstermin ändern, absagen und löschen darf.</param>
/// <param name="KannAntworten">Ob der Aufrufer zu- oder absagen kann: beim Gruppentermin nur aktive Gruppenmitglieder, nicht wer die Gruppe nur leitet.</param>
/// <param name="Ordnungen">Prüfung: die angebotenen Ordnungen.</param>
/// <param name="Meldeschluss">Prüfung: Meldeschluss, wenn gesetzt.</param>
public record ClubCalendarEntryDto(
    string Art,
    Guid Id,
    string? Titel,
    DateOnly Date,
    DateTimeOffset? StartsAt,
    int? DurationMinutes,
    bool Ganztags,
    string? Ort,
    string? Notiz,
    bool Abgesagt,
    Guid? GroupId = null,
    string? GroupName = null,
    bool? MyResponse = null,
    int? Zusagen = null,
    int? Absagen = null,
    bool KannVerwalten = false,
    bool KannAntworten = false,
    IReadOnlyList<ClubExamRegulationDto>? Ordnungen = null,
    DateOnly? Meldeschluss = null);

/// <summary>Anlegen und Ändern eines Vereinstermins.</summary>
public record SaveClubEventRequest(
    string Title,
    DateTimeOffset StartsAt,
    int DurationMinutes,
    string? Location,
    string? Notes);
