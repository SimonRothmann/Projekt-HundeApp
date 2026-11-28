using Dogity.Application.Common;

namespace Dogity.Application.Preferences;

public interface IPreferenceService
{
    Task<Result<UserPreferenceDto>> GetAsync(Guid userId, CancellationToken ct = default);
    Task<Result> UpdateModulesAsync(Guid userId, UpdateModulesRequest request, CancellationToken ct = default);
    Task<Result> UpdateSportsAsync(Guid userId, UpdateSportsRequest request, CancellationToken ct = default);
    Task<Result> UpdateLocaleAsync(Guid userId, UpdateLocaleRequest request, CancellationToken ct = default);

    /// <summary>
    /// Merkt sich die Sprache, in der jemand das Konto anlegt - sie gilt für Mails und
    /// Push, bis die Person sie im Profil ändert. Nimmt nur Sprachen an, die der Server
    /// schreiben kann (<see cref="Sprachen"/>); alles andere ist kein Fehler, es wird
    /// nur nichts gespeichert (keine Zeile angelegt). Gibt die gespeicherte Sprache
    /// zurück, sonst null.
    /// </summary>
    Task<string?> SetRegistrationLocaleAsync(Guid userId, string? locale, CancellationToken ct = default);

    /// <summary>
    /// Setzt den Geltungsbereich der Prüfungsordnungen. Getrennt von der
    /// Sprache - siehe <see cref="Dogity.Domain.Preferences.UserPreference.Country"/>.
    /// </summary>
    Task<Result> UpdateCountryAsync(Guid userId, UpdateCountryRequest request, CancellationToken ct = default);

    /// <summary>
    /// Setzt die Schriftgröße der Oberfläche. Unbekannte Stufen werden
    /// abgelehnt - siehe <see cref="Dogity.Domain.Preferences.UserPreference.FontScale"/>.
    /// </summary>
    Task<Result> UpdateFontScaleAsync(Guid userId, UpdateFontScaleRequest request, CancellationToken ct = default);

    /// <summary>
    /// Schaltet "Wichtiges auch per E-Mail" ein oder aus - siehe
    /// <see cref="Dogity.Domain.Preferences.UserPreference.EmailNotifications"/>.
    /// </summary>
    Task<Result> UpdateEmailNotificationsAsync(Guid userId, UpdateEmailNotificationsRequest request, CancellationToken ct = default);

    /// <summary>Farbsichere Darstellung ein-/ausschalten, siehe <see cref="Dogity.Domain.Preferences.UserPreference.ColorSafe"/>.</summary>
    Task<Result> UpdateColorSafeAsync(Guid userId, UpdateColorSafeRequest request, CancellationToken ct = default);

    /// <summary>Gewählte Einträge der unteren Leiste speichern (null = Vorgabe), siehe <see cref="Leiste"/>.</summary>
    Task<Result> UpdateBottomNavAsync(Guid userId, UpdateBottomNavRequest request, CancellationToken ct = default);

    /// <summary>
    /// Merkt sich die Zeitzone des Geräts (IANA-Kennung) - siehe <see cref="Dogity.Domain.Preferences.UserPreference.TimeZone"/>.
    /// Unbekannte Kennungen werden abgelehnt; leer stellt die Vereinszeit wieder her.
    /// </summary>
    Task<Result> UpdateTimeZoneAsync(Guid userId, UpdateTimeZoneRequest request, CancellationToken ct = default);

    /// <summary>
    /// Setzt die Schrittlänge für die Umrechnung der Fährtenlänge in Schritte. Erlaubt sind
    /// 40 bis 120 cm; null stellt den Standard wieder her.
    /// </summary>
    Task<Result> UpdateStepLengthAsync(Guid userId, UpdateStepLengthRequest request, CancellationToken ct = default);

    /// <summary>
    /// Speichert, welche Erinnerungen (Glocke + Push) kommen und - für Trainer:innen - an welchen
    /// Wochentagen und um wie viel Uhr die Zusammenfassung offener Rückmeldungen. Prüft Maske
    /// (1 bis 127) und Stunde (8 bis 21).
    /// </summary>
    Task<Result> UpdateRemindersAsync(Guid userId, UpdateRemindersRequest request, CancellationToken ct = default);

    /// <summary>
    /// Die Sportarten, die für diesen Hund tatsächlich gelten - Auswahl des
    /// Hundes, sonst die des Menschen, sonst alle.
    /// </summary>
    Task<Result<IReadOnlyList<Guid>>> GetEffectiveDogSportsAsync(Guid userId, Guid dogId, CancellationToken ct = default);

    /// <summary>
    /// Dasselbe für mehrere Hunde in wenigen Abfragen (Startseite). Hunde ohne Zugriff
    /// fehlen im Ergebnis, statt einen Fehler für alle zu machen.
    /// </summary>
    Task<Result<IReadOnlyDictionary<Guid, IReadOnlyList<Guid>>>> GetEffectiveSportsForDogsAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, CancellationToken ct = default);

    Task<Result> UpdateDogSportsAsync(Guid userId, Guid dogId, UpdateDogSportsRequest request, CancellationToken ct = default);
}
