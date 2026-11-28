namespace Dogity.Application.Preferences;

/// <summary>
/// Die wählbaren Einträge der unteren Leiste am Telefon (Home und Profil stehen immer da und gehören
/// nicht dazu). Spiegel: frontend/src/lib/leiste.ts. Welche davon die Person tatsächlich sieht, hängt an
/// Rollen und Modulen und entscheidet das Frontend - der Server prüft nur die Schlüssel.
/// </summary>
public static class Leiste
{
    /// <summary>In der festen Reihenfolge der Leiste; so wird auch gespeichert.</summary>
    public static readonly IReadOnlyList<string> Waehlbar = ["hunde", "verein", "trainer", "statistiken", "admin"];

    /// <summary>Sechs Einträge sind die Obergrenze der Leiste, zwei davon fest.</summary>
    public const int MaxWaehlbar = 4;

    /// <summary>Liste in die Spalte. Null = Vorgabe, leerer Text = bewusst nur die festen Einträge.</summary>
    public static string? Speichern(IReadOnlyList<string>? eintraege) =>
        eintraege is null ? null : string.Join(',', eintraege);

    public static IReadOnlyList<string>? Lesen(string? gespeichert) =>
        gespeichert is null ? null : gespeichert.Length == 0 ? [] : gespeichert.Split(',');
}
