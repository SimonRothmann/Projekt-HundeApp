using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Learning;
using Dogity.Application.Notifications;
using Dogity.Application.Preferences;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Notifications;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Account;

/// <inheritdoc />
public class AccountDataService(IApplicationDbContext db, IUserLookupService userLookup, INotificationService notifications) : IAccountDataService
{
    private const string ExportHinweis =
        "Auskunft nach Art. 15 und 20 DSGVO. Diese Datei enthält alles, was Dogity zu deinem Konto " +
        "gespeichert hat. Sie ist für dich bestimmt - wer sie hat, kennt deine Trainingsorte und " +
        "deine aufgezeichneten Wege.";

    private static readonly string[] WochentagNamen = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

    /// <summary>Die Wochentage der Bitmaske als Namen - die Auskunft soll ohne Wörterbuch lesbar sein.</summary>
    private static List<string> Wochentage(int maske) =>
        WochentagNamen.Where((_, i) => (maske & (1 << i)) != 0).ToList();

    public async Task<Result<AccountExportDto>> ExportAsync(Guid userId, CancellationToken ct = default)
    {
        var stammdaten = (await userLookup.FindByIdsAsync([userId], ct)).GetValueOrDefault(userId);
        if (stammdaten is null) return Result<AccountExportDto>.NotFound("Konto nicht gefunden.");

        // Bewusst NICHT enthalten: die Anmeldungen zu Gruppen (GroupRegistration),
        // die diese Person verwaltet. Eine Trainer:in verwaltet sie, ist aber nicht die Betroffene - Namen
        // und Telefonnummern der Kursteilnehmenden sind fremde Daten und gehören
        // nicht in ihre Auskunft nach Art. 15/20 DSGVO. Nur die Anmeldungen, die die Person selbst über den
        // Einladungslink mit ihrem Konto verknüpft hat (LinkedUserId), stehen in ihrer Auskunft - ohne Telefon und Notiz.

        // Hunde, an denen dieser Mensch beteiligt ist - auch die geteilten.
        var besitz = await db.DogOwners
            .Where(o => o.UserId == userId)
            .Select(o => new { o.DogId, o.Role, o.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var hundeIds = besitz.Select(b => b.DogId).Distinct().ToList();

        var hunde = await db.Dogs.Where(d => hundeIds.Contains(d.Id)).AsNoTracking().ToListAsync(ct);
        var mitBild = await db.DogImages.Where(i => hundeIds.Contains(i.DogId)).Select(i => i.DogId).ToListAsync(ct);

        // Trainings: die selbst erfassten. Einheiten, die ein Mitbesitzer zum
        // selben Hund eingetragen hat, sind dessen Eintrag und stehen in
        // dessen Auskunft.
        var einheiten = await db.TrainingSessions.Where(s => s.UserId == userId).AsNoTracking().ToListAsync(ct);
        var einheitIds = einheiten.Select(s => s.Id).ToList();
        var trainingsuebungen = await db.TrainingExercises
            .Where(x => einheitIds.Contains(x.TrainingSessionId))
            .AsNoTracking()
            .ToListAsync(ct);

        var pausen = await db.DogPauses.Where(p => hundeIds.Contains(p.DogId)).AsNoTracking().ToListAsync(ct);
        var gesundheit = await db.DogHealthRecords.Where(r => hundeIds.Contains(r.DogId)).AsNoTracking().ToListAsync(ct);
        // Eigene Merkzettel-Einträge; einer, dessen Verfasser:in nicht mehr da ist, gehört dem Hund (und damit den
        // Übrigen). Die Übung steht als Name da, nicht als Kennung.
        var merkzettel = await db.TrainingNotes
            .Where(n => hundeIds.Contains(n.DogId) && (n.UserId == userId || n.UserId == null))
            .Select(n => new { n.DogId, n.Text, n.ExerciseId, n.Goal, n.TargetDate, n.TargetTime, n.DoneAt, n.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var rhythmen = await db.DogTrainingRhythms.Where(r => hundeIds.Contains(r.DogId)).AsNoTracking().ToListAsync(ct);
        var pruefungsmeldungen = await db.ClubExamEntries
            .Where(e => e.MemberUserId == userId)
            .Select(e => new { e.Id, e.Exam!.Date, Verein = e.Exam.Club!.Name, Ordnung = e.Regulation!.Name, e.DogId, e.Result, e.Score, e.ResultNote })
            .AsNoTracking()
            .ToListAsync(ct);

        var arbeitseinsaetze = await db.ClubWorkParticipations
            .Where(p => p.UserId == userId)
            .Select(p => new { p.Event!.Date, Verein = p.Event.Club!.Name, p.Event.Title, Minuten = p.Minutes ?? p.Event.DurationMinutes })
            .AsNoTracking()
            .ToListAsync(ct);

        var arbeitszusagen = await db.ClubWorkSignups
            .Where(s => s.UserId == userId)
            .Select(s => new { Verein = s.Event!.Club!.Name, s.Event.Title, s.Event.Date, s.IsComing, s.RespondedAt })
            .AsNoTracking()
            .ToListAsync(ct);

        // Die eigenen Stammdaten der Vereinsliste (VL8); bei Angehörigen der Name des Hauptmitglieds, beim Hauptmitglied "Hauptmitglied".
        var vereinsdaten = await db.ClubMemberRecords
            .Where(r => r.UserId == userId)
            .Select(r => new
            {
                Verein = r.Club!.Name, r.MemberNumber, r.JoinedOn, r.LeftOn, r.FamilyHeadId, r.Note,
                Beitraege = db.ClubMemberFees.Where(f => f.RecordId == r.Id).Select(f => f.Year).ToList(),
                HatAngehoerige = db.ClubMemberRecords.Any(a => a.FamilyHeadId == r.Id),
            })
            .AsNoTracking()
            .ToListAsync(ct);
        var hauptIds = vereinsdaten.Where(d => d.FamilyHeadId != null).Select(d => d.FamilyHeadId!.Value).ToList();
        var hauptmitglieder = hauptIds.Count == 0
            ? []
            : await db.ClubMemberRecords.Where(r => hauptIds.Contains(r.Id))
                .Select(r => new { r.Id, r.UserId, r.FirstName, r.LastName }).AsNoTracking().ToListAsync(ct);
        var hauptKonten = await userLookup.FindByIdsAsync(
            hauptmitglieder.Where(h => h.UserId != null).Select(h => h.UserId!.Value).ToList(), ct);

        var vereinstermine = await db.ClubEventResponses
            .Where(r => r.UserId == userId)
            .Select(r => new { Verein = r.Event!.Club!.Name, r.Event.Title, r.Event.StartsAt, r.IsAttending, r.RespondedAt })
            .AsNoTracking()
            .ToListAsync(ct);

        var mitteilungen = await db.ClubAnnouncements
            .Where(a => a.CreatedByUserId == userId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new { Verein = a.Club!.Name, Gruppe = a.Group == null ? null : a.Group.Name, a.Title, a.Body, a.IsImportant, a.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var anwesenheiten = await db.GroupTrainingAttendances
            .Where(a => a.UserId == userId)
            .Select(a => new { Gruppe = a.Session!.Group!.Name, a.Session.StartsAt, Uebernommen = a.TrainingSessionId != null })
            .AsNoTracking()
            .ToListAsync(ct);

        var kursanmeldungen = await db.GroupRegistrations
            .Where(r => r.LinkedUserId == userId)
            .OrderByDescending(r => r.RegisteredAt)
            .Select(r => new { Verein = db.Clubs.Where(c => c.Id == r.Group!.ClubId).Select(c => c.Name).FirstOrDefault(), Gruppe = r.Group!.Name, r.RegisteredAt, r.DogName })
            .AsNoTracking()
            .ToListAsync(ct);

        var ziele = await db.Goals.Where(g => hundeIds.Contains(g.DogId)).AsNoTracking().ToListAsync(ct);
        var zielIds = ziele.Select(z => z.Id).ToList();
        var plaene = await db.TrainingPlans.Where(p => zielIds.Contains(p.GoalId)).AsNoTracking().ToListAsync(ct);
        var zielPunkte = await db.GoalExerciseScores.Where(s => zielIds.Contains(s.GoalId))
            .Select(s => new { s.GoalId, s.RegulationExerciseId, s.Points })
            .AsNoTracking().ToListAsync(ct);
        var meldungIds = pruefungsmeldungen.Select(m => m.Id).ToList();
        var meldungPunkte = await db.ClubExamEntryExerciseScores.Where(s => meldungIds.Contains(s.ClubExamEntryId))
            .Select(s => new { s.ClubExamEntryId, s.RegulationExerciseId, s.Points })
            .AsNoTracking().ToListAsync(ct);
        var zielSportIds = ziele.Select(z => z.SportId).Distinct().ToList();
        var zielSportarten = await db.Sports.IgnoreQueryFilters().Where(s => zielSportIds.Contains(s.Id))
            .ToDictionaryAsync(s => s.Id, s => s.Name, ct);
        var zielOrdnungIds = ziele.Where(z => z.RegulationId != null).Select(z => z.RegulationId!.Value).Distinct().ToList();
        var ordnungen = await db.Regulations.IgnoreQueryFilters().Where(r => zielOrdnungIds.Contains(r.Id))
            .ToDictionaryAsync(r => r.Id, r => r.Name, ct);
        var planIds = plaene.Select(p => p.Id).ToList();
        var planUebungen = await db.TrainingPlanItems
            .Where(i => planIds.Contains(i.TrainingPlanId))
            .AsNoTracking()
            .ToListAsync(ct);

        // Einzelpunkte zeigen auf die Zeile der Prüfungsordnung; auch eine inzwischen gelöschte behält ihren Namen.
        var ordnungsZeilenIds = zielPunkte.Select(p => p.RegulationExerciseId)
            .Concat(meldungPunkte.Select(p => p.RegulationExerciseId)).Distinct().ToList();
        var ordnungsZeilen = await db.RegulationExercises.IgnoreQueryFilters()
            .Where(re => ordnungsZeilenIds.Contains(re.Id))
            .ToDictionaryAsync(re => re.Id, re => re.ExerciseId, ct);

        // Übungsnamen für alles in einem Zug - sonst stünden im Export nur
        // Kennnummern, und "verständliche Form" wäre verfehlt.
        var uebungIds = trainingsuebungen.Where(x => x.ExerciseId is not null).Select(x => x.ExerciseId!.Value)
            .Concat(planUebungen.Where(i => i.ExerciseId is not null).Select(i => i.ExerciseId!.Value))
            .Concat(merkzettel.Where(n => n.ExerciseId is not null).Select(n => n.ExerciseId!.Value))
            .Concat(ordnungsZeilen.Values);
        var uebungsnamen = await db.UebungenMitGeloeschtenAsync(uebungIds, ct);

        var faehrten = await db.GpsTracks
            .Where(t => einheitIds.Contains(t.TrainingSessionId))
            .AsNoTracking()
            .ToListAsync(ct);
        var faehrtenIds = faehrten.Select(t => t.Id).ToList();
        var faehrtenpunkte = await db.GpsPoints.Where(p => faehrtenIds.Contains(p.TrackId)).AsNoTracking().ToListAsync(ct);
        var ablaeufe = await db.GpsWalkRuns.Where(w => faehrtenIds.Contains(w.TrackId)).AsNoTracking().ToListAsync(ct);
        var ablaufIds = ablaeufe.Select(w => w.Id).ToList();
        var ablaufpunkte = await db.GpsWalkPoints.Where(p => ablaufIds.Contains(p.WalkRunId)).AsNoTracking().ToListAsync(ct);
        var gegenstandsangaben = await db.GpsWalkRunArticles.Where(a => ablaufIds.Contains(a.WalkRunId)).AsNoTracking().ToListAsync(ct);

        var mitgliedschaften = await db.ClubMemberships.Where(m => m.UserId == userId).AsNoTracking().ToListAsync(ct);
        var vereinsrollen = await db.ClubTrainers.Where(t => t.UserId == userId).ToDictionaryAsync(t => t.ClubId, t => t.Role, ct);
        var vereinIds = mitgliedschaften.Select(m => m.ClubId).Concat(vereinsrollen.Keys).Distinct().ToList();
        var vereinsnamen = await db.Clubs.Where(c => vereinIds.Contains(c.Id)).ToDictionaryAsync(c => c.Id, c => c.Name, ct);

        var gruppenmitglied = await db.GroupMembers.Where(m => m.UserId == userId).AsNoTracking().ToListAsync(ct);
        var gruppenIds = gruppenmitglied.Select(m => m.GroupId).Distinct().ToList();
        var gruppennamen = await db.Groups.Where(g => gruppenIds.Contains(g.Id)).ToDictionaryAsync(g => g.Id, g => g.Name, ct);

        var vereinsantraege = await db.ClubRegistrations
            .Where(r => r.RequestedByUserId == userId)
            .OrderByDescending(r => r.CreatedAt)
            .AsNoTracking()
            .ToListAsync(ct);
        // Auch offene Einladungen (der globale Filter blendet sie aus): Die Zeile ist über mich gespeichert.
        var gruppentrainer = await db.GroupTrainers.IgnoreQueryFilters()
            .Where(t => t.UserId == userId && t.DeletedAt == null && t.Group!.DeletedAt == null)
            .Select(t => new { Gruppe = t.Group!.Name, t.Status, t.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var geleiteteGruppen = await db.Groups.Where(g => g.TrainerId == userId)
            .Select(g => new { g.Name, g.CreatedAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var betreuungen = await db.TrainerAssignments
            .Where(a => a.TrainerId == userId || a.MemberId == userId)
            .AsNoTracking()
            .ToListAsync(ct);

        var lernstand = await db.QuizMasteries.Where(m => m.UserId == userId).AsNoTracking().ToListAsync(ct);
        var frageIds = lernstand.Select(m => m.QuestionId).Distinct().ToList();
        var frageZuKatalog = await db.QuizQuestions
            .Where(q => frageIds.Contains(q.Id))
            .Select(q => new { q.Id, q.CatalogId })
            .ToListAsync(ct);
        var pruefungen = await db.QuizExamAttempts.Where(a => a.UserId == userId).AsNoTracking().ToListAsync(ct);
        var katalogIds = frageZuKatalog.Select(f => f.CatalogId).Concat(pruefungen.Select(a => a.CatalogId)).Distinct().ToList();
        var katalognamen = await db.QuizCatalogs
            .Where(c => katalogIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Name, ct);

        var benachrichtigungen = await db.Notifications.Where(n => n.UserId == userId).AsNoTracking().ToListAsync(ct);

        var zusagen = await db.GroupTrainingSessionResponses
            .Where(r => r.UserId == userId)
            .Select(r => new { r.GroupTrainingSessionId, r.IsAttending, r.RespondedAt, r.Session!.StartsAt, r.Session.GroupId })
            .AsNoTracking()
            .ToListAsync(ct);
        var terminGruppenIds = zusagen.Select(z => z.GroupId).Distinct().ToList();
        var terminGruppen = await db.Groups
            .Where(g => terminGruppenIds.Contains(g.Id))
            .ToDictionaryAsync(g => g.Id, g => g.Name, ct);

        var pushGeraete = await db.PushSubscriptions
            .Where(s => s.UserId == userId)
            .OrderBy(s => s.CreatedAt)
            .Select(s => new PushGeraetExportDto(s.UserAgent, s.CreatedAt, s.LastUsedAt))
            .AsNoTracking()
            .ToListAsync(ct);

        var erinnerungen = await db.SentReminders
            .Where(r => r.UserId == userId)
            .AsNoTracking()
            .ToListAsync(ct);

        var einstellung = await db.UserPreferences
            .Where(p => p.UserId == userId)
            .Include(p => p.DisabledModules)
            .Include(p => p.Sports)
            .AsNoTracking()
            .FirstOrDefaultAsync(ct);

        string UebungsName(Guid? id, string? freitext) =>
            id is not null && uebungsnamen.TryGetValue(id.Value, out var uebung) ? uebung.Name : freitext ?? "(gelöschte Übung)";
        string PunkteName(Guid zeile) =>
            UebungsName(ordnungsZeilen.TryGetValue(zeile, out var id) ? id : null, null);

        var export = new AccountExportDto(
            ExportHinweis,
            DateTimeOffset.UtcNow,
            // AvatarUrl füllt die API-Schicht: Sie liegt am Identity-Konto,
            // auf das die Application-Schicht bewusst keinen Zugriff hat.
            new KontoExportDto(userId, stammdaten.FirstName, stammdaten.LastName, stammdaten.Email, null),
            einstellung is null
                ? null
                : new EinstellungenExportDto(
                    einstellung.Locale,
                    einstellung.Country,
                    einstellung.FontScale,
                    einstellung.DisabledModules.Select(m => m.ModuleKey).ToList(),
                    einstellung.Sports.Select(s => s.SportId).ToList(),
                    einstellung.EmailNotifications,
                    einstellung.ReminderSessions,
                    einstellung.ReminderTracks,
                    einstellung.ReminderTrainerSummary,
                    Wochentage(einstellung.TrainerSummaryDays),
                    einstellung.TrainerSummaryHour,
                    einstellung.ReminderHealth,
                    einstellung.StepLengthCm,
                    einstellung.ReminderTrainingNotes,
                    einstellung.ColorSafe,
                    einstellung.TimeZone,
                    Leiste.Lesen(einstellung.BottomNavItems),
                    einstellung.ReminderTrainingDays,
                    einstellung.ReminderWeeklyReview),
            hunde.Select(hund =>
            {
                var rolle = besitz.First(b => b.DogId == hund.Id);
                return new HundExportDto(
                    hund.Id,
                    hund.Name,
                    hund.Breed,
                    hund.Birthday,
                    hund.Gender == DogGender.Male ? "Rüde" : "Hündin",
                    hund.Notes,
                    hund.ImageUrl,
                    mitBild.Contains(hund.Id),
                    hund.ArchivedAt,
                    rolle.Role.ToString(),
                    rolle.CreatedAt);
            }).ToList(),
            einheiten.Select(einheit => new TrainingExportDto(
                einheit.Id,
                einheit.DogId,
                einheit.Date,
                einheit.StartTime,
                einheit.DurationMinutes,
                einheit.LocationName,
                einheit.Latitude,
                einheit.Longitude,
                einheit.TemperatureC,
                einheit.RelativeHumidity,
                einheit.WindSpeedKmh,
                einheit.Notes,
                einheit.TrainerFeedback,
                trainingsuebungen
                    .Where(x => x.TrainingSessionId == einheit.Id)
                    .Select(x => new TrainingsuebungExportDto(
                        UebungsName(x.ExerciseId, x.FreeTextLabel),
                        x.Rating,
                        x.Success,
                        x.Notes,
                        x.TrainerRating,
                        x.TrainerNote))
                    .ToList(),
                einheit.OwnerReaction?.ToString(),
                einheit.OwnerReply,
                einheit.OwnerReplyAt,
                einheit.TrainerReviewedAt,
                einheit.Condition switch
                {
                    DogCondition.Motivated => "motiviert",
                    DogCondition.Settled => "ausgeglichen",
                    DogCondition.Distracted => "abgelenkt",
                    DogCondition.Tired => "müde",
                    DogCondition.Stressed => "gestresst",
                    _ => null
                },
                einheit.RewardFreeExercises))
                .OrderByDescending(t => t.Datum)
                .ToList(),
            faehrten.Select(faehrte => new FaehrteExportDto(
                faehrte.Id,
                faehrte.TrainingSessionId,
                einheiten.First(e => e.Id == faehrte.TrainingSessionId).Date,
                faehrte.LengthMeters,
                faehrte.AgeMinutes,
                faehrte.Surface,
                faehrte.Comment,
                faehrte.Kind.ToString(),
                faehrte.DoubleBlind,
                faehrte.NegativeTrail,
                faehrte.ScentArticle,
                faehrtenpunkte
                    .Where(p => p.TrackId == faehrte.Id)
                    .OrderBy(p => p.Timestamp)
                    .Select(p => new GpsPunktExportDto(
                        p.Latitude, p.Longitude, p.Timestamp, p.Accuracy, p.PointType.ToString(), p.Label,
                        p.PointType == GpsPointType.Manual ? p.Id : null, p.Material))
                    .ToList(),
                ablaeufe
                    .Where(w => w.TrackId == faehrte.Id)
                    .Select(w => new AblaufExportDto(
                        w.Id,
                        w.LengthMeters,
                        w.AvgDeviationMeters,
                        w.OnTrackPercent,
                        w.ArticlesFound,
                        w.PersonFound,
                        w.Indication?.ToString(),
                        // Ablaufpunkte kennen keine Art und keine Beschriftung -
                        // sie sind der reine Weg des Gespanns, aufgezeichnet im
                        // Sekundentakt. Markierungen gibt es nur an der
                        // gelegten Fährte.
                        ablaufpunkte
                            .Where(p => p.WalkRunId == w.Id)
                            .OrderBy(p => p.Timestamp)
                            .Select(p => new GpsPunktExportDto(
                                p.Latitude, p.Longitude, p.Timestamp, p.Accuracy, "Ablauf", null, null, null))
                            .ToList(),
                        gegenstandsangaben
                            .Where(a => a.WalkRunId == w.Id)
                            .Select(a => new GegenstandsErgebnisExportDto(a.PointId, a.Result.ToString()))
                            .ToList(),
                        w.Source.ToString()))
                    .ToList(),
                faehrte.ExcludeFromStats,
                faehrte.GroundCondition,
                faehrte.Verfahren,
                faehrte.Wildart,
                faehrte.SchweissMl,
                faehrte.StehzeitStunden,
                faehrte.Pruefungsstufe))
                .ToList(),
            ziele.Select(ziel =>
            {
                var plan = plaene.FirstOrDefault(p => p.GoalId == ziel.Id);
                return new ZielExportDto(
                    ziel.Id,
                    ziel.DogId,
                    ziel.TargetDate,
                    ziel.Status.ToString(),
                    ziel.Notes,
                    plan?.GeneratedAt,
                    plan is null
                        ? []
                        : planUebungen
                            .Where(i => i.TrainingPlanId == plan.Id)
                            .OrderBy(i => i.WeekNumber).ThenBy(i => i.DayIndex)
                            .Select(i => new PlanUebungExportDto(
                                i.WeekNumber,
                                i.DayIndex,
                                UebungsName(i.ExerciseId, i.FreeTextLabel),
                                i.RepetitionsTarget,
                                i.IsRestWeek))
                            .ToList(),
                    ziel.ExamDate,
                    ziel.ExamScore,
                    ziel.ExamNote,
                    zielPunkte.Where(p => p.GoalId == ziel.Id).Select(p => new UebungPunkteExportDto(PunkteName(p.RegulationExerciseId), p.Points)).ToList(),
                    zielSportarten.GetValueOrDefault(ziel.SportId),
                    ziel.RegulationId is { } ordnungId ? ordnungen.GetValueOrDefault(ordnungId) : null);
            }).ToList(),
            vereinIds.Select(vereinId =>
            {
                // Die neueste Zeile: Nach einer Ablehnung oder Einladung kann es mehrere geben.
                var mitgliedschaft = mitgliedschaften.Where(m => m.ClubId == vereinId).OrderByDescending(m => m.RequestedAt).FirstOrDefault();
                return new VereinExportDto(
                    vereinId,
                    vereinsnamen.GetValueOrDefault(vereinId, "(gelöschter Verein)"),
                    mitgliedschaft?.Status.ToString() ?? "-",
                    mitgliedschaft?.RequestedAt ?? default,
                    mitgliedschaft?.DecidedAt,
                    vereinsrollen.TryGetValue(vereinId, out var rollen) ? rollen.ToString() : "-",
                    mitgliedschaft?.Source.ToString() ?? "-");
            }).ToList(),
            gruppenmitglied.Select(m => new GruppeExportDto(
                m.GroupId,
                gruppennamen.GetValueOrDefault(m.GroupId, "(gelöschte Gruppe)"),
                m.Role.ToString(),
                m.Status.ToString(),
                m.JoinedAt)).ToList(),
            lernstand.Select(m => new SachkundeExportDto(
                m.QuestionId,
                katalognamen.GetValueOrDefault(
                    frageZuKatalog.FirstOrDefault(f => f.Id == m.QuestionId)?.CatalogId ?? Guid.Empty,
                    "(unbekannt)"),
                m.Box,
                m.CorrectCount,
                m.WrongCount,
                m.LastAnsweredAt)).ToList(),
            pruefungen
                .OrderByDescending(a => a.SubmittedAt)
                .Select(a => new UebungspruefungExportDto(
                    katalognamen.GetValueOrDefault(a.CatalogId, "(unbekannt)"),
                    a.SubmittedAt,
                    a.Points,
                    a.MaxPoints,
                    a.Passed,
                    a.QuestionCount,
                    a.CorrectCount,
                    SachkundePruefung.LeseAbschnitte(a.SectionResultsJson)
                        .Select(k => new UebungspruefungKomplexExportDto(k.Name, k.Points, k.MaxPoints))
                        .ToList()))
                .ToList(),
            benachrichtigungen
                .OrderByDescending(n => n.CreatedAt)
                .Select(n => new BenachrichtigungExportDto(n.CreatedAt, n.Message, n.IsRead))
                .ToList(),
            zusagen
                .OrderByDescending(z => z.StartsAt)
                .Select(z => new TerminzusageExportDto(
                    z.GroupTrainingSessionId,
                    terminGruppen.GetValueOrDefault(z.GroupId, "(gelöschte Gruppe)"),
                    z.StartsAt,
                    z.IsAttending,
                    z.RespondedAt))
                .ToList(),
            pushGeraete,
            pausen
                .OrderByDescending(p => p.StartDate)
                .Select(p => new TrainingspauseExportDto(
                    p.DogId,
                    p.Reason switch { DogPauseReason.Injured => "verletzt", DogPauseReason.Sick => "krank", _ => "läufig" },
                    p.StartDate,
                    p.EndDate,
                    p.Note,
                    p.CreatedAt))
                .ToList(),
            erinnerungen
                .OrderByDescending(r => r.CreatedAt)
                .Select(r => new ErinnerungExportDto(
                    r.Type switch
                    {
                        ReminderType.SessionDayBefore => "Termin am Vortag",
                        ReminderType.TrackNotWalked => "Fährte nicht abgelaufen",
                        ReminderType.HealthDueAhead => "Gesundheit: Frist in 14 Tagen",
                        ReminderType.HealthDueToday => "Gesundheit: Frist heute",
                        ReminderType.HealthVetDayBefore => "Tierarzttermin morgen",
                        ReminderType.TrainingNote => "Merkzettel vor dem Training",
                        ReminderType.FirstTraining => "Erstes Training",
                        ReminderType.TrainingDay => "Trainingstag",
                        ReminderType.SecondTraining => "Zweites Training",
                        ReminderType.TrainingBreak => "Trainingspause",
                        ReminderType.WeeklyReview => "Wochenrückblick",
                        ReminderType.VereinspaketFrist30 or ReminderType.VereinspaketFrist7 or ReminderType.VereinspaketAbgelaufen => "Vereinspaket",
                        _ => "Offene Rückmeldungen"
                    },
                    r.ReferenceId == Guid.Empty ? null : r.ReferenceId,
                    r.DayKey == SentReminder.KeinTag ? null : r.DayKey,
                    r.CreatedAt))
                .ToList(),
            gesundheit
                .OrderByDescending(r => r.Date)
                .ThenByDescending(r => r.CreatedAt)
                .Select(r => new GesundheitseintragExportDto(
                    r.DogId,
                    r.Kind switch
                    {
                        DogHealthKind.Vaccination => "Impfung",
                        DogHealthKind.Deworming => "Entwurmung",
                        DogHealthKind.ParasiteProtection => "Parasitenschutz",
                        DogHealthKind.VetAppointment => "Tierarzttermin",
                        DogHealthKind.Weight => "Gewicht",
                        _ => "Sonstiges"
                    },
                    r.Title,
                    r.Date,
                    r.Time,
                    r.DueDate,
                    r.Note,
                    r.CreatedAt,
                    r.WeightKg))
                .ToList(),
            pruefungsmeldungen
                .OrderByDescending(m => m.Date)
                .Select(m => new PruefungsmeldungExportDto(
                    m.Verein,
                    m.Date,
                    m.Ordnung,
                    m.DogId,
                    m.Result switch
                    {
                        ClubExamResult.Passed => "bestanden",
                        ClubExamResult.Failed => "nicht bestanden",
                        ClubExamResult.NotStarted => "nicht angetreten",
                        _ => "offen"
                    },
                    m.Score,
                    m.ResultNote,
                    meldungPunkte.Where(p => p.ClubExamEntryId == m.Id).Select(p => new UebungPunkteExportDto(PunkteName(p.RegulationExerciseId), p.Points)).ToList()))
                .ToList(),
            arbeitseinsaetze
                .OrderByDescending(a => a.Date)
                .Select(a => new ArbeitseinsatzExportDto(a.Verein, a.Date, a.Title, a.Minuten))
                .ToList(),
            merkzettel
                .OrderByDescending(n => n.CreatedAt)
                .Select(n => new MerkzettelExportDto(
                    n.DogId,
                    n.Text,
                    n.ExerciseId is { } uebungId ? uebungsnamen.GetValueOrDefault(uebungId)?.Name : null,
                    n.Goal switch { TrainingNoteGoal.NextWeek => "Nächste Woche", TrainingNoteGoal.Date => "Datum", _ => "Nächstes Training" },
                    n.TargetDate,
                    n.DoneAt,
                    n.CreatedAt,
                    n.TargetTime))
                .ToList(),
            rhythmen
                .Select(r => new TrainingsrhythmusExportDto(r.DogId, Wochentage(r.Days), r.Hour))
                .ToList(),
            vereinstermine
                .OrderByDescending(v => v.StartsAt)
                .Select(v => new VereinsterminZusageExportDto(v.Verein, v.Title, v.StartsAt, v.IsAttending, v.RespondedAt))
                .ToList(),
            mitteilungen
                .Select(m => new MitteilungExportDto(m.Verein, m.Gruppe, m.Title, m.Body, m.IsImportant, m.CreatedAt))
                .ToList(),
            anwesenheiten
                .OrderByDescending(a => a.StartsAt)
                .Select(a => new GruppenanwesenheitExportDto(a.Gruppe, a.StartsAt, a.Uebernommen))
                .ToList(),
            kursanmeldungen
                .Select(k => new KursanmeldungExportDto(k.Verein, k.Gruppe, k.RegisteredAt, k.DogName))
                .ToList(),
            arbeitszusagen
                .OrderByDescending(a => a.Date)
                .Select(a => new ArbeitszusageExportDto(a.Verein, a.Title, a.Date, a.IsComing, a.RespondedAt))
                .ToList(),
            vereinsdaten
                .Select(d => new MitgliedsdatenExportDto(
                    d.Verein,
                    d.MemberNumber,
                    d.JoinedOn,
                    d.LeftOn,
                    d.FamilyHeadId is { } kopf
                        ? hauptmitglieder.Where(h => h.Id == kopf)
                            .Select(h => h.UserId is { } konto && hauptKonten.TryGetValue(konto, out var k) ? $"{k.FirstName} {k.LastName}".Trim() : $"{h.FirstName} {h.LastName}".Trim())
                            .FirstOrDefault()
                        : d.HatAngehoerige ? "Hauptmitglied" : null,
                    d.Note,
                    d.Beitraege.OrderBy(j => j).ToList()))
                .ToList(),
            vereinsantraege
                .Select(a => new VereinsantragExportDto(
                    a.Name,
                    a.Description,
                    a.Status switch
                    {
                        ClubRegistrationStatus.Approved => "genehmigt",
                        ClubRegistrationStatus.Rejected => "abgelehnt",
                        _ => "offen"
                    },
                    a.CreatedAt,
                    a.DecidedAt,
                    a.DecisionNote))
                .ToList(),
            geleiteteGruppen
                .Select(g => new GruppentrainerExportDto(g.Name, "Hauptverantwortlich", g.CreatedAt))
                .Concat(gruppentrainer.Select(t => new GruppentrainerExportDto(
                    t.Gruppe, t.Status == GroupTrainerStatus.Active ? "Trainer:in" : "eingeladen", t.CreatedAt)))
                .ToList(),
            betreuungen
                .OrderByDescending(a => a.StartDate)
                .Select(a => new BetreuungExportDto(a.TrainerId == userId ? "Trainer:in" : "Mitglied", a.DogId, a.StartDate))
                .ToList());

        return Result<AccountExportDto>.Success(export);
    }

    public async Task<Result> PurgeAsync(Guid userId, CancellationToken ct = default)
    {
        var jetzt = DateTimeOffset.UtcNow;

        // Zwei Regeln gelten in dieser ganzen Methode:
        //
        // 1. IgnoreQueryFilters() überall. Weich gelöschte Zeilen sind nur
        //    ausgeblendet, nicht fort - ohne das bliebe ausgerechnet das
        //    stehen, was jemand schon einmal loswerden wollte.
        // 2. Echtes Löschen statt DeletedAt. Ein Soft-Delete lässt Namen,
        //    Notizen und Koordinaten in der Tabelle stehen; Art. 17 DSGVO
        //    verlangt aber, dass sie weg sind. Wie bei DogService.DeleteImage
        //    ist das hier der begründete Ausnahmefall von der Soft-Delete-
        //    Konvention aus AI_RULES.md.

        var meineBesitzzeilen = await db.DogOwners.IgnoreQueryFilters()
            .Where(o => o.UserId == userId)
            .ToListAsync(ct);
        // Eine offene Einladung macht einen Hund nicht zu meinem - an ihm
        // hängt nichts von mir, er bleibt unberührt bei seinen Besitzer:innen.
        // Die Einladungszeile selbst geht mit besitzzeilen weg.
        var meineHundeIds = meineBesitzzeilen
            .Where(o => o.Status == DogOwnerStatus.Active)
            .Select(o => o.DogId)
            .Distinct()
            .ToList();

        // Geteilte Hunde bleiben bei der anderen Person - mit ihrer ganzen
        // Historie. Nur meine Verknüpfung verschwindet. Nur wer angenommen
        // hat, zählt als "andere Person": Ein Hund, zu dem erst eingeladen
        // ist, ginge sonst an jemanden, der nie zugestimmt hat - und mit ihm
        // mein ganzes Tagebuch.
        var nochAndereBesitzer = await db.DogOwners.IgnoreQueryFilters()
            .Where(o => meineHundeIds.Contains(o.DogId) && o.UserId != userId && o.DeletedAt == null
                && o.Status == DogOwnerStatus.Active)
            .Select(o => o.DogId)
            .Distinct()
            .ToListAsync(ct);
        var alleinMeineHunde = meineHundeIds.Except(nochAndereBesitzer).ToList();

        var besitzzeilen = await db.DogOwners.IgnoreQueryFilters()
            .Where(o => o.UserId == userId || alleinMeineHunde.Contains(o.DogId))
            .ToListAsync(ct);

        // Eigene Einheiten - und alle Einheiten der Hunde, die mit mir gehen.
        var einheiten = await db.TrainingSessions.IgnoreQueryFilters()
            .Where(s => s.UserId == userId || alleinMeineHunde.Contains(s.DogId))
            .ToListAsync(ct);

        // Meine Einheiten am geteilten Hund gehören zu seinem Tagebuch (auch die Einträge der anderen vom selben
        // Tag stehen darin): Sie gehen an die andere Person, bei mehreren an die, die am längsten dabei ist
        // (Entscheidung des Betreibers 2026-12-22). Gelöschtes wird nicht übergeben, sondern geht unten mit weg.
        var nachfolge = (await db.DogOwners
                .Where(o => nochAndereBesitzer.Contains(o.DogId) && o.UserId != userId && o.Dog!.DeletedAt == null)
                .OrderBy(o => o.CreatedAt).ThenBy(o => o.Id)
                .Select(o => new { o.DogId, o.UserId })
                .ToListAsync(ct))
            .GroupBy(o => o.DogId)
            .ToDictionary(g => g.Key, g => g.First().UserId);
        var uebergeben = einheiten.Where(s => s.DeletedAt == null && nachfolge.ContainsKey(s.DogId)).ToList();
        foreach (var s in uebergeben) s.UserId = nachfolge[s.DogId];
        var uebergebenIds = uebergeben.Select(s => s.Id).ToList();
        einheiten = einheiten.Except(uebergeben).ToList();

        var einheitIds = einheiten.Select(s => s.Id).ToList();
        var trainingsuebungen = await db.TrainingExercises.IgnoreQueryFilters()
            .Where(x => einheitIds.Contains(x.TrainingSessionId)
                || (x.DeletedAt != null && uebergebenIds.Contains(x.TrainingSessionId))).ToListAsync(ct);

        var faehrten = await db.GpsTracks.IgnoreQueryFilters()
            .Where(t => einheitIds.Contains(t.TrainingSessionId)
                || (t.DeletedAt != null && uebergebenIds.Contains(t.TrainingSessionId))).ToListAsync(ct);
        var faehrtenIds = faehrten.Select(t => t.Id).ToList();
        var faehrtenpunkte = await db.GpsPoints.IgnoreQueryFilters()
            .Where(p => faehrtenIds.Contains(p.TrackId)).ToListAsync(ct);
        var ablaeufe = await db.GpsWalkRuns.IgnoreQueryFilters()
            .Where(w => faehrtenIds.Contains(w.TrackId)).ToListAsync(ct);
        var ablaufIds = ablaeufe.Select(w => w.Id).ToList();
        var ablaufpunkte = await db.GpsWalkPoints.IgnoreQueryFilters()
            .Where(p => ablaufIds.Contains(p.WalkRunId)).ToListAsync(ct);
        var stockungen = await db.GpsWalkStops.IgnoreQueryFilters()
            .Where(s => ablaufIds.Contains(s.WalkRunId)).ToListAsync(ct);
        var schenkel = await db.GpsWalkRunLegs.IgnoreQueryFilters()
            .Where(l => ablaufIds.Contains(l.WalkRunId)).ToListAsync(ct);
        var winkel = await db.GpsWalkRunCorners.IgnoreQueryFilters()
            .Where(c => ablaufIds.Contains(c.WalkRunId)).ToListAsync(ct);
        var verleitungen = await db.GpsWalkRunDistractions.IgnoreQueryFilters()
            .Where(d => ablaufIds.Contains(d.WalkRunId)).ToListAsync(ct);
        var gegenstandsangaben = await db.GpsWalkRunArticles.IgnoreQueryFilters()
            .Where(a => ablaufIds.Contains(a.WalkRunId)).ToListAsync(ct);

        var ziele = await db.Goals.IgnoreQueryFilters()
            .Where(g => alleinMeineHunde.Contains(g.DogId)).ToListAsync(ct);
        var zielIds = ziele.Select(z => z.Id).ToList();
        var plaene = await db.TrainingPlans.IgnoreQueryFilters()
            .Where(p => zielIds.Contains(p.GoalId)).ToListAsync(ct);
        var planIds = plaene.Select(p => p.Id).ToList();
        var planUebungen = await db.TrainingPlanItems.IgnoreQueryFilters()
            .Where(i => planIds.Contains(i.TrainingPlanId)).ToListAsync(ct);
        var planWochen = await db.TrainingPlanWeekConfigs.IgnoreQueryFilters()
            .Where(w => planIds.Contains(w.TrainingPlanId)).ToListAsync(ct);

        var pausen = await db.DogPauses.IgnoreQueryFilters()
            .Where(p => alleinMeineHunde.Contains(p.DogId)).ToListAsync(ct);
        var gesundheit = await db.DogHealthRecords.IgnoreQueryFilters()
            .Where(r => alleinMeineHunde.Contains(r.DogId)).ToListAsync(ct);
        var merkzettel = await db.TrainingNotes.IgnoreQueryFilters()
            .Where(n => alleinMeineHunde.Contains(n.DogId)).ToListAsync(ct);
        var rhythmen = await db.DogTrainingRhythms.IgnoreQueryFilters()
            .Where(r => alleinMeineHunde.Contains(r.DogId)).ToListAsync(ct);
        var bilder = await db.DogImages.IgnoreQueryFilters()
            .Where(i => alleinMeineHunde.Contains(i.DogId)).ToListAsync(ct);
        var hundesportarten = await db.DogSportSelections.IgnoreQueryFilters()
            .Where(s => alleinMeineHunde.Contains(s.DogId)).ToListAsync(ct);
        var koennen = await db.ExerciseMasteries.IgnoreQueryFilters()
            .Where(m => alleinMeineHunde.Contains(m.DogId)).ToListAsync(ct);
        var hunde = await db.Dogs.IgnoreQueryFilters()
            .Where(d => alleinMeineHunde.Contains(d.Id)).ToListAsync(ct);

        var einstellungen = await db.UserPreferences.IgnoreQueryFilters()
            .Where(p => p.UserId == userId).ToListAsync(ct);
        var einstellungIds = einstellungen.Select(p => p.Id).ToList();
        var module = await db.UserDisabledModules.IgnoreQueryFilters()
            .Where(m => einstellungIds.Contains(m.UserPreferenceId)).ToListAsync(ct);
        var sportarten = await db.UserSportSelections.IgnoreQueryFilters()
            .Where(s => einstellungIds.Contains(s.UserPreferenceId)).ToListAsync(ct);

        var lernstand = await db.QuizMasteries.IgnoreQueryFilters().Where(m => m.UserId == userId).ToListAsync(ct);
        var pruefungen = await db.QuizExamAttempts.IgnoreQueryFilters().Where(a => a.UserId == userId).ToListAsync(ct);
        var benachrichtigungen = await db.Notifications.IgnoreQueryFilters().Where(n => n.UserId == userId).ToListAsync(ct);
        var pushGeraete = await db.PushSubscriptions.IgnoreQueryFilters().Where(s => s.UserId == userId).ToListAsync(ct);
        var erinnerungen = await db.SentReminders.IgnoreQueryFilters().Where(r => r.UserId == userId).ToListAsync(ct);

        var mitgliedschaften = await db.ClubMemberships.IgnoreQueryFilters().Where(m => m.UserId == userId).ToListAsync(ct);
        var vereinstrainer = await db.ClubTrainers.IgnoreQueryFilters().Where(t => t.UserId == userId).ToListAsync(ct);
        var gruppenmitglied = await db.GroupMembers.IgnoreQueryFilters().Where(m => m.UserId == userId).ToListAsync(ct);
        var gruppentrainer = await db.GroupTrainers.IgnoreQueryFilters().Where(t => t.UserId == userId).ToListAsync(ct);
        var zuweisungen = await db.TrainerAssignments.IgnoreQueryFilters()
            .Where(a => a.TrainerId == userId || a.MemberId == userId || alleinMeineHunde.Contains(a.DogId))
            .ToListAsync(ct);
        var termintrainer = await db.GroupTrainingSessionTrainers.IgnoreQueryFilters()
            .Where(t => t.UserId == userId).ToListAsync(ct);
        var terminzusagen = await db.GroupTrainingSessionResponses.IgnoreQueryFilters()
            .Where(r => r.UserId == userId).ToListAsync(ct);
        var vereinstermineAntworten = await db.ClubEventResponses.IgnoreQueryFilters()
            .Where(r => r.UserId == userId).ToListAsync(ct);
        var arbeitszusagen = await db.ClubWorkSignups.IgnoreQueryFilters()
            .Where(s => s.UserId == userId).ToListAsync(ct);
        var anwesenheiten = await db.GroupTrainingAttendances.IgnoreQueryFilters()
            .Where(a => a.UserId == userId).ToListAsync(ct);
        var vereinsanfragen = await db.ClubRegistrations.IgnoreQueryFilters()
            .Where(r => r.RequestedByUserId == userId).ToListAsync(ct);

        // Gruppen, die an dieser Person hängen: Gibt es eine zweite
        // Trainerin, übernimmt sie. Sonst wird die Gruppe geschlossen - ohne
        // Trainer:in gibt es niemanden mehr, der sie führt.
        foreach (var gruppe in await db.Groups.IgnoreQueryFilters().Where(g => g.TrainerId == userId).ToListAsync(ct))
        {
            // Nur wer als Trainer:in angenommen hat - nicht eine offene Einladung.
            var nachfolger = await db.GroupTrainers.IgnoreQueryFilters()
                .Where(t => t.GroupId == gruppe.Id && t.UserId != userId && t.DeletedAt == null
                    && t.Status == GroupTrainerStatus.Active)
                .Select(t => t.UserId)
                .FirstOrDefaultAsync(ct);

            if (nachfolger != Guid.Empty) gruppe.TrainerId = nachfolger;
            else
            {
                gruppe.DeletedAt ??= jetzt;
                // Mit der Gruppe gehen ihre Anmeldungen: Die Angemeldeten haben
                // kein Konto, und niemand wäre mehr da, der sie verwaltet.
                await Community.GroupRegistrationErasure.EntfernenFuerGruppenAsync(db, [gruppe.Id], ct);
            }
        }

        // Vereine, deren letzte Verwaltung diese Person ist: Die dienstälteste
        // Trainer:in rückt nach (die Zeilen dieser Person gehen unten weg).
        var befoerderungen = await ClubNachfolge.BefoerdernAsync(db, [userId], ct);

        // Was anderen gehört, bleibt - nur der Verweis auf diese Person geht.
        // Eine Trainer-Rückmeldung etwa ist Teil des Tagebuchs des Mitglieds;
        // gelöscht würde ihm etwas weggenommen, worauf er sich verlässt.
        foreach (var m in await db.ClubMemberships.IgnoreQueryFilters()
                     .Where(m => m.DecidedByUserId == userId).ToListAsync(ct))
            m.DecidedByUserId = null;
        foreach (var r in await db.ClubRegistrations.IgnoreQueryFilters()
                     .Where(r => r.DecidedByUserId == userId).ToListAsync(ct))
            r.DecidedByUserId = null;
        foreach (var e in await db.GroupTrainingExercises.IgnoreQueryFilters()
                     .Where(e => e.CreatedByUserId == userId).ToListAsync(ct))
            e.CreatedByUserId = null;
        foreach (var u in await db.GroupTrainingUnits.IgnoreQueryFilters()
                     .Where(u => u.CreatedByUserId == userId).ToListAsync(ct))
            u.CreatedByUserId = null;
        foreach (var s in await db.GroupTrainingSessions.IgnoreQueryFilters()
                     .Where(s => s.CreatedByUserId == userId).ToListAsync(ct))
            s.CreatedByUserId = null;
        foreach (var x in await db.ClubEvents.IgnoreQueryFilters()
                     .Where(x => x.CreatedByUserId == userId).ToListAsync(ct))
            x.CreatedByUserId = null;
        foreach (var x in await db.ClubAnnouncements.IgnoreQueryFilters()
                     .Where(x => x.CreatedByUserId == userId).ToListAsync(ct))
            x.CreatedByUserId = null;
        foreach (var x in await db.ClubExams.IgnoreQueryFilters()
                     .Where(x => x.CreatedByUserId == userId).ToListAsync(ct))
            x.CreatedByUserId = null;
        foreach (var e in await db.ClubExamEntries.IgnoreQueryFilters()
                     .Where(e => e.ResultByUserId == userId).ToListAsync(ct))
            e.ResultByUserId = null;
        foreach (var x in await db.ClubWorkEvents.IgnoreQueryFilters()
                     .Where(x => x.CreatedByUserId == userId).ToListAsync(ct))
            x.CreatedByUserId = null;
        foreach (var p in await db.ClubWorkParticipations.IgnoreQueryFilters()
                     .Where(p => p.RecordedByUserId == userId).ToListAsync(ct))
            p.RecordedByUserId = null;
        foreach (var g in await db.ClubWorkGuests.IgnoreQueryFilters()
                     .Where(g => g.CreatedByUserId == userId).ToListAsync(ct))
            g.CreatedByUserId = null;
        foreach (var r in await db.ClubMemberRecords.IgnoreQueryFilters()
                     .Where(r => r.CreatedByUserId == userId).ToListAsync(ct))
            r.CreatedByUserId = null;
        foreach (var f in await db.ClubMemberFees.IgnoreQueryFilters()
                     .Where(f => f.MarkedByUserId == userId).ToListAsync(ct))
            f.MarkedByUserId = null;
        foreach (var q in await db.QuizQuestions.IgnoreQueryFilters()
                     .Where(q => q.EditedByUserId == userId).ToListAsync(ct))
            q.EditedByUserId = null;
        foreach (var s in await db.TrainingSessions.IgnoreQueryFilters()
                     .Where(s => s.FeedbackByTrainerId == userId).ToListAsync(ct))
            s.FeedbackByTrainerId = null;
        foreach (var z in await db.Goals.IgnoreQueryFilters()
                     .Where(g => g.PlanManagedByTrainerId == userId).ToListAsync(ct))
            z.PlanManagedByTrainerId = null;
        foreach (var o in await db.DogOwners.IgnoreQueryFilters()
                     .Where(o => o.InvitedByUserId == userId).ToListAsync(ct))
            o.InvitedByUserId = null;
        // Eine Pause an einem geteilten Hund bleibt bei den übrigen
        // Besitzer:innen - nur der Verweis auf die Person, die sie eingetragen hat, geht.
        foreach (var p in await db.DogPauses.IgnoreQueryFilters()
                     .Where(p => p.CreatedByUserId == userId).ToListAsync(ct))
            p.CreatedByUserId = null;
        // Ebenso ein Gesundheitseintrag an einem geteilten Hund.
        foreach (var r in await db.DogHealthRecords.IgnoreQueryFilters()
                     .Where(r => r.CreatedByUserId == userId).ToListAsync(ct))
            r.CreatedByUserId = null;
        // Und ein Merkzettel-Eintrag: Er gehört dem gemeinsamen Hund und bleibt bei den übrigen Besitzer:innen.
        foreach (var n in await db.TrainingNotes.IgnoreQueryFilters()
                     .Where(n => n.UserId == userId).ToListAsync(ct))
            n.UserId = null;
        // Die Anmeldungen zu Gruppen gehören dem Verein und bleiben - die
        // Kursteilnehmenden sind nicht diese Person. Nur der Verweis auf sie als
        // "hat bezahlt gesetzt" bzw. "hat abgehakt" geht.
        foreach (var r in await db.GroupRegistrations.IgnoreQueryFilters()
                     .Where(r => r.PaidByUserId == userId).ToListAsync(ct))
            r.PaidByUserId = null;
        foreach (var a in await db.GroupRegistrationAttendances.IgnoreQueryFilters()
                     .Where(a => a.MarkedByUserId == userId).ToListAsync(ct))
            a.MarkedByUserId = null;
        foreach (var a in await db.GroupTrainingAttendances.IgnoreQueryFilters()
                     .Where(a => a.MarkedByUserId == userId).ToListAsync(ct))
            a.MarkedByUserId = null;
        // Ebenso die Verknüpfung einer Kursanmeldung mit diesem Konto: Die Anmeldung gehört dem Verein.
        foreach (var r in await db.GroupRegistrations.IgnoreQueryFilters()
                     .Where(r => r.LinkedUserId == userId).ToListAsync(ct))
            r.LinkedUserId = null;

        // Die Meldelisten der Prüfungen: Das Ergebnis bleibt für die Vereinszahlen, die Person und ihre Hunde
        // nicht (auch die der Hunde, die mit ihr gehen). Vor dem Löschen der Ziele und Hunde.
        await ClubExamAnonymisierung.MitgliederEntfernenAsync(db, [userId], ct);
        await ClubExamAnonymisierung.HundeEntfernenAsync(db, alleinMeineHunde, ct);
        // Arbeitseinsätze: Die Stunden bleiben in den Summen des Vereins, die Person nicht.
        await ClubWorkAnonymisierung.MitgliederEntfernenAsync(db, [userId], ct);
        // Stammdaten der Vereinsliste (VL8): mit dem Konto endgültig weg; Angehörige verlieren den Verweis.
        await ClubMemberRecordCleanup.MitgliederEntfernenAsync(db, [userId], ct);

        // Von innen nach außen entfernen, damit kein Fremdschlüssel ins Leere
        // zeigt, während die Datenbank noch mitten im Vorgang ist.
        db.GpsWalkPoints.RemoveRange(ablaufpunkte);
        db.GpsWalkStops.RemoveRange(stockungen);
        db.GpsWalkRunLegs.RemoveRange(schenkel);
        db.GpsWalkRunCorners.RemoveRange(winkel);
        db.GpsWalkRunDistractions.RemoveRange(verleitungen);
        db.GpsWalkRunArticles.RemoveRange(gegenstandsangaben);
        db.GpsWalkRuns.RemoveRange(ablaeufe);
        db.GpsPoints.RemoveRange(faehrtenpunkte);
        db.GpsTracks.RemoveRange(faehrten);
        db.TrainingExercises.RemoveRange(trainingsuebungen);
        db.TrainingSessions.RemoveRange(einheiten);
        db.GoalExerciseScores.RemoveRange(await db.GoalExerciseScores.IgnoreQueryFilters().Where(s => zielIds.Contains(s.GoalId)).ToListAsync(ct));
        db.TrainingPlanItems.RemoveRange(planUebungen);
        db.TrainingPlanWeekConfigs.RemoveRange(planWochen);
        db.TrainingPlans.RemoveRange(plaene);
        db.Goals.RemoveRange(ziele);
        db.ExerciseMasteries.RemoveRange(koennen);
        db.DogSportSelections.RemoveRange(hundesportarten);
        db.DogPauses.RemoveRange(pausen);
        db.DogHealthRecords.RemoveRange(gesundheit);
        db.TrainingNotes.RemoveRange(merkzettel);
        db.DogTrainingRhythms.RemoveRange(rhythmen);
        db.DogImages.RemoveRange(bilder);
        db.DogOwners.RemoveRange(besitzzeilen);
        db.Dogs.RemoveRange(hunde);
        db.UserDisabledModules.RemoveRange(module);
        db.UserSportSelections.RemoveRange(sportarten);
        db.UserPreferences.RemoveRange(einstellungen);
        db.QuizMasteries.RemoveRange(lernstand);
        db.QuizExamAttempts.RemoveRange(pruefungen);
        db.Notifications.RemoveRange(benachrichtigungen);
        db.PushSubscriptions.RemoveRange(pushGeraete);
        db.SentReminders.RemoveRange(erinnerungen);
        db.TrainerAssignments.RemoveRange(zuweisungen);
        db.GroupTrainingSessionTrainers.RemoveRange(termintrainer);
        db.GroupTrainingSessionResponses.RemoveRange(terminzusagen);
        db.ClubEventResponses.RemoveRange(vereinstermineAntworten);
        db.ClubWorkSignups.RemoveRange(arbeitszusagen);
        db.GroupTrainingAttendances.RemoveRange(anwesenheiten);
        db.GroupTrainers.RemoveRange(gruppentrainer);
        db.GroupMembers.RemoveRange(gruppenmitglied);
        db.ClubTrainers.RemoveRange(vereinstrainer);
        db.ClubMemberships.RemoveRange(mitgliedschaften);
        db.ClubRegistrations.RemoveRange(vereinsanfragen);

        await db.SaveChangesAsync(ct);
        await ClubNachfolge.MeldenAsync(notifications, befoerderungen, ct);
        return Result.Success();
    }
}
