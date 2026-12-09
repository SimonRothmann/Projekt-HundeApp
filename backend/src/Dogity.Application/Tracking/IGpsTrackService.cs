using Dogity.Application.Common;

namespace Dogity.Application.Tracking;

public interface IGpsTrackService
{
    Task<Result<IReadOnlyList<GpsTrackDto>>> GetByTrainingSessionAsync(Guid userId, Guid trainingSessionId, CancellationToken ct = default);
    /// <summary>
    /// Die noch wartenden Spuren der Hunde <paramref name="dogIds"/> (Einheiten von <paramref name="einheitenAb"/>
    /// bis <paramref name="einheitenBis"/>): ohne Ablauf und noch innerhalb der Frist
    /// (<see cref="Ablauffristen.NochZuSuchen"/>), nur mit ihrer Legung - ohne Abläufe, Halte, Winkel und
    /// Gegenstände. Hunde ohne Zugriff bleiben stillschweigend außen vor. Für die Startseite, die so in
    /// wenigen Abfragen für alle Hunde bekommt, was sonst je Einheit eine volle Fährtenabfrage kostete.
    /// </summary>
    Task<Result<IReadOnlyList<WartendeSpurDto>>> GetWartendeAsync(Guid userId, IReadOnlyCollection<Guid> dogIds, DateOnly einheitenAb, DateOnly einheitenBis, DateTimeOffset jetzt, CancellationToken ct = default);
    Task<Result<GpsTrackDto>> CreateAsync(Guid userId, CreateGpsTrackRequest request, CancellationToken ct = default);
    Task<Result<GpsWalkRunDto>> AddWalkRunAsync(Guid userId, Guid trackId, CreateGpsWalkRunRequest request, CancellationToken ct = default);
    /// <summary>
    /// Berechnet die Auswertung eines Ablaufs neu (Abweichung, Gegenstände,
    /// Stockungen) - z.B. nachdem Marker-Typen korrigiert wurden.
    /// </summary>
    Task<Result<GpsWalkRunDto>> EvaluateWalkRunAsync(Guid userId, Guid trackId, Guid walkRunId, CancellationToken ct = default);

    /// <summary>Ersetzt die vom Handy aufgezeichnete Linie eines Ablaufs durch die Spur eines Hunde-GPS (GPX).</summary>
    Task<Result<GpsWalkRunDto>> ReplaceWalkRunPointsAsync(Guid userId, Guid trackId, Guid walkRunId, ReplaceGpsWalkRunPointsRequest request, CancellationToken ct = default);

    Task<Result<GpsWalkRunAngabenDto>> UpdateWalkRunAsync(Guid userId, Guid trackId, Guid walkRunId, UpdateGpsWalkRunRequest request, CancellationToken ct = default);
    /// <summary>Ändert die Trail-Angaben einer Mantrailing-Spur (Alter, Doppelblind, Negativ-Trail, Geruchsartikel).</summary>
    Task<Result<GpsTrackAngabenDto>> UpdateTrailAsync(Guid userId, Guid trackId, UpdateGpsTrailRequest request, CancellationToken ct = default);

    /// <summary>
    /// Stellt "Verdeckt absuchen" bei einer Fährte ein (DoubleBlind): nur solange noch kein Ablauf
    /// existiert, mit den Rechten des Bearbeitens.
    /// </summary>
    Task<Result<GpsTrackAngabenDto>> UpdateVerdecktAsync(Guid userId, Guid trackId, UpdateGpsVerdecktRequest request, CancellationToken ct = default);

    /// <summary>Trägt das Ergebnis eines Mantrailing-Laufs ein (Person gefunden, Anzeigeverhalten).</summary>
    Task<Result<GpsWalkRunAngabenDto>> UpdateTrailRunAsync(Guid userId, Guid trackId, Guid walkRunId, UpdateGpsTrailRunRequest request, CancellationToken ct = default);

    /// <summary>Trägt das Material eines Gegenstands ein oder entfernt es (nur Fährte, nur Marker der Art Gegenstand).</summary>
    Task<Result<GpsPointDto>> UpdateMarkerAsync(Guid userId, Guid trackId, Guid pointId, UpdateGpsMarkerRequest request, CancellationToken ct = default);

    /// <summary>
    /// Löscht einen manuellen Marker einer gespeicherten Spur (Fährte oder Trail) samt den Angaben je
    /// Gegenstand und wertet vorhandene Abläufe neu aus. Automatische Punkte sind nicht löschbar.
    /// </summary>
    Task<Result> DeleteMarkerAsync(Guid userId, Guid trackId, Guid pointId, CancellationToken ct = default);

    /// <summary>
    /// Trägt zu den Gegenständen eines Fährten-Ablaufs ein, ob der Hund sie verwiesen, aufgenommen
    /// oder überlaufen hat. Nur die genannten Gegenstände ändern sich; null entfernt die Angabe.
    /// </summary>
    Task<Result<GpsWalkRunDto>> UpdateWalkRunArticlesAsync(Guid userId, Guid trackId, Guid walkRunId, IReadOnlyList<UpdateGpsWalkRunArticleRequest> request, CancellationToken ct = default);

    /// <summary>Nimmt eine Fährte aus der Entwicklung des Hundes heraus oder wieder hinein.</summary>
    Task<Result<GpsTrackAngabenDto>> UpdateStatsAsync(Guid userId, Guid trackId, UpdateGpsTrackStatsRequest request, CancellationToken ct = default);

    /// <summary>
    /// Setzt oder entfernt die Prüfungsstufe einer Fährte (nur Spurart Fährte; gleiche Rechte wie die Entwicklungs-Angabe).
    /// </summary>
    Task<Result<GpsTrackAngabenDto>> UpdatePruefungsstufeAsync(Guid userId, Guid trackId, UpdateGpsPruefungsstufeRequest request, CancellationToken ct = default);

    /// <summary>
    /// Holt das Wetter zu Lege- und Suchzeitpunkt (neu). Für Bestandsfährten,
    /// die vor der Wetter-Anbindung aufgezeichnet wurden - Ort und Zeit stecken
    /// bereits in den Punkten, es muss also nichts eingetippt werden.
    /// </summary>
    Task<Result<GpsTrackDto>> RefreshWeatherAsync(Guid userId, Guid trackId, CancellationToken ct = default);

    Task<Result> DeleteAsync(Guid userId, Guid trackId, CancellationToken ct = default);
}
