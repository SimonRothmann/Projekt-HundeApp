namespace Dogity.Application.Common;

/// <summary>
/// Vorschau-Schalter für Funktionen, die sich auf master sammeln, aber noch nicht auf Prod
/// erscheinen sollen (Konfiguration <c>Vorschau:*</c>, Standard aus; siehe docs/BETRIEB.md).
/// Einmal gelesen und per DI bereitgestellt - Dienste und Controller fragen hier, nicht die Konfiguration.
/// </summary>
/// <param name="Vereinsleben">Dogity 2.0 "Vereinsleben": Reiter "Verein", änderbare untere Leiste und was darauf aufbaut.</param>
public sealed record Vorschau(bool Vereinsleben);
