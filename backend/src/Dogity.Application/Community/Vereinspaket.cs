namespace Dogity.Application.Community;

/// <summary>Stand des Vereinspakets eines Vereins. Nur eine Auskunft: Nirgends wird deswegen etwas gesperrt.</summary>
public enum PaketStatus
{
    Keins,
    Test,
    Bezahlt,
    Abgelaufen
}

/// <summary>Die Rechenregeln des Vereinspakets als reine Funktionen (kein Datenbankzugriff, "heute" kommt hinein).</summary>
public static class Vereinspaket
{
    /// <summary>
    /// Bezahlt (heute höchstens BezahltBis), sonst Test (heute höchstens TestBis), sonst Abgelaufen (ein Datum
    /// liegt zurück), sonst Keins. <c>GiltBis</c> ist das spätere der beiden Daten - bei "Abgelaufen" also der
    /// letzte Tag, an dem es noch galt.
    /// </summary>
    public static (PaketStatus Status, DateOnly? GiltBis) Berechne(DateOnly? testBis, DateOnly? bezahltBis, DateOnly heute)
    {
        DateOnly? giltBis = (testBis, bezahltBis) switch
        {
            (null, null) => null,
            (null, { } b) => b,
            ({ } t, null) => t,
            ({ } t, { } b) => t > b ? t : b,
        };
        if (giltBis is null) return (PaketStatus.Keins, null);
        if (bezahltBis >= heute) return (PaketStatus.Bezahlt, giltBis);
        if (testBis >= heute) return (PaketStatus.Test, giltBis);
        return (PaketStatus.Abgelaufen, giltBis);
    }

    /// <summary>"+1 Jahr": ab dem späteren von heute und dem bisherigen Datum, damit eine frühe Verlängerung nichts verschenkt.</summary>
    public static DateOnly EinJahrAb(DateOnly? bezahltBis, DateOnly heute) =>
        (bezahltBis is { } b && b > heute ? b : heute).AddYears(1);
}
