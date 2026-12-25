namespace Dogity.Infrastructure.Persistence.Seed;

public static partial class SportCatalogSeeder
{
    /// <summary>
    /// Frühere Bewertungstexte nationaler Übungen, die der Seeder durch die heutigen ersetzt. Wer eine
    /// Bewertung hier im Katalog berichtigt, trägt die alte ein - sonst bleibt sie in bestehenden
    /// Datenbanken stehen. FCI-Übungen brauchen das nicht: Deren alte Fassungen stehen in
    /// Data/fci-texte-en.json.
    /// </summary>
    private static readonly HashSet<string> AbgeloesteBewertungen =
    [
        // THS, abgelöst am 2026-12-23
        "60 m gemeinsam über vier 30 cm hohe Hürden, der Hund unmittelbar links vom Hundeführer. Wendestange im Uhrzeigersinn umlaufen.",
        "Rund 55 m durch Start-, Ziel- und fünf Streckentore. Hund und Hundeführer müssen jedes Tor in Laufrichtung durchlaufen.",
        "Zusatzgerät des Combinations-Speed-Cups: der Hund umläuft den Kreisel, während der Hundeführer außen mitläuft.",
        "Zusatzgerät des Combinations-Speed-Cups - eng gestellte Sprungfolge, die sauberes Timing zwischen Hund und Hundeführer verlangt.",
        // AGILITY, abgelöst am 2026-12-23
        "Einfachsprung mit lose aufgelegter Stange. Ein Standard-Parcours enthält mindestens 14 Hürden.",
        "Sprung durch den Reifen. Muss immer gerade angelaufen werden können.",
        "120 bis 135 cm hoch. Die farbigen Kontaktzonen müssen mit mindestens einer Pfote berührt werden.",
        "Der Hund darf die Wippe erst verlassen, wenn sie den Boden berührt hat.",
        "Zwei zu einem A gestellte Wandteile, mit Kontaktzonen an beiden Enden.",
        "Der erste Stab bleibt links vom Hund. Jeder falsche Eintritt ist eine Verweigerung; weitere Slalomfehler werden insgesamt nur einmal geahndet.",
        "Fester Tunnel. Bis zu vier Stück im Parcours, einer davon 3 bis 4 Meter lang.",
        // JAGD, abgelöst am 2026-12-23
        "Reaktion auf Schrotschüsse während der Suche im Feld (und auf dem Wasser): schussfest, leicht beeindruckt oder schussscheu. Schussscheue Hunde bestehen nicht.",
        "Ruhiges Verhalten am Stand, während geschossen wird und andere Hunde arbeiten.",
        "Der Hund folgt ohne Leine dicht bei Fuß, auch bei Wendungen und im Gelände.",
        "Der Hund bleibt beim Schuss und beim Fallen des Wildes ruhig und wartet auf das Kommando.",
    ];

    private static bool IstFruehereBewertung(string sport, string uebung, string text) =>
        AbgeloesteBewertungen.Contains(text) || FciTexteEn.Uebungen[(sport, uebung)].Any(t => t.ScoringCriteria == text);

    /// <summary>Bis 2026-12-23 hinterlegt; die FCI hat das Dokument unter neuer Nummer veröffentlicht (404).</summary>
    private const string ToteQuelleFciObedience = "https://www.fci.be/medias/OBE-REG-COB-123-20250101-en-19742.pdf";
}
