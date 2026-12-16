namespace Dogity.Application.Community;

/// <param name="Status">Abgeleitet aus den Daten (<see cref="Vereinspaket.Berechne"/>), wird nicht gespeichert.</param>
/// <param name="Notiz">Nur für den Betreiber.</param>
public record VereinspaketDto(
    Guid ClubId, string ClubName, PaketStatus Status, DateOnly? GiltBis, DateOnly? TestBis, DateOnly? BezahltBis,
    string? Rechnungsname, string? Rechnungsanschrift, string? RechnungsEmail, string? Notiz);

/// <summary>Was die Verwaltung des Vereins sieht: der Stand, keine Rechnungsdaten und keine Notiz.</summary>
public record VereinspaketKurzDto(PaketStatus Status, DateOnly? GiltBis);

public record SetVereinspaketRequest(
    DateOnly? TestBis, DateOnly? BezahltBis, string? Rechnungsname, string? Rechnungsanschrift, string? RechnungsEmail, string? Notiz);
