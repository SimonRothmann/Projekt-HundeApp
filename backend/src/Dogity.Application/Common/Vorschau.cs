namespace Dogity.Application.Common;

/// <summary>
/// Schalter für ganze Funktionsbereiche (Konfiguration <c>Vorschau:*</c>, Standard aus; siehe docs/BETRIEB.md).
/// "Vereinsleben" ist seit dem Release 2.0 überall an und dient als Notausschalter.
/// Einmal gelesen und per DI bereitgestellt - Dienste und Controller fragen hier, nicht die Konfiguration.
/// </summary>
/// <param name="Vereinsleben">Dogity 2.0 "Vereinsleben": Reiter "Verein", änderbare untere Leiste und was darauf aufbaut.</param>
public sealed record Vorschau(bool Vereinsleben);
