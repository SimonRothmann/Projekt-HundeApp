using System.Data.Common;
using System.Globalization;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Community;

/// <summary>
/// Terminplanung fürs Gruppentraining (siehe docs/GROUP_TRAINING_SCHEDULE.md).
/// Trainer:innen des Vereins planen/bearbeiten Termine - mit Rolle Training
/// nur die ihrer eigenen Gruppen, als Ausbildungswart:in oder Verwaltung die
/// aller Gruppen (siehe <see cref="KannGruppeTerminierenAsync"/>). Mitglieder sehen die
/// Termine ihrer Gruppen read-only. Inhalt = geordnete Bausteine und/oder
/// Freitext; mehrere zuständige Trainer:innen je Termin. Mitglieder können
/// zu- oder absagen; Namen dazu sehen nur die Trainer:innen.
/// </summary>
public class GroupTrainingScheduleService(IApplicationDbContext db, IUserLookupService userLookup, INotificationService notifications, Vorschau vorschau) : IGroupTrainingScheduleService
{
    public async Task<Result<IReadOnlyList<GroupTrainingSessionDto>>> GetClubScheduleAsync(
        Guid userId, Guid clubId, DateOnly from, DateOnly? to, Guid? groupId, GroupTrainingCategory? category, bool mineOnly, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<IReadOnlyList<GroupTrainingSessionDto>>.Failure("Keine Trainer-Berechtigung für diesen Verein.");

        var fromTs = Vereinszeit.TagesBeginn(from);
        var query = LoadSessionsQuery().Where(s => s.ClubId == clubId && s.StartsAt >= fromTs);
        if (to is { } toDate)
        {
            var toTs = Vereinszeit.TagesBeginn(toDate.AddDays(1));
            query = query.Where(s => s.StartsAt < toTs);
        }
        // Gesehen werden die Termine der Gruppen, in denen man Trainer:in ist (wer alle Gruppen
        // verwaltet, ist es in allen des Vereins) - und die, in die eine Ausbildungswart:in
        // jemanden als Termin-Trainer:in eingetragen hat.
        query = query.Where(s => db.GruppenIdsDerTrainerin(userId).Contains(s.GroupId)
            || s.Trainers.Any(t => t.UserId == userId));
        if (groupId is { } gid) query = query.Where(s => s.GroupId == gid);
        if (category is { } cat) query = query.Where(s => s.Category == cat);
        if (mineOnly) query = query.Where(s => s.Trainers.Any(t => t.UserId == userId));

        var sessions = await query.OrderBy(s => s.StartsAt).AsNoTracking().ToListAsync(ct);
        return Result<IReadOnlyList<GroupTrainingSessionDto>>.Success(await MapAsync(sessions, userId, ct));
    }

    public async Task<Result<IReadOnlyList<GroupTrainingSessionDto>>> GetMemberScheduleAsync(Guid userId, DateOnly from, CancellationToken ct = default)
    {
        var fromTs = Vereinszeit.TagesBeginn(from);
        var groupIds = await db.GroupMembers
            .Where(m => m.UserId == userId && m.Status == GroupMemberStatus.Active)
            .Select(m => m.GroupId)
            .ToListAsync(ct);

        if (groupIds.Count == 0)
            return Result<IReadOnlyList<GroupTrainingSessionDto>>.Success(Array.Empty<GroupTrainingSessionDto>());

        var sessions = await LoadSessionsQuery()
            .Where(s => groupIds.Contains(s.GroupId) && s.StartsAt >= fromTs)
            .OrderBy(s => s.StartsAt)
            .AsNoTracking()
            .ToListAsync(ct);
        return Result<IReadOnlyList<GroupTrainingSessionDto>>.Success(await MapAsync(sessions, userId, ct));
    }

    public async Task<Result<GroupTrainingSessionDto>> RespondAsync(Guid userId, Guid sessionId, bool attending, CancellationToken ct = default)
    {
        var session = await db.GroupTrainingSessions
            .Include(s => s.Group).Include(s => s.Trainers)
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);

        // Wer nicht (mehr) aktives Mitglied der Gruppe ist, bekommt dieselbe
        // Antwort wie bei einem Termin, den es nicht gibt - dass er existiert,
        // geht Fremde nichts an.
        var istMitglied = session?.Group is not null && await db.GroupMembers.AnyAsync(
            m => m.GroupId == session.GroupId && m.UserId == userId && m.Status == GroupMemberStatus.Active, ct);
        if (session is null || !istMitglied)
            return Result<GroupTrainingSessionDto>.NotFound("Termin nicht gefunden.");

        if (session.Status != GroupTrainingSessionStatus.Planned)
            return Result<GroupTrainingSessionDto>.Failure("Dieser Termin ist abgesagt.");
        var jetzt = DateTimeOffset.UtcNow;
        if (session.StartsAt <= jetzt)
            return Result<GroupTrainingSessionDto>.Failure("Der Termin hat schon begonnen.");

        // Auch entfernte Zeilen ansehen (Soft-Delete + eindeutiger Index), sonst
        // gäbe es beim zweiten Antworten ein Duplikat bzw. einen 500er.
        var (antwort, istAktiv) = await db.GroupTrainingSessionResponses
            .FindIncludingRemovedAsync(r => r.GroupTrainingSessionId == sessionId && r.UserId == userId, ct);

        // Nur eine NEUE Absage oder der Wechsel von Zusage auf Absage ist eine
        // Nachricht an die Trainer:innen wert - dieselbe Absage noch einmal zu
        // senden, meldet nichts Neues. Zusagen lösen nie eine aus.
        var meldeAbsage = !attending && (antwort is null || !istAktiv || antwort.IsAttending);

        if (antwort is null)
        {
            var neu = new GroupTrainingSessionResponse
            {
                GroupTrainingSessionId = sessionId,
                UserId = userId,
                IsAttending = attending,
                RespondedAt = jetzt
            };
            db.GroupTrainingSessionResponses.Add(neu);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is DbException { SqlState: EindeutigerIndexVerletzt })
            {
                // Zwei erste Antworten derselben Person laufen gleichzeitig ein
                // (zwei Geräte, Doppel-Tipp): Die andere war schneller, der
                // eindeutige Index weist unsere Zeile ab. Kein Fehler - wir
                // verwerfen die eigene Zeile und behandeln die Antwort wie
                // eine Änderung der gerade angelegten. Ob das eine Absage
                // meldet, hängt so vom Stand der anderen Anfrage ab: gleiche
                // Antwort, keine zweite Nachricht; Wechsel, eine.
                db.GroupTrainingSessionResponses.Remove(neu);
                var (vorhanden, _) = await db.GroupTrainingSessionResponses
                    .FindIncludingRemovedAsync(r => r.GroupTrainingSessionId == sessionId && r.UserId == userId, ct);
                if (vorhanden is null) throw;
                meldeAbsage = !attending && vorhanden.IsAttending;
                AktualisiereAntwort(vorhanden, attending, jetzt);
                await db.SaveChangesAsync(ct);
            }
        }
        else
        {
            AktualisiereAntwort(antwort, attending, jetzt);
            await db.SaveChangesAsync(ct);
        }

        if (meldeAbsage)
            await NotifyAbsageAsync(session, userId, ct);

        return Result<GroupTrainingSessionDto>.Success(await LoadDtoAsync(sessionId, userId, ct));
    }

    private static void AktualisiereAntwort(GroupTrainingSessionResponse antwort, bool attending, DateTimeOffset jetzt)
    {
        antwort.DeletedAt = null;
        antwort.IsAttending = attending;
        antwort.RespondedAt = jetzt;
        antwort.UpdatedAt = jetzt;
    }

    /// <summary>
    /// Sagt ein Mitglied ab, erfahren es die Trainer:innen des Termins; ist
    /// keine eingetragen, die aktiven Trainer:innen der Gruppe. Mit Link auf
    /// die Terminübersicht, wo die Zählung steht.
    /// </summary>
    private async Task NotifyAbsageAsync(GroupTrainingSession session, Guid userId, CancellationToken ct)
    {
        var empfaenger = session.Trainers.Select(t => t.UserId).ToList();
        if (empfaenger.Count == 0)
        {
            // Der globale Filter blendet offene Einladungen schon aus.
            empfaenger = await db.GroupTrainers.Where(t => t.GroupId == session.GroupId).Select(t => t.UserId).ToListAsync(ct);
            empfaenger.Add(session.Group!.TrainerId);
        }
        empfaenger = empfaenger.Where(id => id != userId).Distinct().ToList();
        if (empfaenger.Count == 0) return;

        var namen = await userLookup.FindByIdsAsync([userId], ct);
        var vorname = namen.TryGetValue(userId, out var n) && !string.IsNullOrWhiteSpace(n.FirstName) ? n.FirstName : null;
        var gruppe = session.Group!.Name;
        var datum = Vereinszeit.Tag(session.StartsAt);
        var text = vorname is null
            ? Meldung.Von("Ein Mitglied hat für {gruppe} am {datum} abgesagt.", ("gruppe", gruppe), ("datum", datum))
            : Meldung.Von("{name} hat für {gruppe} am {datum} abgesagt.", ("name", vorname), ("gruppe", gruppe), ("datum", datum));
        foreach (var id in empfaenger)
            await notifications.CreateAsync(id, text, "/trainer/schedule", ct);
    }

    public async Task<Result<GroupTrainingSessionDto>> CreateSessionAsync(Guid userId, Guid clubId, CreateSessionRequest request, CancellationToken ct = default, bool hinweise = true)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<GroupTrainingSessionDto>.Failure("Keine Trainer-Berechtigung für diesen Verein.");
        var error = await ValidateAsync(clubId, request.GroupId, request.TrainerUserIds, request.Items, ct);
        if (error is not null) return Result<GroupTrainingSessionDto>.Failure(error);
        if (!await KannGruppeTerminierenAsync(userId, request.GroupId, ct))
            return Result<GroupTrainingSessionDto>.Failure("Keine Berechtigung für diese Gruppe.");

        var session = new GroupTrainingSession
        {
            ClubId = clubId,
            GroupId = request.GroupId,
            Category = request.Category,
            StartsAt = request.StartsAt,
            DurationMinutes = request.DurationMinutes < 1 ? 60 : request.DurationMinutes,
            Location = Texte.NullIfBlank(request.Location),
            Notes = Texte.NullIfBlank(request.Notes),
            Status = GroupTrainingSessionStatus.Planned,
            CreatedByUserId = userId
        };
        db.GroupTrainingSessions.Add(session);
        db.GroupTrainingSessionItems.AddRange(BuildItems(session.Id, request.Items));
        db.GroupTrainingSessionTrainers.AddRange(BuildTrainers(session.Id, request.TrainerUserIds));
        await db.SaveChangesAsync(ct);
        if (hinweise && vorschau.Vereinsleben && session.StartsAt > DateTimeOffset.UtcNow)
            await HinweisAsync(clubId, session.GroupId, userId, null, HinweisArt.Neu, [session.StartsAt], ct);
        return Result<GroupTrainingSessionDto>.Success(await LoadDtoAsync(session.Id, userId, ct));
    }

    public async Task<Result<GroupTrainingSessionDto>> UpdateSessionAsync(Guid userId, Guid sessionId, UpdateSessionRequest request, CancellationToken ct = default)
    {
        var session = await db.GroupTrainingSessions
            .Include(s => s.Items).Include(s => s.Trainers)
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session is null || !await KannTerminVerwaltenAsync(userId, session, ct))
            return Result<GroupTrainingSessionDto>.NotFound("Termin nicht gefunden.");
        // Wer schon am Termin stand, aber keine Trainer:in des Vereins mehr ist, fällt still weg - neu Genannte prüft ValidateAsync.
        var bisher = session.Trainers.Select(t => t.UserId).ToList();
        var nochGueltig = await db.ClubTrainers.Where(t => t.ClubId == session.ClubId && bisher.Contains(t.UserId))
            .MitRolle(ClubRollen.Trainer).Select(t => t.UserId).ToListAsync(ct);
        var trainerIds = (request.TrainerUserIds ?? []).Except(bisher.Except(nochGueltig)).ToList();
        var error = await ValidateAsync(session.ClubId, session.GroupId, trainerIds, request.Items, ct);
        if (error is not null) return Result<GroupTrainingSessionDto>.Failure(error);

        var altBeginn = session.StartsAt;
        var altOrt = session.Location;
        session.Category = request.Category;
        session.StartsAt = request.StartsAt;
        session.DurationMinutes = request.DurationMinutes < 1 ? 60 : request.DurationMinutes;
        session.Location = Texte.NullIfBlank(request.Location);
        session.Notes = Texte.NullIfBlank(request.Notes);
        session.UpdatedAt = DateTimeOffset.UtcNow;

        db.GroupTrainingSessionItems.RemoveRange(session.Items);
        db.GroupTrainingSessionTrainers.RemoveRange(session.Trainers);
        db.GroupTrainingSessionItems.AddRange(BuildItems(session.Id, request.Items));
        db.GroupTrainingSessionTrainers.AddRange(BuildTrainers(session.Id, trainerIds));
        await db.SaveChangesAsync(ct);

        // Nur Beginn oder Ort sind für die Mitglieder eine Nachricht wert (Inhalt, Trainer:innen, Kategorie nicht).
        var beginnNeu = session.StartsAt != altBeginn;
        if (vorschau.Vereinsleben && session.Status == GroupTrainingSessionStatus.Planned
            && (beginnNeu || session.Location != altOrt)
            && (altBeginn > DateTimeOffset.UtcNow || session.StartsAt > DateTimeOffset.UtcNow))
            await HinweisAsync(session.ClubId, session.GroupId, userId, session.Id, beginnNeu ? HinweisArt.Verschoben : HinweisArt.Ort, [session.StartsAt], ct, session.Location);
        return Result<GroupTrainingSessionDto>.Success(await LoadDtoAsync(session.Id, userId, ct));
    }

    public async Task<Result> CancelSessionAsync(Guid userId, Guid sessionId, CancellationToken ct = default)
    {
        var session = await db.GroupTrainingSessions.Include(s => s.Group).FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session is null || !await KannTerminVerwaltenAsync(userId, session, ct))
            return Result.NotFound("Termin nicht gefunden.");
        // Schon abgesagt: nichts mehr zu tun - und vor allem keine zweite
        // "fällt aus"-Nachricht an dieselben Leute.
        if (session.Status == GroupTrainingSessionStatus.Cancelled) return Result.Success();

        var jetzt = DateTimeOffset.UtcNow;
        session.Status = GroupTrainingSessionStatus.Cancelled;
        session.UpdatedAt = jetzt;
        await db.SaveChangesAsync(ct);

        await HinweisAusfallAsync(session, userId, jetzt, ct);
        return Result.Success();
    }

    /// <summary>
    /// "Das Training … fällt aus." - beim Absagen und beim Löschen eines geplanten Termins.
    /// </summary>
    private async Task HinweisAusfallAsync(GroupTrainingSession session, Guid userId, DateTimeOffset jetzt, CancellationToken ct)
    {
        // Wer zugesagt hatte, plant mit dem Termin - und erfährt es, statt vor
        // verschlossener Tür zu stehen. Ein schon vergangener Termin braucht
        // keine Nachricht mehr; ebenso nicht, wer nicht mehr in der Gruppe ist.
        if (session.StartsAt > jetzt)
        {
            // Vorschau Vereinsleben: die ganze Gruppe erfährt es, wer schon abgesagt hat nicht. Sonst nur die Zusager:innen.
            var antworten = await db.GroupTrainingSessionResponses
                .Where(r => r.GroupTrainingSessionId == session.Id)
                .Select(r => new { r.UserId, r.IsAttending })
                .ToListAsync(ct);
            var ausgenommen = antworten.Where(r => !r.IsAttending).Select(r => r.UserId).ToList();
            var zugesagt = antworten.Where(r => r.IsAttending).Select(r => r.UserId).ToList();
            var empfaenger = await db.GroupMembers
                .Where(m => m.GroupId == session.GroupId && m.Status == GroupMemberStatus.Active
                    && (vorschau.Vereinsleben ? !ausgenommen.Contains(m.UserId) : zugesagt.Contains(m.UserId)))
                .Select(m => m.UserId)
                .Distinct()
                .ToListAsync(ct);
            var text = Meldung.Von(
                "Das Training {gruppe} am {datum} fällt aus.",
                ("gruppe", session.Group?.Name ?? ""), ("datum", Vereinszeit.Tag(session.StartsAt)));
            foreach (var id in empfaenger.Where(id => id != userId))
                await notifications.CreateAsync(id, text, "/", ct);
        }
    }

    public async Task<Result> DeleteSessionAsync(Guid userId, Guid sessionId, CancellationToken ct = default)
    {
        var session = await db.GroupTrainingSessions
            .Include(s => s.Group).Include(s => s.Items).Include(s => s.Trainers)
            .FirstOrDefaultAsync(s => s.Id == sessionId, ct);
        if (session is null || !await KannTerminVerwaltenAsync(userId, session, ct))
            return Result.NotFound("Termin nicht gefunden.");
        var now = DateTimeOffset.UtcNow;
        // Gelöscht ist für die Gruppe dasselbe wie abgesagt; ein schon abgesagter Termin hatte seinen Hinweis.
        // Vor dem Löschen: Danach blendet der Filter die Zu- und Absagen des Termins aus.
        if (session.Status == GroupTrainingSessionStatus.Planned)
            await HinweisAusfallAsync(session, userId, now, ct);
        session.DeletedAt = now;
        foreach (var i in session.Items) i.DeletedAt = now;
        foreach (var t in session.Trainers) t.DeletedAt = now;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<GroupTrainingSessionDto>>> GenerateSeriesAsync(Guid userId, Guid clubId, GenerateSeriesRequest request, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<IReadOnlyList<GroupTrainingSessionDto>>.Failure("Keine Trainer-Berechtigung für diesen Verein.");
        if (request.Starts is null || request.Starts.Count == 0)
            return Result<IReadOnlyList<GroupTrainingSessionDto>>.Failure("Keine Termine im Zeitraum.");
        var error = await ValidateAsync(clubId, request.GroupId, request.TrainerUserIds, request.Items, ct);
        if (error is not null) return Result<IReadOnlyList<GroupTrainingSessionDto>>.Failure(error);
        if (!await KannGruppeTerminierenAsync(userId, request.GroupId, ct))
            return Result<IReadOnlyList<GroupTrainingSessionDto>>.Failure("Keine Berechtigung für diese Gruppe.");

        var duration = request.DurationMinutes < 1 ? 60 : request.DurationMinutes;
        // Für "je Termin generieren" den Baustein-Pool der Kategorie einmal laden.
        var pool = request.AutoGenerateContent
            ? await db.GroupTrainingExercises.Where(e => e.ClubId == clubId && e.Category == request.Category).AsNoTracking().ToListAsync(ct)
            : new List<GroupTrainingExercise>();

        var createdIds = new List<Guid>();
        var serienId = Guid.NewGuid();
        // Abwechslung: was die Gruppe rund um die Serie geübt hat/übt - und beim Erzeugen kommt jeder Termin dazu.
        var verlauf = request.AutoGenerateContent
            ? await GeuebteBausteineAsync(request.GroupId, request.Starts.Min().AddDays(-KuerzlichTageDavor), request.Starts.Max().AddDays(KuerzlichTageDanach), ct)
            : [];
        foreach (var start in request.Starts.OrderBy(s => s))
        {
            var session = new GroupTrainingSession
            {
                ClubId = clubId,
                GroupId = request.GroupId,
                Category = request.Category,
                StartsAt = start,
                DurationMinutes = duration,
                Location = Texte.NullIfBlank(request.Location),
                Status = GroupTrainingSessionStatus.Planned,
                CreatedByUserId = userId,
                SeriesId = serienId
            };
            db.GroupTrainingSessions.Add(session);

            List<GroupTrainingSessionItem> items;
            if (request.AutoGenerateContent)
            {
                var gewaehlt = GroupTrainingMixGenerator.Generate(request.Category, pool, Random.Shared, KuerzlichGenutzt(verlauf, start));
                verlauf.AddRange(gewaehlt.Select(e => (start, e.Id)));
                items = gewaehlt
                    .Select((e, idx) => new GroupTrainingSessionItem { GroupTrainingSessionId = session.Id, GroupTrainingExerciseId = e.Id, SortOrder = idx })
                    .ToList();
            }
            else
                items = BuildItems(session.Id, request.Items);
            db.GroupTrainingSessionItems.AddRange(items);
            db.GroupTrainingSessionTrainers.AddRange(BuildTrainers(session.Id, request.TrainerUserIds));
            createdIds.Add(session.Id);
        }
        await db.SaveChangesAsync(ct);

        // Ein Hinweis je Mitglied für die ganze Serie, nur über die künftigen Termine.
        var kuenftig = request.Starts.Where(s => s > DateTimeOffset.UtcNow).OrderBy(s => s).ToList();
        if (vorschau.Vereinsleben && kuenftig.Count > 0)
            await HinweisAsync(clubId, request.GroupId, userId, null, kuenftig.Count == 1 ? HinweisArt.Neu : HinweisArt.Serie, kuenftig, ct);

        var sessions = await LoadSessionsQuery().Where(s => createdIds.Contains(s.Id)).OrderBy(s => s.StartsAt).AsNoTracking().ToListAsync(ct);
        return Result<IReadOnlyList<GroupTrainingSessionDto>>.Success(await MapAsync(sessions, userId, ct));
    }

    public async Task<Result<IReadOnlyList<GroupTrainingExerciseDto>>> GenerateContentAsync(Guid userId, Guid clubId, GroupTrainingCategory category, CancellationToken ct = default, Guid? groupId = null, DateTimeOffset? startsAt = null)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<IReadOnlyList<GroupTrainingExerciseDto>>.Failure("Keine Trainer-Berechtigung für diesen Verein.");

        // Abwechslung nur, wenn die Gruppe zum Verein gehört und der/die Aufrufer:in sie planen darf - sonst wie ohne Gruppe.
        IReadOnlySet<Guid>? kuerzlich = null;
        if (groupId is { } gid && await db.Groups.AnyAsync(g => g.Id == gid && g.ClubId == clubId, ct) && await KannGruppeTerminierenAsync(userId, gid, ct))
        {
            var beginn = startsAt ?? DateTimeOffset.UtcNow;
            kuerzlich = KuerzlichGenutzt(await GeuebteBausteineAsync(gid, beginn.AddDays(-KuerzlichTageDavor), beginn.AddDays(KuerzlichTageDanach), ct), beginn);
        }

        var pool = await db.GroupTrainingExercises
            .Where(e => e.ClubId == clubId && e.Category == category)
            .AsNoTracking()
            .ToListAsync(ct);

        var picked = GroupTrainingMixGenerator.Generate(category, pool, Random.Shared, kuerzlich);
        return Result<IReadOnlyList<GroupTrainingExerciseDto>>.Success(picked.Select(ToExerciseDto).ToList());
    }

    public async Task<Result<IReadOnlyList<SessionTrainerDto>>> GetClubTrainersAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.IsClubTrainerAsync(userId, clubId, ct))
            return Result<IReadOnlyList<SessionTrainerDto>>.Failure("Keine Trainer-Berechtigung für diesen Verein.");

        var ids = await db.ClubTrainers.Where(t => t.ClubId == clubId).MitRolle(ClubRollen.Trainer).Select(t => t.UserId).ToListAsync(ct);
        if (ids.Count == 0)
            return Result<IReadOnlyList<SessionTrainerDto>>.Success(Array.Empty<SessionTrainerDto>());

        var names = await userLookup.FindByIdsAsync(ids, ct);
        var list = ids
            .Select(id => names.TryGetValue(id, out var n) ? new SessionTrainerDto(id, n.FirstName, n.LastName) : new SessionTrainerDto(id, "", ""))
            .OrderBy(t => t.LastName).ThenBy(t => t.FirstName)
            .ToList();
        return Result<IReadOnlyList<SessionTrainerDto>>.Success(list);
    }

    // ---- Serie als Ganzes (Vereinsleben VL6) ----

    public async Task<Result> UpdateSeriesAsync(Guid userId, Guid seriesId, UpdateSeriesRequest request, CancellationToken ct = default)
    {
        if (!vorschau.Vereinsleben) return Result.NotFound("Serie nicht gefunden.");
        var betroffene = await LadeSerieAbAsync(userId, seriesId, request.FromSessionId, ct);
        if (betroffene is null) return Result.NotFound("Serie nicht gefunden.");

        TimeOnly? uhr = null;
        if (request.StartTime is not null)
        {
            if (!TimeOnly.TryParseExact(request.StartTime, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var u))
                return Result.Failure("Die Uhrzeit ist ungültig.");
            uhr = u;
        }
        if (request.DurationMinutes is < 1) return Result.Failure("Die Dauer muss mindestens eine Minute betragen.");
        var ortGesendet = request.Location is not null;
        var ort = Texte.NullIfBlank(request.Location);
        // 200 = Textlaengen.VereinsterminOrt (der Satz steht als Literal, damit die Übersetzungsprüfung ihn findet).
        if (ort is { Length: > Textlaengen.VereinsterminOrt })
            return Result.Failure("Der Ort darf höchstens 200 Zeichen lang sein.");
        if (betroffene.Count == 0) return Result.Success();

        var zeitNeu = false;
        var ortNeu = false;
        var jetzt = DateTimeOffset.UtcNow;
        foreach (var s in betroffene)
        {
            // Dasselbe Datum, neue Wanduhrzeit in Vereinszeit - so stimmt sie auch über die Zeitumstellung.
            var beginn = uhr is { } u ? Vereinszeit.Zeitpunkt(Vereinszeit.Tag(s.StartsAt), u) : s.StartsAt;
            if (beginn != s.StartsAt) { s.StartsAt = beginn; zeitNeu = true; }
            if (ortGesendet && s.Location != ort) { s.Location = ort; ortNeu = true; }
            if (request.DurationMinutes is { } dauer) s.DurationMinutes = dauer;
            s.UpdatedAt = jetzt;
        }
        await db.SaveChangesAsync(ct);

        // Nur Uhrzeit oder Ort sind den Mitgliedern eine Nachricht wert - und zwar eine für die ganze Serie.
        if (!zeitNeu && !ortNeu) return Result.Success();
        var erster = betroffene.OrderBy(s => s.StartsAt).First();
        var anzahl = betroffene.Count;
        var datum = Vereinszeit.Tag(erster.StartsAt);
        var zeit = Uhr(erster.StartsAt);
        // Bei genau einem Termin die Sätze der Einzeltermine (kein "1 Termine").
        var gruppe = await GruppenNameAsync(erster.GroupId, ct);
        Meldung meldung;
        if (zeitNeu && anzahl == 1)
            meldung = Meldung.Von("Verschoben: {gruppe} ist jetzt am {datum} um {zeit}.", ("gruppe", gruppe), ("datum", datum), ("zeit", zeit));
        else if (zeitNeu)
            meldung = Meldung.Von("{gruppe}: {anzahl} Termine ab {datum} jetzt um {zeit}.", ("gruppe", gruppe), ("anzahl", anzahl), ("datum", datum), ("zeit", zeit));
        else if (ort is null && anzahl == 1)
            meldung = Meldung.Von("Für {gruppe} am {datum} ist kein Ort mehr eingetragen.", ("gruppe", gruppe), ("datum", datum));
        else if (ort is null)
            meldung = Meldung.Von("{gruppe}: ab {datum} ist für {anzahl} Termine kein Ort mehr eingetragen.", ("gruppe", gruppe), ("datum", datum), ("anzahl", anzahl));
        else if (anzahl == 1)
            meldung = Meldung.Von("Neuer Ort für {gruppe} am {datum}: {ort}.", ("gruppe", gruppe), ("datum", datum), ("ort", ort));
        else
            meldung = Meldung.Von("{gruppe}: {anzahl} Termine ab {datum} an neuem Ort: {ort}.", ("gruppe", gruppe), ("anzahl", anzahl), ("datum", datum), ("ort", ort));
        await SerienHinweisAsync(erster.ClubId, erster.GroupId, userId, [], meldung, ct);
        return Result.Success();
    }

    public async Task<Result> CancelSeriesAsync(Guid userId, Guid seriesId, CancelSeriesRequest request, CancellationToken ct = default)
    {
        if (!vorschau.Vereinsleben) return Result.NotFound("Serie nicht gefunden.");
        var betroffene = await LadeSerieAbAsync(userId, seriesId, request.FromSessionId, ct);
        if (betroffene is null) return Result.NotFound("Serie nicht gefunden.");
        if (betroffene.Count == 0) return Result.Success();

        var jetzt = DateTimeOffset.UtcNow;
        foreach (var s in betroffene)
        {
            s.Status = GroupTrainingSessionStatus.Cancelled;
            s.UpdatedAt = jetzt;
        }
        await db.SaveChangesAsync(ct);

        var erster = betroffene.OrderBy(s => s.StartsAt).First();
        var anzahl = betroffene.Count;
        var datum = Vereinszeit.Tag(erster.StartsAt);
        var gruppe = await GruppenNameAsync(erster.GroupId, ct);
        Meldung meldung;
        if (anzahl == 1)
            meldung = Meldung.Von("Das Training {gruppe} am {datum} fällt aus.", ("gruppe", gruppe), ("datum", datum));
        else
            meldung = Meldung.Von("{gruppe}: {anzahl} Termine ab {datum} fallen aus.", ("gruppe", gruppe), ("anzahl", anzahl), ("datum", datum));
        // Wer alle betroffenen Termine schon abgesagt hatte, plante ohnehin nicht mit ihnen.
        await SerienHinweisAsync(erster.ClubId, erster.GroupId, userId, betroffene.Select(s => s.Id).ToList(), meldung, ct);
        return Result.Success();
    }

    /// <summary>
    /// Die geplanten, noch nicht begonnenen Termine der Serie ab dem Beginn des Starttermins (inklusive), getrackt.
    /// null, wenn es die Serie/den Termin nicht gibt oder die Gruppe nicht geplant werden darf - dieselbe Antwort.
    /// </summary>
    private async Task<List<GroupTrainingSession>?> LadeSerieAbAsync(Guid userId, Guid seriesId, Guid fromSessionId, CancellationToken ct)
    {
        var von = await db.GroupTrainingSessions.AsNoTracking().FirstOrDefaultAsync(s => s.Id == fromSessionId && s.SeriesId == seriesId, ct);
        if (von is null || !await KannTerminVerwaltenAsync(userId, von, ct)) return null;
        var jetzt = DateTimeOffset.UtcNow;
        return await db.GroupTrainingSessions
            .Where(s => s.SeriesId == seriesId && s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt >= von.StartsAt && s.StartsAt > jetzt)
            .ToListAsync(ct);
    }

    private Task<string> GruppenNameAsync(Guid groupId, CancellationToken ct) =>
        db.Groups.Where(g => g.Id == groupId).Select(g => g.Name).FirstAsync(ct);

    /// <summary>
    /// EIN Hinweis je aktivem Gruppenmitglied für eine Änderung an mehreren Terminen - nie an die handelnde
    /// Person; mit <paramref name="terminIds"/> auch nicht an Personen, die für ALLE diese Termine abgesagt haben.
    /// </summary>
    private async Task SerienHinweisAsync(Guid clubId, Guid groupId, Guid handelnde, IReadOnlyList<Guid> terminIds, Meldung meldung, CancellationToken ct)
    {
        var ids = await db.GroupMembers
            .Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Active && m.UserId != handelnde)
            .Select(m => m.UserId).Distinct().ToListAsync(ct);
        if (terminIds.Count > 0 && ids.Count > 0)
        {
            var abgesagt = (await db.GroupTrainingSessionResponses
                .Where(r => terminIds.Contains(r.GroupTrainingSessionId) && !r.IsAttending)
                .Select(r => new { r.UserId, r.GroupTrainingSessionId })
                .ToListAsync(ct))
                .GroupBy(r => r.UserId)
                .Where(g => g.Select(r => r.GroupTrainingSessionId).Distinct().Count() == terminIds.Count)
                .Select(g => g.Key)
                .ToHashSet();
            ids.RemoveAll(abgesagt.Contains);
        }
        if (ids.Count == 0) return;

        await SendeAnGruppeAsync(clubId, ids, meldung, ct);
    }

    // ---- Abwechslung im Mix-Generator (VL6) ----

    private const int KuerzlichTageDavor = 28;
    private const int KuerzlichTageDanach = 14;

    /// <summary>Bausteine (mit Beginn) der geplanten Termine einer Gruppe im Zeitraum.</summary>
    private async Task<List<(DateTimeOffset Beginn, Guid BausteinId)>> GeuebteBausteineAsync(Guid groupId, DateTimeOffset von, DateTimeOffset bis, CancellationToken ct) =>
        (await db.GroupTrainingSessions
            .Where(s => s.GroupId == groupId && s.Status == GroupTrainingSessionStatus.Planned && s.StartsAt >= von && s.StartsAt <= bis)
            .SelectMany(s => s.Items.Where(i => i.GroupTrainingExerciseId != null).Select(i => new { s.StartsAt, Id = i.GroupTrainingExerciseId!.Value }))
            .AsNoTracking()
            .ToListAsync(ct))
        .Select(x => (x.StartsAt, x.Id))
        .ToList();

    /// <summary>Was die Gruppe in den 28 Tagen vor und den 14 Tagen nach <paramref name="beginn"/> geübt hat.</summary>
    private static HashSet<Guid> KuerzlichGenutzt(IEnumerable<(DateTimeOffset Beginn, Guid BausteinId)> verlauf, DateTimeOffset beginn) =>
        verlauf.Where(v => v.Beginn >= beginn.AddDays(-KuerzlichTageDavor) && v.Beginn <= beginn.AddDays(KuerzlichTageDanach))
            .Select(v => v.BausteinId).ToHashSet();

    // ---- Hinweise an die Gruppe (Vorschau Vereinsleben) ----

    private enum HinweisArt { Neu, Serie, Verschoben, Ort }

    private static string Uhr(DateTimeOffset beginn) => Vereinszeit.Lokal(beginn).ToString("HH:mm", CultureInfo.InvariantCulture);

    /// <summary>
    /// Sagt den aktiven Mitgliedern der Gruppe Bescheid - nie der handelnden Person; mit
    /// <paramref name="terminId"/> auch nicht denen, die für diesen Termin schon abgesagt haben.
    /// Eine Abfrage für die Empfänger:innen, dann je Person eine Meldung.
    /// </summary>
    private async Task HinweisAsync(Guid clubId, Guid groupId, Guid handelnde, Guid? terminId, HinweisArt art,
        IReadOnlyList<DateTimeOffset> beginne, CancellationToken ct, string? ort = null)
    {
        var empfaenger = db.GroupMembers
            .Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Active && m.UserId != handelnde);
        if (terminId is { } id)
            empfaenger = empfaenger.Where(m => !db.GroupTrainingSessionResponses
                .Any(r => r.GroupTrainingSessionId == id && r.UserId == m.UserId && !r.IsAttending));
        var ids = await empfaenger.Select(m => m.UserId).Distinct().ToListAsync(ct);
        if (ids.Count == 0) return;

        var gruppe = await db.Groups.Where(g => g.Id == groupId).Select(g => g.Name).FirstAsync(ct);
        var datum = Vereinszeit.Tag(beginne[0]);
        Meldung meldung;
        if (art == HinweisArt.Serie)
            meldung = Meldung.Von("{gruppe}: {anzahl} neue Termine ab {datum}.", ("gruppe", gruppe), ("anzahl", beginne.Count), ("datum", datum));
        else if (art == HinweisArt.Neu)
            meldung = Meldung.Von("Neuer Termin: {gruppe} am {datum} um {zeit}.", ("gruppe", gruppe), ("datum", datum), ("zeit", Uhr(beginne[0])));
        else if (art == HinweisArt.Verschoben)
            meldung = Meldung.Von("Verschoben: {gruppe} ist jetzt am {datum} um {zeit}.", ("gruppe", gruppe), ("datum", datum), ("zeit", Uhr(beginne[0])));
        // Ohne Ort gibt es keinen Ort zu nennen: eigener Satz statt eines leeren Platzhalters.
        else if (ort is null)
            meldung = Meldung.Von("Für {gruppe} am {datum} ist kein Ort mehr eingetragen.", ("gruppe", gruppe), ("datum", datum));
        else
            meldung = Meldung.Von("Neuer Ort für {gruppe} am {datum}: {ort}.", ("gruppe", gruppe), ("datum", datum), ("ort", ort));
        await SendeAnGruppeAsync(clubId, ids, meldung, ct);
    }

    /// <summary>Kursteilnehmende gehören nicht zum Verein und haben keinen Vereinskalender: Ihr Link führt zur Startseite.</summary>
    private async Task SendeAnGruppeAsync(Guid clubId, IReadOnlyList<Guid> ids, Meldung meldung, CancellationToken ct)
    {
        var imVerein = (await db.VereinsPersonenIds(clubId).Where(id => ids.Contains(id)).ToListAsync(ct)).ToHashSet();
        foreach (var id in ids)
            await notifications.CreateAsync(id, meldung, imVerein.Contains(id) ? $"/verein/kalender?verein={clubId}" : "/dashboard", ct);
    }

    // ---- Helfer ----

    private async Task<string?> ValidateAsync(Guid clubId, Guid groupId, IReadOnlyList<Guid> trainerIds, IReadOnlyList<SessionContentInput> items, CancellationToken ct)
    {
        var groupOk = await db.Groups.AnyAsync(g => g.Id == groupId && g.ClubId == clubId, ct);
        if (!groupOk) return "Gruppe gehört nicht zu diesem Verein.";

        if (trainerIds is { Count: > 0 })
        {
            var distinct = trainerIds.Distinct().ToList();
            var count = await db.ClubTrainers.Where(t => t.ClubId == clubId && distinct.Contains(t.UserId)).MitRolle(ClubRollen.Trainer).CountAsync(ct);
            if (count != distinct.Count) return "Mindestens eine zugewiesene Trainer:in ist nicht Trainer:in dieses Vereins.";
        }

        var exerciseIds = new List<Guid>();
        foreach (var item in items ?? Array.Empty<SessionContentInput>())
        {
            var hasEx = item.ExerciseId is not null;
            var hasText = !string.IsNullOrWhiteSpace(item.FreeText);
            if (hasEx == hasText) return "Jede Inhaltsposition braucht entweder einen Baustein ODER einen Freitext.";
            if (hasEx) exerciseIds.Add(item.ExerciseId!.Value);
        }
        if (exerciseIds.Count > 0)
        {
            var distinct = exerciseIds.Distinct().ToList();
            var count = await db.GroupTrainingExercises.CountAsync(e => e.ClubId == clubId && distinct.Contains(e.Id), ct);
            if (count != distinct.Count) return "Mindestens ein Baustein gehört nicht zu diesem Verein.";
        }
        return null;
    }

    private static List<GroupTrainingSessionItem> BuildItems(Guid sessionId, IReadOnlyList<SessionContentInput>? items)
    {
        var result = new List<GroupTrainingSessionItem>();
        if (items is null) return result;
        var order = 0;
        foreach (var input in items)
        {
            var hasEx = input.ExerciseId is not null;
            var hasText = !string.IsNullOrWhiteSpace(input.FreeText);
            if (hasEx == hasText) continue; // Sicherheitsnetz (Validierung greift vorher)
            result.Add(new GroupTrainingSessionItem
            {
                GroupTrainingSessionId = sessionId,
                GroupTrainingExerciseId = input.ExerciseId,
                FreeText = hasText ? input.FreeText!.Trim() : null,
                SortOrder = order++
            });
        }
        return result;
    }

    private static List<GroupTrainingSessionTrainer> BuildTrainers(Guid sessionId, IReadOnlyList<Guid>? trainerIds) =>
        (trainerIds ?? Array.Empty<Guid>())
        .Distinct()
        .Select(id => new GroupTrainingSessionTrainer { GroupTrainingSessionId = sessionId, UserId = id })
        .ToList();

    private IQueryable<GroupTrainingSession> LoadSessionsQuery() =>
        db.GroupTrainingSessions
            .Include(s => s.Group)
            .Include(s => s.Items).ThenInclude(i => i.Exercise)
            .Include(s => s.Trainers);

    private async Task<GroupTrainingSessionDto> LoadDtoAsync(Guid sessionId, Guid callerId, CancellationToken ct)
    {
        var session = await LoadSessionsQuery().AsNoTracking().FirstAsync(s => s.Id == sessionId, ct);
        return (await MapAsync([session], callerId, ct))[0];
    }

    /// <summary>
    /// Bildet Termine auf DTOs ab. Zu- und Absagen, Gruppenmitglieder und Namen
    /// werden für ALLE Termine in je einer Abfrage geholt (kein N+1 je Termin).
    /// <paramref name="callerId"/> entscheidet über die eigene Antwort und
    /// darüber, ob Namen mitgeliefert werden.
    /// </summary>
    private async Task<IReadOnlyList<GroupTrainingSessionDto>> MapAsync(List<GroupTrainingSession> sessions, Guid callerId, CancellationToken ct)
    {
        if (sessions.Count == 0) return [];

        var sessionIds = sessions.Select(s => s.Id).ToList();
        var groupIds = sessions.Select(s => s.GroupId).Distinct().ToList();

        // Wer die Gruppe verwalten darf: wer in ihr Trainer:in ist
        // (ClubAccessQueries.GruppenTrainerinnen, dieselbe Reichweite wie
        // GetManageableGroupAsync). Eine gruppierte Abfrage für alle Gruppen
        // der Termine.
        var verwaltbareGruppen = await db.GruppenIdsDerTrainerin(callerId)
            .Where(id => groupIds.Contains(id))
            .ToListAsync(ct);

        // Namen sehen, die die Gruppe verwalten, und die Trainer:innen des
        // Termins - nicht die Mitglieder, die nur Zahlen bekommen. Auch nicht
        // eine Trainer:in mit Rolle Training, deren Gruppe es nicht ist.
        bool SiehtNamen(GroupTrainingSession s) =>
            verwaltbareGruppen.Contains(s.GroupId) || s.Trainers.Any(t => t.UserId == callerId);

        // Ändern, absagen, löschen darf, wer im Verein Trainer:in ist UND die Gruppe verwaltet
        // (KannTerminVerwaltenAsync, hier für alle Termine auf einmal). Ohne verwaltbare Gruppe
        // ist die Antwort überall nein - dann entfällt auch die Abfrage (Mitglieder-Startseite).
        var clubIds = sessions.Select(s => s.ClubId).Distinct().ToList();
        var trainerVereine = verwaltbareGruppen.Count == 0
            ? new List<Guid>()
            : await db.ClubTrainers
                .Where(t => t.UserId == callerId && clubIds.Contains(t.ClubId))
                .MitRolle(ClubRollen.Trainer)
                .Select(t => t.ClubId)
                .Distinct()
                .ToListAsync(ct);
        bool KannVerwalten(GroupTrainingSession s) =>
            trainerVereine.Contains(s.ClubId) && verwaltbareGruppen.Contains(s.GroupId);

        var anmeldungen = verwaltbareGruppen.Count == 0
            ? new Dictionary<Guid, int>()
            : await db.GroupRegistrations
                .Where(r => verwaltbareGruppen.Contains(r.GroupId))
                .GroupBy(r => r.GroupId)
                .Select(g => new { GroupId = g.Key, Anzahl = g.Count() })
                .ToDictionaryAsync(x => x.GroupId, x => x.Anzahl, ct);

        var responses = await db.GroupTrainingSessionResponses
            .Where(r => sessionIds.Contains(r.GroupTrainingSessionId))
            .Select(r => new { r.GroupTrainingSessionId, r.UserId, r.IsAttending })
            .AsNoTracking()
            .ToListAsync(ct);

        // Gezählt wird nur, wer JETZT aktives Mitglied der Gruppe ist: Wer
        // ausgetreten ist, soll die Zahl nicht mehr verfälschen, und die Basis
        // für "offen" ist die aktuelle Mitgliederzahl.
        var members = (await db.GroupMembers
            .Where(m => groupIds.Contains(m.GroupId) && m.Status == GroupMemberStatus.Active)
            .Select(m => new { m.GroupId, m.UserId })
            .AsNoTracking()
            .ToListAsync(ct))
            .GroupBy(m => m.GroupId)
            .ToDictionary(g => g.Key, g => g.Select(m => m.UserId).ToHashSet());

        var responsesBySession = responses.ToLookup(r => r.GroupTrainingSessionId);

        // Anwesenheit (Vereinsleben): nur dort zählen, wo der Knopf erscheint - wer die Namen sehen darf, im Zeitfenster.
        var jetzt = DateTimeOffset.UtcNow;
        var anwesenheitIds = vorschau.Vereinsleben
            ? sessions.Where(s => SiehtNamen(s) && GroupTrainingAttendanceService.ImFenster(s, jetzt)).Select(s => s.Id).ToList()
            : [];
        var anwesende = anwesenheitIds.Count == 0
            ? new Dictionary<Guid, List<Guid>>()
            : (await db.GroupTrainingAttendances
                .Where(a => anwesenheitIds.Contains(a.GroupTrainingSessionId))
                .Select(a => new { a.GroupTrainingSessionId, a.UserId })
                .AsNoTracking()
                .ToListAsync(ct))
                .GroupBy(a => a.GroupTrainingSessionId)
                .ToDictionary(g => g.Key, g => g.Select(a => a.UserId).ToList());

        // Serie (Vereinsleben): wie viele geplante Termine derselben Serie nach dem jeweiligen folgen.
        var serienIds = vorschau.Vereinsleben
            ? sessions.Where(s => s.SeriesId is not null).Select(s => s.SeriesId!.Value).Distinct().ToList()
            : [];
        var serienBeginne = serienIds.Count == 0
            ? Enumerable.Empty<(Guid SeriesId, DateTimeOffset StartsAt)>().ToLookup(x => x.SeriesId, x => x.StartsAt)
            : (await db.GroupTrainingSessions
                .Where(s => s.SeriesId != null && serienIds.Contains(s.SeriesId.Value) && s.Status == GroupTrainingSessionStatus.Planned)
                .Select(s => new { SeriesId = s.SeriesId!.Value, s.StartsAt })
                .AsNoTracking()
                .ToListAsync(ct))
                .ToLookup(x => x.SeriesId, x => x.StartsAt);

        var lookupIds = sessions.SelectMany(s => s.Trainers.Select(t => t.UserId)).ToList();
        foreach (var s in sessions.Where(SiehtNamen))
        {
            var aktive = members.GetValueOrDefault(s.GroupId) ?? [];
            lookupIds.AddRange(responsesBySession[s.Id].Where(r => aktive.Contains(r.UserId)).Select(r => r.UserId));
        }
        lookupIds = lookupIds.Distinct().ToList();
        IReadOnlyDictionary<Guid, UserLookupResult> names = lookupIds.Count == 0
            ? new Dictionary<Guid, UserLookupResult>()
            : await userLookup.FindByIdsAsync(lookupIds, ct);

        return sessions.Select(s =>
        {
            var aktive = members.GetValueOrDefault(s.GroupId) ?? [];
            var gezaehlt = responsesBySession[s.Id].Where(r => aktive.Contains(r.UserId)).ToList();
            var zusagen = gezaehlt.Count(r => r.IsAttending);
            var absagen = gezaehlt.Count - zusagen;
            bool? meine = responsesBySession[s.Id].FirstOrDefault(r => r.UserId == callerId)?.IsAttending;

            var liste = SiehtNamen(s)
                ? gezaehlt
                    .Select(r => names.TryGetValue(r.UserId, out var n)
                        ? new SessionResponseDto(r.UserId, n.FirstName, n.LastName, r.IsAttending)
                        : new SessionResponseDto(r.UserId, "", "", r.IsAttending))
                    .OrderBy(r => r.FirstName).ThenBy(r => r.LastName)
                    .ToList()
                : new List<SessionResponseDto>();

            // "Offen" ergäbe mit Zu- und Absagen die Mitgliederzahl der Gruppe -
            // die ist Sache der Trainer:innen, Mitglieder bekommen 0.
            var offen = SiehtNamen(s) ? Math.Max(0, aktive.Count - gezaehlt.Count) : 0;
            // Wie bei den Zu-/Absagen zählt nur, wer noch aktives Mitglied ist.
            int? anwesend = anwesenheitIds.Contains(s.Id)
                ? anwesende.GetValueOrDefault(s.Id)?.Count(aktive.Contains) ?? 0
                : null;
            var serie = vorschau.Vereinsleben ? s.SeriesId : null;
            var folgende = serie is { } sid ? serienBeginne[sid].Count(b => b > s.StartsAt) : 0;
            return ToDto(s, names, meine, zusagen, absagen, offen, liste, anmeldungen.GetValueOrDefault(s.GroupId), KannVerwalten(s), anwesend, serie, folgende);
        }).ToList();
    }

    private static GroupTrainingSessionDto ToDto(
        GroupTrainingSession s, IReadOnlyDictionary<Guid, UserLookupResult> names,
        bool? myResponse, int attending, int declining, int open, IReadOnlyList<SessionResponseDto> responses, int registrations, bool kannVerwalten, int? present = null, Guid? seriesId = null, int seriesFollowing = 0)
    {
        var items = s.Items
            .OrderBy(i => i.SortOrder)
            .Select(i => new SessionItemDto(
                i.Id, i.GroupTrainingExerciseId, i.FreeText, i.SortOrder,
                i.Exercise is null ? null : ToExerciseDto(i.Exercise)))
            .ToList();

        var trainers = s.Trainers
            .Select(t => names.TryGetValue(t.UserId, out var n)
                ? new SessionTrainerDto(t.UserId, n.FirstName, n.LastName)
                : new SessionTrainerDto(t.UserId, "", ""))
            .ToList();

        return new GroupTrainingSessionDto(
            s.Id, s.ClubId, s.GroupId, s.Group?.Name ?? "", s.Category,
            s.StartsAt, s.DurationMinutes, s.Location, s.Notes, s.Status,
            items.Sum(i => i.Exercise?.DurationMinutes ?? 0),
            items, trainers,
            myResponse, attending, declining, open, responses, registrations, kannVerwalten, present, seriesId, seriesFollowing);
    }

    private static GroupTrainingExerciseDto ToExerciseDto(GroupTrainingExercise e) =>
        new(e.Id, e.ClubId, e.Category, e.Title, e.Focus, e.DurationMinutes, e.Description, e.ExamTargets);

    /// <summary>
    /// Ob jemand für diese Gruppe Termine planen darf: mit Trainer-Rolle im
    /// Verein UND die Gruppe leitet/mit-betreut sie (Training) oder verwaltet
    /// alle Gruppen (Ausbildungswart:in, Verwaltung) - die Regel von
    /// GetManageableGroupAsync. Die Vereinszugehörigkeit der Gruppe prüft
    /// ValidateAsync.
    /// </summary>
    private async Task<bool> KannGruppeTerminierenAsync(Guid userId, Guid groupId, CancellationToken ct) =>
        await db.GetManageableGroupAsync(userId, groupId, ct) is not null;

    private async Task<bool> KannTerminVerwaltenAsync(Guid userId, GroupTrainingSession session, CancellationToken ct) =>
        await db.IsClubTrainerAsync(userId, session.ClubId, ct) && await KannGruppeTerminierenAsync(userId, session.GroupId, ct);
}
