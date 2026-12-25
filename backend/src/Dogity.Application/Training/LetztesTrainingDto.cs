namespace Dogity.Application.Training;

/// <summary>Das jüngste Training eines Hundes für die Startseite.</summary>
public record LetztesTrainingDto(Guid SessionId, DateOnly Date, IReadOnlyList<LetzteUebungDto> Exercises);

/// <summary>Übung im jüngsten Training; bei Freitext ohne <paramref name="ExerciseId"/>, der Name ist dann der Freitext.</summary>
public record LetzteUebungDto(Guid? ExerciseId, string Name, string? NameEn);
