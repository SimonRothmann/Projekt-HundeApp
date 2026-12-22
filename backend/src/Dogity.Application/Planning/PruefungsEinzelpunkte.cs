using Dogity.Application.Abstractions;
using Dogity.Domain.Community;
using Dogity.Domain.Planning;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Planning;

/// <summary>Eine Übung der Prüfungsordnung, wie sie am Prüfungstag galt - nur Übungen mit Punkten.</summary>
public record PruefungsUebungDto(Guid RegulationExerciseId, Guid ExerciseId, string Name, string? NameEn, int MaxPoints);

public record UebungsPunkteDto(Guid RegulationExerciseId, int Points);

/// <summary>Die Übungen zum Prüfungstag und die bisher eingetragenen Punkte (freiwillig, also nur ein Teil).</summary>
public record UebungsergebnisseDto(IReadOnlyList<PruefungsUebungDto> Uebungen, IReadOnlyList<UebungsPunkteDto> Punkte);

/// <summary>Das jüngste Ergebnis eines Hundes in einer Übung (aus den letzten 12 Monaten).</summary>
public record LetzteUebungsPunkte(DateOnly Tag, int Punkte, int MaxPunkte);

public record SetUebungsergebnisseRequest(IReadOnlyList<UebungsPunkteDto>? Punkte);

/// <summary>
/// Punkte je Übung im Prüfungsergebnis (Paket PE1): die eine Regel für Ziel und Vereinsprüfung -
/// welche Übungen es gibt, was gültig ist, wann die Summe das Gesamtergebnis füllt.
/// Speichern ist Sache des Aufrufers (Eintrag und Ziel gehen in einem Zug).
/// </summary>
public static class PruefungsEinzelpunkte
{
    /// <summary>Die Übungen mit Punkten der Fassung, die am <paramref name="tag"/> galt, je Ordnung in der Reihenfolge der Ordnung.</summary>
    public static async Task<Dictionary<Guid, List<PruefungsUebungDto>>> UebungenAsync(
        IApplicationDbContext db, IReadOnlyCollection<Guid> ordnungIds, DateOnly tag, CancellationToken ct)
    {
        var fassungen = await db.AktuelleFassungenAsync(ordnungIds, tag, ct);
        var versionIds = fassungen.Values.Select(v => v.Id).ToList();
        var zeilen = await db.RegulationExercises
            .Where(re => versionIds.Contains(re.RegulationVersionId) && re.MaxPoints > 0)
            .OrderBy(re => re.SortOrder).ThenBy(re => re.Exercise!.Name)
            .Select(re => new { re.RegulationVersionId, Dto = new PruefungsUebungDto(re.Id, re.ExerciseId, re.Exercise!.Name, re.Exercise.NameEn, re.MaxPoints) })
            .AsNoTracking()
            .ToListAsync(ct);
        return fassungen.ToDictionary(kv => kv.Key, kv => zeilen.Where(z => z.RegulationVersionId == kv.Value.Id).Select(z => z.Dto).ToList());
    }

    /// <summary>Fehlermeldung, wenn die Punkte nicht zur Fassung passen (fremde oder doppelte Übung, außerhalb 0 bis Höchstpunkte); sonst null.</summary>
    public static string? Pruefe(IReadOnlyList<PruefungsUebungDto> uebungen, IReadOnlyList<UebungsPunkteDto>? punkte)
    {
        if (punkte is null) return null;
        if (punkte.Select(p => p.RegulationExerciseId).Distinct().Count() != punkte.Count)
            return "Jede Übung darf nur einmal vorkommen.";
        foreach (var p in punkte)
        {
            var uebung = uebungen.FirstOrDefault(u => u.RegulationExerciseId == p.RegulationExerciseId);
            if (uebung is null) return "Die Übung gehört nicht zu dieser Prüfungsordnung.";
            if (p.Points < 0 || p.Points > uebung.MaxPoints) return "Die Punkte müssen bei jeder Übung zwischen 0 und dem Höchstwert liegen.";
        }
        return null;
    }

    /// <summary>Die Summe, wenn zu jeder Übung Punkte eingetragen sind - sonst null.</summary>
    public static int? SummeWennVollstaendig(IReadOnlyList<PruefungsUebungDto> uebungen, IReadOnlyList<UebungsPunkteDto> punkte) =>
        uebungen.Count > 0 && uebungen.All(u => punkte.Any(p => p.RegulationExerciseId == u.RegulationExerciseId))
            ? punkte.Sum(p => p.Points)
            : null;

    /// <summary>Macht die Zeilen am Ziel zu genau <paramref name="punkte"/>: Fehlendes wird weich gelöscht, Bestehendes angepasst, Neues angelegt.</summary>
    public static async Task ErsetzeAmZielAsync(IApplicationDbContext db, TimeProvider uhr, Guid goalId, IReadOnlyList<UebungsPunkteDto> punkte, CancellationToken ct)
    {
        var jetzt = uhr.GetUtcNow();
        var da = await db.GoalExerciseScores.Where(s => s.GoalId == goalId).ToListAsync(ct);
        foreach (var s in da)
        {
            var neu = punkte.FirstOrDefault(p => p.RegulationExerciseId == s.RegulationExerciseId);
            if (neu is null) s.DeletedAt = jetzt;
            else if (s.Points != neu.Points) { s.Points = neu.Points; s.UpdatedAt = jetzt; }
        }
        foreach (var p in punkte.Where(p => da.All(s => s.RegulationExerciseId != p.RegulationExerciseId)))
            db.GoalExerciseScores.Add(new GoalExerciseScore { GoalId = goalId, RegulationExerciseId = p.RegulationExerciseId, Points = p.Points });
    }

    public static async Task ErsetzeAmEintragAsync(IApplicationDbContext db, TimeProvider uhr, Guid eintragId, IReadOnlyList<UebungsPunkteDto> punkte, CancellationToken ct)
    {
        var jetzt = uhr.GetUtcNow();
        var da = await db.ClubExamEntryExerciseScores.Where(s => s.ClubExamEntryId == eintragId).ToListAsync(ct);
        foreach (var s in da)
        {
            var neu = punkte.FirstOrDefault(p => p.RegulationExerciseId == s.RegulationExerciseId);
            if (neu is null) s.DeletedAt = jetzt;
            else if (s.Points != neu.Points) { s.Points = neu.Points; s.UpdatedAt = jetzt; }
        }
        foreach (var p in punkte.Where(p => da.All(s => s.RegulationExerciseId != p.RegulationExerciseId)))
            db.ClubExamEntryExerciseScores.Add(new ClubExamEntryExerciseScore { ClubExamEntryId = eintragId, RegulationExerciseId = p.RegulationExerciseId, Points = p.Points });
    }

    /// <summary>
    /// Je Hund und Übung (<see cref="Exercise"/>, nicht Ordnungszeile) das jüngste Ergebnis der letzten 12 Monate
    /// aus erreichten Zielen - die Quelle für die Gewichtung im Plan und den Satz in der Prüfungsreife.
    /// </summary>
    public static async Task<Dictionary<(Guid DogId, Guid ExerciseId), LetzteUebungsPunkte>> LetzteAsync(
        IApplicationDbContext db, IReadOnlyCollection<Guid> hundIds, DateOnly heute, CancellationToken ct)
    {
        var ab = heute.AddMonths(-12);
        var ziele = await db.Goals
            .Where(g => hundIds.Contains(g.DogId) && g.Status == GoalStatus.Achieved && g.ExamDate != null && g.ExamDate >= ab)
            .Select(g => new { g.Id, g.DogId, Tag = g.ExamDate!.Value })
            .AsNoTracking().ToListAsync(ct);
        var ergebnis = new Dictionary<(Guid, Guid), LetzteUebungsPunkte>();
        if (ziele.Count == 0) return ergebnis;

        var zielIds = ziele.Select(z => z.Id).ToList();
        var punkte = await db.GoalExerciseScores.Where(s => zielIds.Contains(s.GoalId)).AsNoTracking().ToListAsync(ct);
        var zeilenIds = punkte.Select(p => p.RegulationExerciseId).Distinct().ToList();
        var zeilen = await db.RegulationExercises.Where(re => zeilenIds.Contains(re.Id))
            .Select(re => new { re.Id, re.ExerciseId, re.MaxPoints }).AsNoTracking().ToDictionaryAsync(re => re.Id, ct);
        foreach (var p in punkte)
        {
            if (!zeilen.TryGetValue(p.RegulationExerciseId, out var zeile) || zeile.MaxPoints <= 0) continue;
            var ziel = ziele.First(z => z.Id == p.GoalId);
            var schluessel = (ziel.DogId, zeile.ExerciseId);
            if (!ergebnis.TryGetValue(schluessel, out var bisher) || bisher.Tag < ziel.Tag)
                ergebnis[schluessel] = new LetzteUebungsPunkte(ziel.Tag, p.Points, zeile.MaxPoints);
        }
        return ergebnis;
    }

    /// <summary>
    /// Die Gewichtung einer Übung im Plan: Eine von Hand gesetzte (ungleich 0) gilt immer; sonst hebt ein schwaches
    /// Prüfungsergebnis die Übung an (unter 70 % wie +2, unter 80 % wie +1).
    /// </summary>
    public static int Prioritaet(int manuell, LetzteUebungsPunkte? letzte)
    {
        if (manuell != 0 || letzte is null) return manuell;
        if (letzte.Punkte * 10 < letzte.MaxPunkte * 7) return 2;
        return letzte.Punkte * 10 < letzte.MaxPunkte * 8 ? 1 : 0;
    }
}
