using Dogity.Domain.Training;

namespace Dogity.Application.Stats;

public record WeeklyActivityDto(string Week, int Count);

public record DogStatsDto(
    Guid DogId,
    string DogName,
    int SessionCount,
    int SessionsLast30d,
    int ActiveGoals,
    double? AvgRating30d,
    int PlanItemsCompleted,
    int PlanItemsTotal);

public record DashboardStatsDto(
    IReadOnlyList<WeeklyActivityDto> WeeklyActivity,
    IReadOnlyList<DogStatsDto> PerDog);

/// <summary>
/// Kennzahlen pro Übung eines Hundes - Grundlage der lokalen (rein
/// regelbasierten) Stärken-/Schwächen-Analyse: schwächste Übung zuerst
/// (aufsteigend nach <see cref="AvgRating"/>).
/// </summary>
public record DogExerciseStatDto(
    string ExerciseName,
    int Count,
    double AvgRating,
    /// <summary>Anteil erfolgreicher Durchgänge, 0..1.</summary>
    double SuccessRate,
    /// <summary>
    /// Bewertungstrend: Ø der jüngeren Hälfte minus Ø der älteren Hälfte der
    /// Durchgänge (positiv = Verbesserung). Null bei zu wenigen Durchgängen
    /// (unter 4), um Zufallsschwankungen nicht als Trend zu deuten.
    /// </summary>
    double? RatingTrend,
    DateOnly LastTrained,
    /// <summary>Englischer Katalogname der Übung - null bei Freitext und ohne englische Bezeichnung.</summary>
    string? ExerciseNameEn = null);

/// <summary>
/// Ein ausgewerteter Fährten-Ablauf für die Entwicklungsansicht.
/// Achtung: gemessen wird die Linie des HUNDEFÜHRERS (siehe GpsTrackEvaluator).
/// </summary>
public record DogTrackRunDto(
    DateOnly Date,
    double AvgDeviationMeters,
    double OnTrackPercent,
    int ArticlesFound,
    int ArticlesTotal,
    int UnexplainedStops);

/// <summary>Nach welchem Merkmal Winkel in der Entwicklung zusammengefasst werden; ein spitzer Winkel zählt in seiner Richtung UND bei "spitz".</summary>
public enum CornerGroup
{
    Left,
    Right,
    Sharp
}

/// <summary>
/// Wie sauber ein Hund eine Art Winkel abgelaufen ist: Reached = Zahl der erreichten Winkel der
/// Gruppe, CleanPercent = Anteil davon ohne Überschießen (ganze Prozent). Keine Note, nur Häufigkeit.
/// </summary>
public record DogTrackCornerGroupDto(CornerGroup Group, int Reached, int CleanPercent);

/// <summary>
/// Fundquote eines Materials: Rated = Zahl der bewerteten Gegenstände aus diesem Material,
/// FoundPercent = Anteil davon, den der Hund verwiesen oder aufgenommen hat (ganze Prozent).
/// </summary>
public record DogTrackMaterialDto(string Material, int Rated, int FoundPercent);

/// <summary>
/// Wie oft der Hund Verleitungen gehalten hat: Reached = Zahl der erreichten Verleitungen der angezeigten
/// Abläufe, Held = davon gehalten (der Hund blieb auf der Linie). Keine Note, nur Häufigkeit.
/// </summary>
public record DogTrackDistractionsDto(int Reached, int Held);

/// <summary>Nach welchem Merkmal der Bedingungen die Abläufe in Gruppen geteilt werden.</summary>
public enum ConditionFeature
{
    Surface,
    Ground,
    Temperature,
    Wind,
    Age
}

/// <summary>Welche Kennzahl ein Satz unter "Was auffällt" vergleicht.</summary>
public enum ConditionMetric
{
    Deviation,
    FoundRate
}

/// <summary>
/// Eine Gruppe der Bedingungen. Key: bei Untergrund und Bodenzustand der deutsche Begriff, sonst die Kennung
/// des Bereichs (z. B. "5-15" für Temperatur; die Beschriftung setzt die Oberfläche). Runs = Zahl der Abläufe,
/// AvgDeviationMeters = Ø ihrer Abweichungen. FoundPercent = Fundquote der bewerteten Gegenstände, CleanCornerPercent =
/// Anteil sauberer Winkel - je null, wenn es dafür zu wenige Angaben gibt.
/// </summary>
public record DogTrackConditionGroupDto(string Key, int Runs, double AvgDeviationMeters, int? FoundPercent, int? CleanCornerPercent);

public record DogTrackConditionFeatureDto(ConditionFeature Feature, IReadOnlyList<DogTrackConditionGroupDto> Groups);

/// <summary>
/// Ein beschreibender Befund: im Merkmal liegt die Kennzahl in der besten Gruppe bei BestValue, in der schwächsten
/// bei WorstValue (Abweichung in Metern, Fundquote in Prozent). Die Oberfläche setzt den Satz zusammen.
/// </summary>
public record DogTrackConditionNoteDto(
    ConditionFeature Feature, ConditionMetric Metric, string BestKey, double BestValue, string WorstKey, double WorstValue);

/// <summary>Die Bedingungen der Fährten der letzten 365 Tage (siehe <see cref="StatsService.BerechneBedingungen"/>).</summary>
public record DogTrackConditionsDto(
    IReadOnlyList<DogTrackConditionFeatureDto> Features,
    IReadOnlyList<DogTrackConditionNoteDto> Notes);

/// <summary>
/// Fährten-Entwicklung eines Hundes: die jüngsten ausgewerteten Abläufe
/// (chronologisch aufsteigend) plus Trend nach demselben Muster wie
/// <see cref="DogExerciseStatDto.RatingTrend"/> - jüngere gegen ältere Hälfte,
/// erst ab 4 Abläufen, damit Ausreißer nicht als Trend gelten.
/// </summary>
public record DogTrackStatsDto(
    IReadOnlyList<DogTrackRunDto> Runs,
    /// <summary>Negativ = Abweichung sinkt = Verbesserung.</summary>
    double? DeviationTrend,
    /// <summary>Positiv = mehr Zeit auf der Fährte = Verbesserung.</summary>
    double? OnTrackTrend,
    /// <summary>
    /// Winkel der angezeigten Abläufe nach links / rechts / spitz; Gruppen mit weniger als
    /// <see cref="StatsService.MinErreichteWinkel"/> erreichten Winkeln fehlen.
    /// </summary>
    IReadOnlyList<DogTrackCornerGroupDto> CornerGroups,
    /// <summary>
    /// Fundquote je Material über die bewerteten Gegenstände der angezeigten Abläufe; Materialien mit
    /// weniger als <see cref="StatsService.MinGegenstaendeJeMaterial"/> bewerteten Gegenständen fehlen.
    /// </summary>
    IReadOnlyList<DogTrackMaterialDto> MaterialGroups,
    /// <summary>
    /// Verleitungen der angezeigten Abläufe; null, solange weniger als
    /// <see cref="StatsService.MinErreichteVerleitungen"/> erreicht wurden.
    /// </summary>
    DogTrackDistractionsDto? Distractions = null,
    /// <summary>Vergleich nach Bedingungen über 365 Tage; null, solange kein Merkmal mindestens zwei Gruppen füllt.</summary>
    DogTrackConditionsDto? Conditions = null);

/// <summary>
/// Was die Verfassung des Hundes mit seinen Bewertungen zu tun hat.
///
/// Zwei Blickwinkel, weil sie zwei verschiedene Fragen beantworten:
/// <see cref="ByCondition"/> - "wie fällt die Bewertung aus, wenn er abgelenkt
/// war?"; <see cref="ByPrecedingDays"/> - "was macht es, wenn schon zwei Tage
/// hintereinander trainiert wurde?". Das Zweite sieht man im Alltag nicht,
/// weil niemand seine Trainingstage im Kopf zusammenzählt.
/// </summary>
public record DogConditionStatsDto(
    IReadOnlyList<ConditionRatingDto> ByCondition,
    IReadOnlyList<TrainingDensityDto> ByPrecedingDays,
    /// <summary>Einheiten mit angegebener Verfassung - Grundlage der Aussagekraft.</summary>
    int SessionsWithCondition,
    int SessionsTotal);

public record ConditionRatingDto(
    DogCondition Condition,
    int SessionCount,
    /// <summary>Ø Selbstbewertung der Übungen dieser Einheiten; null ohne Übungen.</summary>
    double? AvgRating,
    /// <summary>Anteil erfolgreicher Übungen, 0..1; null ohne Übungen.</summary>
    double? SuccessRate);

/// <summary>
/// Bewertungen gruppiert danach, wie viele Tage unmittelbar davor schon
/// trainiert wurde.
/// </summary>
/// <param name="PrecedingTrainingDays">
/// 0 = am Vortag Pause, 1 = ein Trainingstag davor, 2 = zwei oder mehr am Stück.
/// </param>
/// <param name="TiredOrStressedShare">
/// Anteil der Einheiten, in denen der Hund müde oder gestresst war (0..1);
/// null, solange in dieser Gruppe keine Verfassung angegeben wurde.
/// </param>
public record TrainingDensityDto(
    int PrecedingTrainingDays,
    int SessionCount,
    double? AvgRating,
    double? TiredOrStressedShare);
