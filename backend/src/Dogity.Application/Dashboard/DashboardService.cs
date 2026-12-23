using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Dogs;
using Dogity.Application.Planning;
using Dogity.Application.Preferences;
using Dogity.Application.Tracking;
using Dogity.Application.Training;
using Dogity.Domain.Planning;

namespace Dogity.Application.Dashboard;

/// <summary>
/// Alles, was die Startseite je Hund braucht, in einem Aufruf.
///
/// Vorher holte das Frontend erst die Hunde und danach je Hund Sportarten,
/// Ziele, Trainings und Fährten - bei zwei Hunden 13 Anfragen in zwei bis drei
/// Wellen hintereinander. Auf dem Handy kostet jede Welle eine Rundreise samt
/// Vorab-Anfrage (CORS), und die Abschnitte der Startseite tauchten
/// nacheinander auf.
///
/// Bewusst aus den bestehenden Diensten zusammengesetzt statt mit eigenen
/// Abfragen: Zugriffsregeln, die Vererbung der Sportarten und die
/// Zusammenstellung der Pläne gibt es so weiterhin nur an einer Stelle. Sportarten,
/// Ziele und wartende Spuren holen die Dienste für alle Hunde auf einmal (in
/// wenigen Abfragen, nicht je Hund und Einheit); die Spuren ohne Abläufe, Halte
/// und Winkel. Die Aufrufe laufen nacheinander, weil sich alle Dienste einen
/// DbContext teilen.
/// </summary>
public class DashboardService(
    IDogService dogs,
    IPreferenceService preferences,
    IGoalService goals,
    ITrainingService trainings,
    IGpsTrackService tracks,
    IGroupService groups,
    IClubService clubs,
    IMerkzettelService merkzettel,
    TimeProvider timeProvider) : IDashboardService
{
    public async Task<Result<DashboardDto>> GetAsync(Guid userId, CancellationToken ct = default)
    {
        var meineHunde = await dogs.GetMyDogsAsync(userId, ct);
        if (!meineHunde.Succeeded)
            return Result<DashboardDto>.Failure([.. meineHunde.Errors]);

        // Der Kalendertag der Person (ihre gemeldete Zone, sonst Vereinszeit), wie ihn auch der
        // Fährtenrecorder für die Einheit nimmt - zwischen 0 und 2 Uhr ist es in UTC noch gestern.
        var jetzt = timeProvider.GetUtcNow();
        var zone = Ortszeit.Zone((await preferences.GetAsync(userId, ct)).Value?.TimeZone);
        // Eine noch suchbare Spur kann an einer Einheit der letzten Tage hängen: Eine Schweißfährte
        // darf bis 72 Stunden nach dem Legen gearbeitet werden, und das Legen kann über Mitternacht hinaus dauern - daher ein
        // Tag Luft vor dem Tag, an dem die längste Frist beginnt.
        var einheitenAb = Ortszeit.Tag(jetzt - Ablauffristen.Schweissfaehrte, zone).AddDays(-1);
        var heute = Ortszeit.Tag(jetzt, zone);
        var aktiveHunde = meineHunde.Value!.Where(h => h.ArchivedAt is null).ToList();
        var hundeIds = aktiveHunde.Select(h => h.Id).ToList();

        // Alles für alle Hunde gemeinsam statt je Hund. Jeder Fehler einer Teilabfrage wird wie bei den
        // Hunden weitergereicht: Eine leere Liste wäre nicht von "nichts da" zu unterscheiden, bei den
        // Sportarten hieße sie sogar "keine Einschränkung" und die Startseite zeigte alle Module.
        var sportIds = await preferences.GetEffectiveSportsForDogsAsync(userId, hundeIds, ct);
        if (!sportIds.Succeeded) return Fehler(sportIds);

        var ziele = await goals.GetActiveWithPlanByDogsAsync(userId, hundeIds, ct);
        if (!ziele.Succeeded) return Fehler(ziele);
        var zieleJeHund = ziele.Value!.ToLookup(ziel => ziel.DogId);

        // Die noch suchbaren Spuren (Fährte 4, Trail 48, Schweißfährte 72 Stunden nach dem Legen), nicht nur
        // die von heute: Was abends gelegt wurde, soll nach Mitternacht nicht von der
        // Startseite verschwinden, solange man es noch ablaufen kann. Nur ohne Ablauf: Mit einem
        // Ablauf ist die Spur nicht mehr "wartend", und ihre Abläufe wären der größte Teil der Antwort.
        var spuren = await tracks.GetWartendeAsync(userId, hundeIds, einheitenAb, heute, jetzt, ct);
        if (!spuren.Succeeded) return Fehler(spuren);
        var spurenJeHund = spuren.Value!.ToLookup(spur => spur.DogId);

        var letzte = await trainings.GetLetzteAsync(userId, hundeIds, ct);
        if (!letzte.Succeeded) return Fehler(letzte);

        var trainingstage = await merkzettel.GetTrainingstageAsync(userId, hundeIds, ct);
        if (!trainingstage.Succeeded) return Fehler(trainingstage);

        var eintraege = aktiveHunde
            .Select(hund => new DashboardDogDto(
                hund,
                sportIds.Value!.GetValueOrDefault(hund.Id) ?? [],
                zieleJeHund[hund.Id].ToList(),
                spurenJeHund[hund.Id]
                    .Select(spur => new DashboardSpurDto(
                        spur.Id, spur.TrainingSessionId, spur.LengthMeters, spur.AgeMinutes, spur.Surface,
                        spur.Kind, spur.DoubleBlind, spur.NegativeTrail, spur.ScentArticle, spur.Points,
                        spur.Verfahren, spur.Wildart, spur.SchweissMl, spur.StehzeitStunden))
                    .ToList(),
                letzte.Value!.GetValueOrDefault(hund.Id),
                trainingstage.Value!.ContainsKey(hund.Id),
                trainingstage.Value!.GetValueOrDefault(hund.Id)))
            .ToList();

        var offenesFeedback = await trainings.GetOpenFeedbackAsync(userId, eintraege.Select(e => e.Dog.Id).ToList(), ct);
        if (!offenesFeedback.Succeeded) return Fehler(offenesFeedback);

        // Einladungen als Trainer:in bleiben außen vor: Sie haben eigene Endpunkte
        // und gehören auf die Gruppenseite, nicht in eine Ein-Tipp-Karte.
        var einladungen = (await groups.GetMyOpenInvitationsAsync(userId, ct))
            .Select(e => new DashboardGroupInvitationDto(e.GroupId, e.GroupName, e.ClubName))
            .ToList();

        var vereinsEinladungen = (await clubs.GetMyOpenInvitationsAsync(userId, ct))
            .Select(e => new DashboardClubInvitationDto(e.ClubId, e.ClubName))
            .ToList();

        return Result<DashboardDto>.Success(new DashboardDto(eintraege, offenesFeedback.Value!, einladungen, vereinsEinladungen));
    }

    private static Result<DashboardDto> Fehler(Result teil) => Result<DashboardDto>.Failure([.. teil.Errors]);
}
