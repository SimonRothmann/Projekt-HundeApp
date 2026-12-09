using Dogity.Domain.Common;

namespace Dogity.Domain.Tracking;

/// <summary>
/// Eine Aufzeichnung, bei der eine bereits gelegte Fährte (<see cref="GpsTrack"/>)
/// mit dem Hund abgelaufen wurde - separat von der ursprünglichen
/// Legeaufzeichnung, damit beide Linien zum Vergleich nebeneinander
/// dargestellt werden können. Ein GpsTrack kann mehrere Abläufe haben
/// (z.B. Wiederholungsversuche).
/// </summary>
public class GpsWalkRun : Entity
{
    public Guid TrackId { get; set; }
    public GpsTrack? Track { get; set; }

    public double? LengthMeters { get; set; }
    public string? Comment { get; set; }

    /// <summary>Woher die Linie stammt: vom Handy aufgezeichnet oder aus einer GPX-Datei (Hunde-GPS) übernommen.</summary>
    public WalkRunSource Source { get; set; } = WalkRunSource.Recorded;

    // ---- Auswertung (siehe GpsTrackEvaluator) ----
    // Persistiert, damit Trend-Auswertungen nicht sämtliche GPS-Punkte laden
    // müssen. Null = noch nicht ausgewertet (Altbestand vor dem Backfill).

    /// <summary>
    /// Mittlere Abweichung der HUNDEFÜHRER-Linie von der gelegten Fährte in
    /// Metern. Bewusst nicht "Abweichung des Hundes": das Gerät läuft am
    /// Hundeführer, der Hund kann im Radius der Fährtenleine ausscheren, ohne
    /// dass sich das hier zeigt (siehe Stockungen als Ergänzung).
    /// </summary>
    public double? AvgDeviationMeters { get; set; }
    public double? MaxDeviationMeters { get; set; }

    /// <summary>Anteil der Ablaufpunkte innerhalb der "auf Fährte"-Schwelle (0-100).</summary>
    public double? OnTrackPercent { get; set; }

    public int? ArticlesFound { get; set; }
    public int? ArticlesTotal { get; set; }

    public DateTimeOffset? EvaluatedAt { get; set; }

    /// <summary>
    /// Mit welchem Stand der Auswertung (<c>GpsTrackEvaluator.AktuelleVersion</c>) die Werte
    /// berechnet wurden. 0 = vor Winkel und Schenkeln; der Backfill rechnet alles unter der
    /// aktuellen Version beim nächsten Start neu.
    /// </summary>
    public int EvaluationVersion { get; set; }

    // ---- Nur Mantrailing (am Lauf, weil jeder Versuch anders ausgeht) ----

    /// <summary>
    /// Wurde die Person gefunden? Null = nicht angegeben. Bei einem Negativ-Trail
    /// (<see cref="GpsTrack.NegativeTrail"/>) heißt true: Der Hund hat korrekt
    /// angezeigt, dass niemand da ist - ein eigenes Feld dafür gäbe es nur doppelt.
    /// </summary>
    public bool? PersonFound { get; set; }

    /// <summary>Anzeigeverhalten an der Person; bei einem Negativ-Trail ohne Bedeutung.</summary>
    public TrailIndication? Indication { get; set; }

    public ICollection<GpsWalkPoint> Points { get; set; } = new List<GpsWalkPoint>();

    public ICollection<GpsWalkStop> Stops { get; set; } = new List<GpsWalkStop>();

    // Nur Fährte (siehe FaehrtenGeometrie); beim Mantrailing leer.
    public ICollection<GpsWalkRunLeg> Legs { get; set; } = new List<GpsWalkRunLeg>();

    public ICollection<GpsWalkRunCorner> Corners { get; set; } = new List<GpsWalkRunCorner>();

    // Nur Fährte: die Verleitungen der Legung und wie der Ablauf damit umging (siehe GpsWalkRunDistraction).
    public ICollection<GpsWalkRunDistraction> Distractions { get; set; } = new List<GpsWalkRunDistraction>();

    // Nur Fährte: die Angaben der Hundeführer:in je Gegenstand (verwiesen, aufgenommen, überlaufen).
    public ICollection<GpsWalkRunArticle> Articles { get; set; } = new List<GpsWalkRunArticle>();
}

/// <summary>
/// Herkunft eines Ablaufs (siehe <see cref="GpsWalkRun.Source"/>). Recorded = 0, damit bestehende
/// Abläufe ohne Umrechnung gültig bleiben.
/// </summary>
public enum WalkRunSource
{
    Recorded = 0,
    GpxImport = 1
}

/// <summary>
/// Wie der Hund beim Mantrailing die gefundene Person anzeigt (Anzeigeverhalten).
/// </summary>
public enum TrailIndication
{
    Barking,
    SittingInFront,
    StandingInFront,
    LyingInFront,
    ReturnIndication,
    Other
}

/// <summary>
/// Fachliche Einordnung eines erkannten Halts während des Ablaufs.
/// </summary>
public enum WalkStopKind
{
    /// <summary>Halt fernab jedes Markers - das eigentliche Warnsignal.</summary>
    Unexplained,
    /// <summary>Halt an einem Gegenstand = Verweisen (erwünscht).</summary>
    Indication,
    /// <summary>Halt an Leckerlipot/Verleitung - erklärt und neutral.</summary>
    Explained,
    /// <summary>
    /// Halt an einem Winkel der Fährte: Der Hund arbeitet den Winkel aus, fachlich normal und
    /// neutral. Am Ende angehängt, damit gespeicherte Werte gültig bleiben.
    /// </summary>
    AtCorner
}

/// <summary>
/// Ein erkannter Halt während eines Ablaufs: Der Hundeführer bleibt stehen,
/// weil der Hund verweist, frisst oder sucht. Fängt genau das ab, was die
/// reine Positionsabweichung nicht sieht (Hund schert im Leinenradius aus und
/// kommt zurück, ohne dass sich das Gerät bewegt).
/// </summary>
public class GpsWalkStop : Entity
{
    public Guid WalkRunId { get; set; }
    public GpsWalkRun? WalkRun { get; set; }

    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public int DurationSeconds { get; set; }
    public WalkStopKind Kind { get; set; }

    /// <summary>Label des erklärenden Markers, falls vorhanden (für die Anzeige).</summary>
    public string? MarkerLabel { get; set; }
}

/// <summary>
/// Ein einzelner GPS-Punkt eines Ablauf-Versuchs (siehe <see cref="GpsWalkRun"/>).
/// </summary>
public class GpsWalkPoint : Entity, IGeoPoint
{
    public Guid WalkRunId { get; set; }
    public GpsWalkRun? WalkRun { get; set; }

    public double Latitude { get; set; }
    public double Longitude { get; set; }
    public DateTimeOffset Timestamp { get; set; }
    public double? Accuracy { get; set; }

    /// <summary>
    /// Senkrechter Abstand dieses Punkts zur Linie der gelegten Fährte in
    /// Metern (siehe GpsTrackEvaluator). Persistiert, damit die Karte die
    /// Ablauf-Linie ohne Neuberechnung abschnittsweise einfärben kann.
    /// Null = noch nicht ausgewertet.
    /// </summary>
    public double? DeviationMeters { get; set; }
}
