using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Planning;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Sports;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Automatische Hinweise (Vereinsleben, hinter dem Vorschau-Schalter): neue und verschobene Termine,
/// neue Prüfungstage und Arbeitseinsätze, Beitrittsanfragen. Mit Schalter aus bleibt alles wie vorher.
/// </summary>
public class VereinsHinweiseTests
{
    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required FakeNotificationService Meldungen { get; init; }
        public required FakeUserLookupService Lookup { get; init; }
        public required GroupTrainingScheduleService Gruppentermine { get; init; }
        public required ClubCalendarService Kalender { get; init; }
        public required ClubExamService Pruefungen { get; init; }
        public required ClubWorkService Einsaetze { get; init; }
        public required ClubService Vereine { get; init; }
        public required GroupService Gruppen { get; init; }
        public required Club Verein { get; init; }
        public required Group Gruppe { get; init; }
        public required Guid Verwaltung { get; init; }
        public required Guid Anna { get; init; }
        public required Guid Bea { get; init; }
        public required Guid Cleo { get; init; }
        public required Regulation Ordnung { get; init; }
        public int Anzahl => Meldungen.Created.Count;
        public List<Guid> Empfaenger => Meldungen.Created.Select(c => c.UserId).ToList();
    }

    /// <summary>Verwaltung leitet die Gruppe; Anna und Bea sind Vereinsleute und in der Gruppe, Cleo nur im Verein.</summary>
    private static async Task<Szene> AufbauenAsync(bool schalter)
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var meldungen = new FakeNotificationService();
        var vorschau = new Vorschau(schalter);
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        Guid Person(string vorname, bool imVerein = true)
        {
            var id = Guid.NewGuid();
            lookup.Register(id, $"{vorname.ToLowerInvariant()}@dogity.test", vorname, "Muster");
            if (imVerein) db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
            return id;
        }
        var verwaltung = Person("Vera", imVerein: false);
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        var anna = Person("Anna");
        var bea = Person("Bea");
        var cleo = Person("Cleo");
        var gruppe = new Group { Name = "Dienstagsgruppe", TrainerId = verwaltung, ClubId = verein.Id };
        db.Groups.Add(gruppe);
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = anna, Status = GroupMemberStatus.Active });
        db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = bea, Status = GroupMemberStatus.Active });
        var sport = new Sport { Code = "X", Name = "Sport X" };
        db.Sports.Add(sport);
        var ordnung = new Regulation { SportId = sport.Id, Name = "BH" };
        db.Regulations.Add(ordnung);
        await db.SaveChangesAsync();

        var rollen = new TrainerRoleService(db, lookup);
        var gruppentermine = new GroupTrainingScheduleService(db, lookup, meldungen, vorschau);
        return new Szene
        {
            Db = db, Meldungen = meldungen, Lookup = lookup, Gruppentermine = gruppentermine,
            Kalender = new ClubCalendarService(db, gruppentermine, meldungen, vorschau),
            Pruefungen = new ClubExamService(db, lookup, meldungen, new GoalService(db, TimeProvider.System, meldungen, new ExerciseMasteryService(db)), vorschau, TimeProvider.System),
            Einsaetze = new ClubWorkService(db, lookup, meldungen, vorschau, TimeProvider.System),
            Vereine = new ClubService(db, lookup, meldungen, rollen, vorschau),
            Gruppen = new GroupService(db, lookup, rollen, meldungen, vorschau, TimeProvider.System),
            Verein = verein, Gruppe = gruppe, Verwaltung = verwaltung, Anna = anna, Bea = bea, Cleo = cleo, Ordnung = ordnung,
        };
    }

    private static DateTimeOffset InTagen(int tage, int stunde = 12) =>
        Vereinszeit.TagesBeginn(Vereinszeit.Heute().AddDays(tage)).AddHours(stunde);

    private static string KalenderLink(Szene s) => $"/verein/kalender?verein={s.Verein.Id}";

    private static CreateSessionRequest NeuerGruppentermin(Szene s, DateTimeOffset beginn, string? ort = "Platz") =>
        new(s.Gruppe.Id, GroupTrainingCategory.Basis, beginn, 60, ort, null, [], []);

    private static UpdateSessionRequest Aenderung(GroupTrainingSessionDto t, DateTimeOffset? beginn = null, string? ort = "Platz", string? notiz = null) =>
        new(t.Category, beginn ?? t.StartsAt, t.DurationMinutes, ort, notiz, [], []);

    private static async Task<GroupTrainingSessionDto> GruppenterminAsync(Szene s, int tage = 5, string? ort = "Platz")
    {
        var termin = (await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, InTagen(tage), ort))).Value!;
        s.Meldungen.Created.Clear();
        return termin;
    }

    // ---- 1. Neuer Gruppentermin ----

    [Fact]
    public async Task NeuerGruppentermin_SchalterAn_MeldetAktivenMitgliedernOhneHandelnde()
    {
        var s = await AufbauenAsync(true);
        await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, InTagen(5)));

        Assert.Equal([s.Anna, s.Bea], s.Empfaenger.OrderBy(i => i == s.Anna ? 0 : 1));
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Neuer Termin: Dienstagsgruppe am ", c.Message);
            Assert.EndsWith(" um 12:00.", c.Message);
            Assert.Equal(KalenderLink(s), c.LinkPath);
        });
        Assert.Empty(s.Meldungen.Wichtige);
    }

    [Fact]
    public async Task NeuerGruppentermin_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, InTagen(5)));
        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task Anlegen_OhneHinweise_FuerSeeder_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        var beginn = InTagen(5);
        await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, beginn), hinweise: false);
        await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(beginn), hinweise: false);
        var tag = Vereinszeit.Heute().AddDays(20);
        await s.Pruefungen.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubExamRequest(tag, null, "Platz", null, null, null, null), hinweise: false);
        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task NeuerGruppentermin_Vergangen_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, DateTimeOffset.UtcNow.AddDays(-2)));
        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task NeuerGruppentermin_NichtAktivesMitglied_BekommtNichts()
    {
        var s = await AufbauenAsync(true);
        s.Db.GroupMembers.Add(new GroupMember { GroupId = s.Gruppe.Id, UserId = s.Cleo, Status = GroupMemberStatus.Pending });
        await s.Db.SaveChangesAsync();
        await s.Gruppentermine.CreateSessionAsync(s.Verwaltung, s.Verein.Id, NeuerGruppentermin(s, InTagen(5)));
        Assert.DoesNotContain(s.Cleo, s.Empfaenger);
    }

    // ---- 2. Serie ----

    [Fact]
    public async Task Serie_EinHinweisJeMitglied_NurMitKuenftigenTerminen()
    {
        var s = await AufbauenAsync(true);
        var starts = new[] { DateTimeOffset.UtcNow.AddDays(-7), InTagen(3), InTagen(10), InTagen(17) };

        await s.Gruppentermine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id, new GenerateSeriesRequest(s.Gruppe.Id, GroupTrainingCategory.Basis, starts, 60, null, [], []));

        Assert.Equal(2, s.Anzahl);
        Assert.All(s.Meldungen.Created, c => Assert.StartsWith("Dienstagsgruppe: 3 neue Termine ab ", c.Message));
    }

    [Fact]
    public async Task Serie_EinKuenftigerTermin_NutztDenTextDesEinzeltermins()
    {
        var s = await AufbauenAsync(true);
        var starts = new[] { DateTimeOffset.UtcNow.AddDays(-7), InTagen(3) };

        await s.Gruppentermine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id, new GenerateSeriesRequest(s.Gruppe.Id, GroupTrainingCategory.Basis, starts, 60, null, [], []));

        Assert.Equal(2, s.Anzahl);
        Assert.All(s.Meldungen.Created, c => Assert.StartsWith("Neuer Termin: Dienstagsgruppe", c.Message));
    }

    [Fact]
    public async Task Serie_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        await s.Gruppentermine.GenerateSeriesAsync(s.Verwaltung, s.Verein.Id, new GenerateSeriesRequest(s.Gruppe.Id, GroupTrainingCategory.Basis, [InTagen(3), InTagen(10)], 60, null, [], []));
        Assert.Equal(0, s.Anzahl);
    }

    // ---- 3. Gruppentermin geändert ----

    [Fact]
    public async Task GruppenterminVerschoben_MeldetAllenAusserAbsagern()
    {
        var s = await AufbauenAsync(true);
        var termin = await GruppenterminAsync(s);
        s.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = s.Bea, IsAttending = false });
        await s.Db.SaveChangesAsync();

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, InTagen(6, 18)));

        var c = Assert.Single(s.Meldungen.Created);
        Assert.Equal(s.Anna, c.UserId);
        Assert.StartsWith("Verschoben: Dienstagsgruppe ist jetzt am ", c.Message);
        Assert.EndsWith(" um 18:00.", c.Message);
        Assert.Equal(KalenderLink(s), c.LinkPath);
    }

    [Fact]
    public async Task GruppenterminNeuerOrt_MeldetDenOrt()
    {
        var s = await AufbauenAsync(true);
        var termin = await GruppenterminAsync(s);

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, ort: "Halle 2"));

        Assert.Equal(2, s.Anzahl);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Neuer Ort für Dienstagsgruppe am ", c.Message);
            Assert.EndsWith(": Halle 2.", c.Message);
        });
    }

    [Fact]
    public async Task GruppenterminOrtEntfaellt_HatEigenenSatz()
    {
        var s = await AufbauenAsync(true);
        var termin = await GruppenterminAsync(s);

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, ort: null));

        Assert.All(s.Meldungen.Created, c => Assert.EndsWith("ist kein Ort mehr eingetragen.", c.Message));
        Assert.Equal(2, s.Anzahl);
    }

    [Fact]
    public async Task GruppenterminNurInhaltGeaendert_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        var termin = await GruppenterminAsync(s);

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, notiz: "Leinen mitbringen"));

        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task GruppenterminVerschoben_Abgesagt_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        var termin = await GruppenterminAsync(s);
        await s.Gruppentermine.CancelSessionAsync(s.Verwaltung, termin.Id);
        s.Meldungen.Created.Clear();

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, InTagen(6)));

        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task GruppenterminVerschoben_AltUndNeuVergangen_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        var alt = new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = s.Gruppe.Id, StartsAt = DateTimeOffset.UtcNow.AddDays(-5) };
        s.Db.GroupTrainingSessions.Add(alt);
        await s.Db.SaveChangesAsync();
        var dto = (await s.Gruppentermine.GetClubScheduleAsync(s.Verwaltung, s.Verein.Id, DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-10)), null, null, null, false)).Value!.Single();

        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, alt.Id, Aenderung(dto, DateTimeOffset.UtcNow.AddDays(-4)));

        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task GruppenterminVerschoben_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        var termin = await GruppenterminAsync(s);
        await s.Gruppentermine.UpdateSessionAsync(s.Verwaltung, termin.Id, Aenderung(termin, InTagen(6)));
        Assert.Equal(0, s.Anzahl);
    }

    // ---- 4. Vereinstermin ----

    private static SaveClubEventRequest Vereinstermin(DateTimeOffset beginn, string? ort = "Vereinsheim") =>
        new("Sommerfest", beginn, 120, ort, null);

    [Fact]
    public async Task NeuerVereinstermin_MeldetAllenVereinspersonenOhneHandelnde()
    {
        var s = await AufbauenAsync(true);

        await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(InTagen(10, 15)));

        Assert.Equal(3, s.Anzahl);
        Assert.DoesNotContain(s.Verwaltung, s.Empfaenger);
        Assert.Equal(new[] { s.Anna, s.Bea, s.Cleo }.Order(), s.Empfaenger.Order());
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Neuer Vereinstermin: Sommerfest am ", c.Message);
            Assert.EndsWith(" um 15:00.", c.Message);
            Assert.Equal(KalenderLink(s), c.LinkPath);
        });
    }

    [Fact]
    public async Task NeuerVereinstermin_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(InTagen(10)));
        Assert.Equal(0, s.Anzahl);
    }

    [Fact]
    public async Task VereinsterminVerschoben_MeldetAllenAusserAbsagern()
    {
        var s = await AufbauenAsync(true);
        var id = (await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(InTagen(10)))).Value!.Id;
        await s.Kalender.RespondAsync(s.Cleo, s.Verein.Id, id, false);
        s.Meldungen.Created.Clear();

        await s.Kalender.UpdateEventAsync(s.Verwaltung, s.Verein.Id, id, Vereinstermin(InTagen(11, 14)));

        Assert.Equal(2, s.Anzahl);
        Assert.DoesNotContain(s.Cleo, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c => Assert.StartsWith("Verschoben: Sommerfest ist jetzt am ", c.Message));
    }

    [Fact]
    public async Task VereinsterminNeuerOrt_MeldetDenOrt_NurNotizAendertNichts()
    {
        var s = await AufbauenAsync(true);
        var id = (await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(InTagen(10)))).Value!.Id;
        s.Meldungen.Created.Clear();

        await s.Kalender.UpdateEventAsync(s.Verwaltung, s.Verein.Id, id, Vereinstermin(InTagen(10)) with { Notes = "Salat mitbringen" });
        Assert.Equal(0, s.Anzahl);

        await s.Kalender.UpdateEventAsync(s.Verwaltung, s.Verein.Id, id, Vereinstermin(InTagen(10), "Festwiese"));
        Assert.Equal(3, s.Anzahl);
        Assert.All(s.Meldungen.Created, c => Assert.EndsWith(": Festwiese.", c.Message));
    }

    [Fact]
    public async Task VereinsterminVerschoben_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        var id = (await s.Kalender.CreateEventAsync(s.Verwaltung, s.Verein.Id, Vereinstermin(InTagen(10)))).Value!.Id;
        await s.Kalender.UpdateEventAsync(s.Verwaltung, s.Verein.Id, id, Vereinstermin(InTagen(12)));
        Assert.Equal(0, s.Anzahl);
    }

    // ---- 5. Beitrittsanfragen ----

    [Fact]
    public async Task VereinsAnfrage_SchalterAn_IstWichtig_SchalterAus_KeineMail()
    {
        foreach (var schalter in new[] { true, false })
        {
            var s = await AufbauenAsync(schalter);
            var neu = Guid.NewGuid();
            s.Lookup.Register(neu, "neu@dogity.test", "Nora", "Neu");

            await s.Vereine.RequestJoinAsync(neu, s.Verein.Id);

            Assert.Equal([s.Verwaltung], s.Empfaenger);
            Assert.Equal(schalter ? 1 : 0, s.Meldungen.Wichtige.Count);
        }
    }

    [Fact]
    public async Task GruppenAnfrage_SchalterAn_MeldetLeitungUndBetreuungWichtig()
    {
        var s = await AufbauenAsync(true);
        var betreuer = Guid.NewGuid();
        var eingeladen = Guid.NewGuid();
        s.Db.GroupTrainers.Add(new GroupTrainer { GroupId = s.Gruppe.Id, UserId = betreuer, Status = GroupTrainerStatus.Active });
        s.Db.GroupTrainers.Add(new GroupTrainer { GroupId = s.Gruppe.Id, UserId = eingeladen, Status = GroupTrainerStatus.Invited });
        await s.Db.SaveChangesAsync();

        var result = await s.Gruppen.RequestJoinGroupAsync(s.Cleo, s.Gruppe.Id);

        Assert.True(result.Succeeded);
        Assert.Equal(new[] { s.Verwaltung, betreuer }.Order(), s.Empfaenger.Order());
        Assert.Equal(2, s.Meldungen.Wichtige.Count);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.Equal("Cleo Muster möchte der Gruppe \"Dienstagsgruppe\" beitreten.", c.Message);
            Assert.Equal("/trainer/anfragen", c.LinkPath);
        });
    }

    [Fact]
    public async Task GruppenAnfrage_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        await s.Gruppen.RequestJoinGroupAsync(s.Cleo, s.Gruppe.Id);
        Assert.Equal(0, s.Anzahl);
    }

    // ---- 6. Prüfungstag ----

    [Fact]
    public async Task NeuerPruefungstag_MeldetAllenOhneAnlegende_MitOrdnungUndMeldeschluss()
    {
        var s = await AufbauenAsync(true);
        var tag = Vereinszeit.Heute().AddDays(20);

        await s.Pruefungen.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubExamRequest(tag, null, "Platz", null, tag.AddDays(-7), null, [s.Ordnung.Id]));

        Assert.Equal(3, s.Anzahl);
        Assert.DoesNotContain(s.Verwaltung, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Neuer Prüfungstag im Verein Verein am ", c.Message);
            Assert.Contains(": BH. Meldeschluss ", c.Message);
            Assert.Equal(KalenderLink(s), c.LinkPath);
        });
    }

    [Fact]
    public async Task NeuerPruefungstag_OhneOrdnungenUndMeldeschluss_KurzerSatz()
    {
        var s = await AufbauenAsync(true);
        var tag = Vereinszeit.Heute().AddDays(20);

        await s.Pruefungen.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubExamRequest(tag, null, "Platz", null, null, null, null));

        Assert.All(s.Meldungen.Created, c => Assert.DoesNotContain(":", c.Message));
        Assert.Equal(3, s.Anzahl);
    }

    [Fact]
    public async Task NeuerPruefungstag_SchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(false);
        await s.Pruefungen.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubExamRequest(Vereinszeit.Heute().AddDays(20), null, "Platz", null, null, null, null));
        Assert.Equal(0, s.Anzahl);
    }

    // ---- 7. Arbeitseinsatz ----

    [Fact]
    public async Task NeuerArbeitseinsatz_MeldetAllenOhneAnlegende()
    {
        var s = await AufbauenAsync(true);

        await s.Einsaetze.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubWorkEventRequest(Vereinszeit.Heute().AddDays(14), "Zaun streichen", null, 120));

        Assert.Equal(3, s.Anzahl);
        Assert.DoesNotContain(s.Verwaltung, s.Empfaenger);
        Assert.All(s.Meldungen.Created, c =>
        {
            Assert.StartsWith("Arbeitseinsatz im Verein Verein am ", c.Message);
            Assert.EndsWith(": Zaun streichen.", c.Message);
            Assert.Equal(KalenderLink(s), c.LinkPath);
        });
    }

    [Fact]
    public async Task NeuerArbeitseinsatz_VergangenerTag_ODERSchalterAus_MeldetNichts()
    {
        var s = await AufbauenAsync(true);
        await s.Einsaetze.CreateAsync(s.Verwaltung, s.Verein.Id, new SaveClubWorkEventRequest(Vereinszeit.Heute().AddDays(-3), "Altes", null, 60));
        Assert.Equal(0, s.Anzahl);

        var aus = await AufbauenAsync(false);
        await aus.Einsaetze.CreateAsync(aus.Verwaltung, aus.Verein.Id, new SaveClubWorkEventRequest(Vereinszeit.Heute().AddDays(14), "Zaun", null, 60));
        Assert.Equal(0, aus.Anzahl);
    }
}
