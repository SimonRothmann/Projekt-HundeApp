namespace Dogity.Application.Preferences;

/// <summary>
/// Die persönlichen Einstellungen, wie das Frontend sie braucht.
/// </summary>
/// <param name="Locale">Oberflächensprache, null = Vorgabe der App.</param>
/// <param name="Country">Geltungsbereich der Prüfungsordnungen, null = Vorgabe der App.</param>
/// <param name="DisabledModules">ABGEWÄHLTE Module. Leer = alles an.</param>
/// <param name="SportIds">Betriebene Sportarten. Leer = keine Einschränkung.</param>
/// <param name="FontScale">Schriftgröße der Oberfläche, null = Vorgabe ("normal").</param>
/// <param name="EmailNotifications">Ob wichtige Benachrichtigungen auch per E-Mail kommen. Vorgabe: ja.</param>
/// <param name="ReminderSessions">Erinnerung am Vortag an Gruppentermine. Vorgabe: ja.</param>
/// <param name="ReminderTracks">Erinnerung an noch nicht abgelaufene Fährten. Vorgabe: ja.</param>
/// <param name="ReminderTrainerSummary">Zusammenfassung offener Rückmeldungen (Trainer:innen). Vorgabe: ja.</param>
/// <param name="TrainerSummaryDays">Wochentage der Zusammenfassung als Bitmaske (Mo = 1 ... So = 64). Vorgabe: Sonntag.</param>
/// <param name="TrainerSummaryHour">Uhrzeit der Zusammenfassung, volle Stunde 8 bis 21 (Vereinszeit). Vorgabe: 18.</param>
/// <param name="ReminderHealth">Erinnerung an ablaufende Impfungen, fällige Entwurmung und Tierarzttermine. Vorgabe: ja.</param>
/// <param name="ReminderTrainingNotes">Erinnerung vor dem Training an den Merkzettel des Hundes. Vorgabe: ja.</param>
/// <param name="StepLengthCm">Schrittlänge in cm (40 bis 120) für die Umrechnung der Fährtenlänge in Schritte, null = Standard (75).</param>
/// <param name="ColorSafe">Farbsichere Darstellung (Ampel in Blau, Gelb, Rot) für Rot-Grün-Schwäche. Vorgabe: aus.</param>
/// <param name="TimeZone">Zeitzone des Geräts (IANA-Kennung), null = Vereinszeit (Europe/Berlin).</param>
/// <param name="ReminderTrainingDays">Trainingstag, Nachfrage zum zweiten Training und nach einer Pause. Vorgabe: ja.</param>
/// <param name="ReminderWeeklyReview">Wochenrückblick am Sonntagabend. Vorgabe: ja.</param>
/// <param name="BottomNavItems">Gewählte Einträge der unteren Leiste (siehe <see cref="Leiste"/>), null = Vorgabe.</param>
public record UserPreferenceDto(
    string? Locale,
    string? Country,
    IReadOnlyList<string> DisabledModules,
    IReadOnlyList<Guid> SportIds,
    string? FontScale,
    bool EmailNotifications = true,
    bool ReminderSessions = true,
    bool ReminderTracks = true,
    bool ReminderTrainerSummary = true,
    int TrainerSummaryDays = 64,
    int TrainerSummaryHour = 18,
    bool ReminderHealth = true,
    int? StepLengthCm = null,
    bool ReminderTrainingNotes = true,
    bool ColorSafe = false,
    string? TimeZone = null,
    IReadOnlyList<string>? BottomNavItems = null,
    bool ReminderTrainingDays = true,
    bool ReminderWeeklyReview = true);

public record UpdateModulesRequest(IReadOnlyList<string> DisabledModules);
public record UpdateSportsRequest(IReadOnlyList<Guid> SportIds);
public record UpdateLocaleRequest(string? Locale);
public record UpdateCountryRequest(string? Country);
public record UpdateFontScaleRequest(string? FontScale);
public record UpdateEmailNotificationsRequest(bool Enabled);
public record UpdateColorSafeRequest(bool Enabled);

/// <summary>Gewählte Einträge der unteren Leiste; null setzt auf die Vorgabe zurück.</summary>
public record UpdateBottomNavRequest(IReadOnlyList<string>? Items);

/// <summary>Zeitzone des Geräts als IANA-Kennung; null oder leer setzt auf die Vereinszeit zurück.</summary>
public record UpdateTimeZoneRequest(string? TimeZone);

/// <summary>Schrittlänge in cm, 40 bis 120; null setzt auf den Standard (75 cm) zurück.</summary>
public record UpdateStepLengthRequest(int? StepLengthCm);

/// <summary>
/// Alle Einstellungen der Erinnerungen auf einmal - sie gehören zusammen und werden
/// zusammen angezeigt. <paramref name="TrainerSummaryDays"/> 1 bis 127, <paramref name="TrainerSummaryHour"/> 8 bis 21.
/// <paramref name="Health"/>, <paramref name="TrainingNotes"/>, <paramref name="TrainingDays"/> und <paramref name="WeeklyReview"/> fehlen bei Geräten, die noch eine ältere Fassung der App zeigen: null lässt den Schalter, wie er ist.
/// </summary>
public record UpdateRemindersRequest(
    bool Sessions, bool Tracks, bool TrainerSummary, int TrainerSummaryDays, int TrainerSummaryHour, bool? Health = null, bool? TrainingNotes = null,
    bool? TrainingDays = null, bool? WeeklyReview = null);

/// <summary>
/// Die wählbaren Schriftgrößen. Steht hier und nicht im Service, weil auch der
/// Test dagegen prüft - und weil eine vierte Stufe eine Entscheidung ist und
/// kein Tippfehler.
/// </summary>
public static class FontScales
{
    public const string Normal = "normal";
    public const string Gross = "gross";
    public const string SehrGross = "sehr-gross";

    public static readonly IReadOnlySet<string> Alle = new HashSet<string> { Normal, Gross, SehrGross };
}

/// <param name="UsesOwnSports">
/// false = folgt der Auswahl des Menschen, true = eigene Auswahl.
/// </param>
public record UpdateDogSportsRequest(bool UsesOwnSports, IReadOnlyList<Guid> SportIds);
