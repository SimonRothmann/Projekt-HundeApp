using Dogity.Domain.Common;
using Dogity.Domain.Sports;

namespace Dogity.Domain.Planning;

public enum GoalStatus
{
    Active,
    Achieved,
    Cancelled
}

/// <summary>
/// Ein Trainingsziel für einen Hund, z.B. "BH Prüfung am 01.05.2027"
/// (siehe DATABASE.md "Zielsystem"). SportId verweist auf die Zielsportart;
/// eine konkrete Prüfungsanmeldung (Competition-Modul) ist noch nicht
/// Teil des MVP-Funktionsumfangs.
///
/// RegulationId ist optional und verweist auf die konkrete Prüfungsordnung
/// innerhalb der Sportart (z.B. "Fährte C" statt nur "Fährte") - eine
/// Sportart kann mehrere, klar unterschiedliche Prüfungsordnungen mit
/// jeweils eigener Pflichtübungsliste haben (siehe RegulationExercise).
/// Ohne Auswahl (null) generiert <see cref="TrainingPlanGenerator"/> den
/// Plan aus allen Übungen der Sportart wie zuvor - z.B. für Sportarten ohne
/// hinterlegte Prüfungsordnung.
/// </summary>
public class Goal : Entity
{
    public Guid DogId { get; set; }
    public Guid SportId { get; set; }
    public Guid? RegulationId { get; set; }
    public Regulation? Regulation { get; set; }

    public DateOnly TargetDate { get; set; }
    public GoalStatus Status { get; set; } = GoalStatus.Active;
    public string? Notes { get; set; }

    /// <summary>
    /// Ergebnis der Prüfung, sobald das Ziel erreicht ist. Erreicht heißt
    /// "bestanden" - ein eigenes Ergebnisfeld gibt es deshalb nicht; eine nicht
    /// bestandene Prüfung lässt das Ziel aktiv (mit neuem Zieldatum). Alle drei
    /// Felder sind leer bei offenen und bei früher als erreicht markierten
    /// Zielen, deren Ergebnis nie erfasst wurde (lässt sich nachtragen).
    /// </summary>
    public DateOnly? ExamDate { get; set; }
    public int? ExamScore { get; set; }
    public string? ExamNote { get; set; }

    /// <summary>
    /// Kein festes Prüfungsziel: der TrainingPlan bleibt beim Anlegen leer
    /// (kein Auto-Fill durch <see cref="TrainingPlanGenerator"/>) und der
    /// Nutzer legt Wochenübungen manuell an. RegulationId ist dann immer null.
    /// TargetDate wird trotzdem gebraucht, um den Wochenraster (Wie viele
    /// Wochen umfasst der Plan?) für die manuellen Einträge zu spannen.
    /// </summary>
    public bool IsCustom { get; set; }

    /// <summary>
    /// Konfiguration für den adaptiven Wochenplan-Generator (siehe
    /// docs/SMART_TRAINING_PLAN.md): wie viele Übungen pro Woche geplant werden
    /// (<see cref="WeeklyExerciseCount"/>) und auf wie viele Trainingstage der
    /// Woche sie verteilt werden (<see cref="TrainingDaysPerWeek"/>).
    /// <see cref="LastPlanGeneratedAt"/> merkt sich, wann der Plan zuletzt (neu)
    /// erzeugt wurde - Grundlage für die wöchentliche Neugenerierung. Die
    /// Defaults bleiben abwärtskompatibel zum bisherigen Generatorverhalten.
    /// </summary>
    public int WeeklyExerciseCount { get; set; } = 5;
    public int TrainingDaysPerWeek { get; set; } = 2;
    public DateTimeOffset? LastPlanGeneratedAt { get; set; }

    /// <summary>
    /// Gesetzt, sobald eine betreuende Trainer:in (nicht der Besitzer) den
    /// Plan bearbeitet hat. Ab dann wird der Plan NICHT mehr automatisch
    /// wöchentlich neu aufgebaut: ein von der Trainer:in aufgebauter Plan ist
    /// als Ganzes gedacht, und der Generator, der Woche für Woche die freien
    /// Plätze neu befüllt, würde diese Absicht unterlaufen.
    ///
    /// Einzelne manuelle Einträge waren schon vorher geschützt (siehe
    /// PlanItemSource) - hier geht es um den Plan als Ganzes.
    ///
    /// Der Besitzer kann die automatische Anpassung wieder einschalten
    /// (GoalService.SetPlanAutoRegenerationAsync) - es ist sein Hund.
    /// </summary>
    public Guid? PlanManagedByTrainerId { get; set; }

    public TrainingPlan? TrainingPlan { get; set; }
}

/// <summary>
/// Punkte einer einzelnen Übung im Prüfungsergebnis eines Ziels (Paket PE1). Freiwillig:
/// Es gibt nur Zeilen für die Übungen, die jemand eingetragen hat. Die Übung ist die der Fassung,
/// die am Prüfungstag galt (<see cref="RegulationExercise"/>), nicht die Übung des Katalogs.
/// </summary>
public class GoalExerciseScore : Entity
{
    public Guid GoalId { get; set; }
    public Guid RegulationExerciseId { get; set; }
    public int Points { get; set; }
}
