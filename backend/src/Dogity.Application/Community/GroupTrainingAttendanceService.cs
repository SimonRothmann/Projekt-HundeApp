using System.Data.Common;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Application.Training;
using Dogity.Domain.Community;
using Dogity.Domain.Sports;
using Microsoft.EntityFrameworkCore;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Community;

/// <summary>
/// Anwesenheit im Gruppentraining (Dogity 2.0 "Vereinsleben", hinter dem Vorschau-Schalter). Die Trainer:in hakt
/// ab, wer da war; das Mitglied bekommt daraus einen Vorschlag und trägt das Training mit einem Tipp in sein
/// Tagebuch ein - nie automatisch. Trainer:innen sehen nie, was das Mitglied damit gemacht hat.
/// </summary>
public class GroupTrainingAttendanceService(
    IApplicationDbContext db, IUserLookupService userLookup, INotificationService notifications, ITrainingService training) : IGroupTrainingAttendanceService
{
    /// <summary>So viele Tage nach Beginn lässt sich die Anwesenheit setzen und der Vorschlag übernehmen.</summary>
    public const int FensterTage = 30;

    /// <summary>
    /// Ob für den Termin Anwesenheit gesetzt werden darf: geplant, ab Beginn des Termintags (Vereinszeit) bis
    /// <see cref="FensterTage"/> Tage nach Beginn. Auch die Terminliste nutzt es, um den Knopf zu zeigen.
    /// </summary>
    public static bool ImFenster(GroupTrainingSession s, DateTimeOffset jetzt) =>
        s.Status == GroupTrainingSessionStatus.Planned
        && jetzt >= Vereinszeit.TagesBeginn(Vereinszeit.Tag(s.StartsAt))
        && jetzt <= s.StartsAt.AddDays(FensterTage);

    public async Task<Result<SessionAttendanceDto>> GetAsync(Guid userId, Guid sessionId, CancellationToken ct = default)
    {
        var session = await LadeTerminAsync(userId, sessionId, ct);
        if (!session.Succeeded) return Weiter<SessionAttendanceDto>(session);
        return Result<SessionAttendanceDto>.Success(await BauListeAsync(session.Value!, ct));
    }

    public async Task<Result<SessionAttendanceDto>> SetAsync(Guid userId, Guid sessionId, IReadOnlyList<Guid> userIds, CancellationToken ct = default)
    {
        var geladen = await LadeTerminAsync(userId, sessionId, ct);
        if (!geladen.Succeeded) return Weiter<SessionAttendanceDto>(geladen);
        var session = geladen.Value!;

        var ids = (userIds ?? []).Distinct().ToList();
        var aktive = await db.GroupMembers
            .Where(m => m.GroupId == session.GroupId && m.Status == GroupMemberStatus.Active && ids.Contains(m.UserId))
            .Select(m => m.UserId).Distinct().CountAsync(ct);
        if (aktive != ids.Count)
            return Result<SessionAttendanceDto>.Failure("Anwesend sein können nur aktive Mitglieder der Gruppe.");

        // Auch entfernte Zeilen laden (Soft-Delete + eindeutiger Index): Wer wieder angehakt wird, bekommt seine Zeile
        // zurück - samt einer schon getroffenen Entscheidung, die ein Abwählen nicht rückgängig macht.
        var zeilen = await db.GroupTrainingAttendances.IgnoreQueryFilters()
            .Where(a => a.GroupTrainingSessionId == sessionId).ToListAsync(ct);
        var jetzt = DateTimeOffset.UtcNow;
        var neu = new List<Guid>();
        foreach (var zeile in zeilen)
        {
            var gewollt = ids.Contains(zeile.UserId);
            if (gewollt && zeile.DeletedAt is not null)
            {
                zeile.DeletedAt = null;
                zeile.UpdatedAt = jetzt;
            }
            else if (!gewollt && zeile.DeletedAt is null)
            {
                zeile.DeletedAt = jetzt;
                zeile.UpdatedAt = jetzt;
            }
        }
        foreach (var id in ids.Where(id => zeilen.All(z => z.UserId != id)))
        {
            db.GroupTrainingAttendances.Add(new GroupTrainingAttendance { GroupTrainingSessionId = sessionId, UserId = id, MarkedByUserId = userId });
            neu.Add(id);
        }
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is DbException { SqlState: EindeutigerIndexVerletzt })
        {
            // Zwei Trainer:innen speichern gleichzeitig dieselbe Person: Die andere war schneller.
            return Result<SessionAttendanceDto>.Failure("Die Anwesenheit wurde gerade von jemand anderem geändert. Bitte noch einmal speichern.");
        }

        // Nur eine NEU angelegte Anwesenheit ist einen Hinweis wert, und erst wenn das Training begonnen hat;
        // erneutes Speichern oder Wiederanhaken meldet nichts noch einmal.
        if (neu.Count > 0 && session.StartsAt <= jetzt)
        {
            var text = Meldung.Von("{gruppe} am {datum}: Training ins Tagebuch übernehmen?",
                ("gruppe", session.Group!.Name), ("datum", Vereinszeit.Tag(session.StartsAt)));
            foreach (var id in neu)
                await notifications.CreateAsync(id, text, "/dashboard", ct);
        }
        return Result<SessionAttendanceDto>.Success(await BauListeAsync(session, ct));
    }

    public async Task<Result<IReadOnlyList<OpenAttendanceDto>>> GetOpenAsync(Guid userId, CancellationToken ct = default)
    {
        var offene = await Offene(userId, DateTimeOffset.UtcNow)
            .Include(a => a.Session!).ThenInclude(s => s.Group)
            .Include(a => a.Session!).ThenInclude(s => s.Items).ThenInclude(i => i.Exercise)
            .AsNoTracking()
            .OrderBy(a => a.Session!.StartsAt)
            .ToListAsync(ct);
        IReadOnlyList<OpenAttendanceDto> liste = offene.Select(a => new OpenAttendanceDto(
            a.Id, a.Session!.Group?.Name ?? "", a.Session.StartsAt, a.Session.DurationMinutes, a.Session.Location,
            InhaltsNamen(a.Session))).ToList();
        return Result<IReadOnlyList<OpenAttendanceDto>>.Success(liste);
    }

    public async Task<Result> TakeIntoDiaryAsync(Guid userId, Guid attendanceId, TakeAttendanceIntoDiaryRequest request, CancellationToken ct = default)
    {
        var geladen = await LadeVorschlagAsync(userId, attendanceId, ct);
        if (!geladen.Succeeded) return Weiter(geladen);
        var vorschlag = geladen.Value!;
        var session = vorschlag.Session!;

        // Eigener, aktiver Hund: Mitbesitz zählt, betreute Hunde und archivierte nicht.
        if (!await db.IstBesitzerAsync(userId, request.DogId, ct)
            || !await db.Dogs.AnyAsync(d => d.Id == request.DogId && d.ArchivedAt == null, ct))
            return Result.NotFound("Hund nicht gefunden.");

        // Der Inhalt wird zu Freitext-Übungen (keine Verknüpfung zum Katalog); die Sammelbewertung gilt für alle.
        var uebungen = InhaltsNamen(session)
            .Select(name => new CreateTrainingExerciseRequest(
                null, request.Rating, ExerciseDifficulty.Beginner, request.Success, null,
                FreeTextLabel: Kuerze(name, Textlaengen.EigeneUebung)))
            .ToList();
        var lokal = Vereinszeit.Lokal(session.StartsAt);
        var ergebnis = await training.CreateAsync(userId, new CreateTrainingSessionRequest(
            request.DogId,
            Vereinszeit.Tag(session.StartsAt),
            Math.Clamp(session.DurationMinutes, 1, TrainingService.MaxDauerMinuten),
            $"Gruppentraining {session.Group!.Name}",
            uebungen,
            StartTime: TimeOnly.FromDateTime(lokal),
            LocationName: Kuerze(session.Location, 200),
            // Die Kennung der Anfrage verhindert bei Doppel-Tipp zwei Einträge (siehe TrainingService.CreateAsync).
            ClientRequestId: vorschlag.Id), ct);
        if (!ergebnis.Succeeded) return Weiter(ergebnis);

        vorschlag.TrainingSessionId = ergebnis.Value!.Id;
        vorschlag.DecidedAt = DateTimeOffset.UtcNow;
        vorschlag.UpdatedAt = vorschlag.DecidedAt;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> DismissAsync(Guid userId, Guid attendanceId, CancellationToken ct = default)
    {
        var geladen = await LadeVorschlagAsync(userId, attendanceId, ct);
        if (!geladen.Succeeded) return Weiter(geladen);
        var vorschlag = geladen.Value!;
        vorschlag.DecidedAt = DateTimeOffset.UtcNow;
        vorschlag.UpdatedAt = vorschlag.DecidedAt;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    // ---- Helfer ----

    /// <summary>
    /// Der Termin, wenn die Person die Zu-/Absagen mit Namen sehen darf (dieselbe Regel wie in der Terminübersicht:
    /// Trainer:in der Gruppe oder des Termins), sonst 404; außerhalb des Zeitfensters ein Fehler mit Meldung.
    /// </summary>
    private async Task<Result<GroupTrainingSession>> LadeTerminAsync(Guid userId, Guid sessionId, CancellationToken ct)
    {
        var session = await db.GroupTrainingSessions.Include(s => s.Group).Include(s => s.Trainers)
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session is null
            || !(session.Trainers.Any(t => t.UserId == userId)
                || await db.GruppenIdsDerTrainerin(userId).AnyAsync(id => id == session.GroupId, ct)))
            return Result<GroupTrainingSession>.NotFound("Termin nicht gefunden.");
        if (session.Status != GroupTrainingSessionStatus.Planned)
            return Result<GroupTrainingSession>.Failure("Dieser Termin ist abgesagt.");
        if (!ImFenster(session, DateTimeOffset.UtcNow))
            return Result<GroupTrainingSession>.Failure($"Die Anwesenheit lässt sich ab dem Tag des Termins und bis {FensterTage} Tage danach eintragen.");
        return Result<GroupTrainingSession>.Success(session);
    }

    /// <summary>Ein eigener, noch offener Vorschlag samt Termin; schon Entschiedenes ist ein Fehler, Fremdes oder Abgelaufenes 404.</summary>
    private async Task<Result<GroupTrainingAttendance>> LadeVorschlagAsync(Guid userId, Guid attendanceId, CancellationToken ct)
    {
        var vorschlag = await db.GroupTrainingAttendances
            .Include(a => a.Session!).ThenInclude(s => s.Group)
            .Include(a => a.Session!).ThenInclude(s => s.Items).ThenInclude(i => i.Exercise)
            .FirstOrDefaultAsync(a => a.Id == attendanceId && a.UserId == userId, ct);
        if (vorschlag is null)
            return Result<GroupTrainingAttendance>.NotFound("Vorschlag nicht gefunden.");
        if (vorschlag.DecidedAt is not null)
            return Result<GroupTrainingAttendance>.Failure(vorschlag.TrainingSessionId is null
                ? "Dieser Vorschlag wurde schon verworfen."
                : "Dieses Training ist schon übernommen.");
        if (!await Offene(userId, DateTimeOffset.UtcNow).AnyAsync(a => a.Id == attendanceId, ct))
            return Result<GroupTrainingAttendance>.NotFound("Vorschlag nicht gefunden.");
        return Result<GroupTrainingAttendance>.Success(vorschlag);
    }

    /// <summary>
    /// Die offenen Vorschläge: nicht entschieden, Termin geplant und begonnen, höchstens <see cref="FensterTage"/> Tage her,
    /// und die Person ist noch aktives Mitglied der Gruppe. Gelöschte Termine blendet der Filter aus.
    /// </summary>
    private IQueryable<GroupTrainingAttendance> Offene(Guid userId, DateTimeOffset jetzt) =>
        db.GroupTrainingAttendances.Where(a => a.UserId == userId && a.DecidedAt == null
            && a.Session!.Status == GroupTrainingSessionStatus.Planned
            && a.Session.StartsAt <= jetzt && a.Session.StartsAt >= jetzt.AddDays(-FensterTage)
            && db.GroupMembers.Any(m => m.GroupId == a.Session.GroupId && m.UserId == userId && m.Status == GroupMemberStatus.Active));

    private async Task<SessionAttendanceDto> BauListeAsync(GroupTrainingSession session, CancellationToken ct)
    {
        var mitglieder = await db.GroupMembers
            .Where(m => m.GroupId == session.GroupId && m.Status == GroupMemberStatus.Active)
            .Select(m => m.UserId).Distinct().ToListAsync(ct);
        var antworten = await db.GroupTrainingSessionResponses
            .Where(r => r.GroupTrainingSessionId == session.Id)
            .ToDictionaryAsync(r => r.UserId, r => r.IsAttending, ct);
        var anwesende = (await db.GroupTrainingAttendances
            .Where(a => a.GroupTrainingSessionId == session.Id).Select(a => a.UserId).ToListAsync(ct)).ToHashSet();
        var gespeichert = await db.GroupTrainingAttendances.IgnoreQueryFilters().AnyAsync(a => a.GroupTrainingSessionId == session.Id, ct);

        var namen = mitglieder.Count == 0
            ? new Dictionary<Guid, UserLookupResult>()
            : (await userLookup.FindByIdsAsync(mitglieder, ct)).ToDictionary(x => x.Key, x => x.Value);
        var liste = mitglieder
            .Select(id =>
            {
                var n = namen.GetValueOrDefault(id);
                return new AttendanceMemberDto(id, n?.FirstName ?? "", n?.LastName ?? "", antworten.TryGetValue(id, out var a) ? a : null, anwesende.Contains(id));
            })
            .OrderBy(m => m.FirstName).ThenBy(m => m.LastName)
            .ToList();
        return new SessionAttendanceDto(liste, gespeichert);
    }

    private static List<string> InhaltsNamen(GroupTrainingSession s) =>
        s.Items.OrderBy(i => i.SortOrder)
            .Select(i => i.Exercise?.Title ?? i.FreeText)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Select(n => n!.Trim())
            .ToList();

    private static string? Kuerze(string? text, int hoechstens)
    {
        var t = Texte.NullIfBlank(text);
        return t is not null && t.Length > hoechstens ? t[..hoechstens] : t;
    }

    // Einen Fehlschlag mit demselben Status (400/404) an den Aufrufer weiterreichen.
    private static Result Weiter(Result r) => r.IsNotFound ? Result.NotFound([.. r.Errors]) : Result.Failure([.. r.Errors]);

    private static Result<T> Weiter<T>(Result r) => r.IsNotFound ? Result<T>.NotFound([.. r.Errors]) : Result<T>.Failure([.. r.Errors]);
}
