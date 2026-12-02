using System.Text.Json;
using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Sports;
using Dogity.Infrastructure.Persistence;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Der Jahresbericht für die Jahreshauptversammlung (Paket J1): Stand am Stichtag,
/// Zahlen je Gruppe und Prüfungsordnung, Jahresgrenzen, Rechte - und dass nur Summen
/// herauskommen.
/// </summary>
public class ClubYearReportTests
{
    private sealed class FesteUhr(DateTimeOffset jetzt) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => jetzt;
    }

    private static DateTimeOffset Am(int jahr, int monat, int tag) => new(jahr, monat, tag, 12, 0, 0, TimeSpan.Zero);

    /// <summary>Heute ist der 2.12.2026; der Verein ist seit 2024 in Dogity.</summary>
    private sealed record Welt(ApplicationDbContext Db, ClubOverviewService Dienst, Club Verein, Guid Leitung, Group Welpen);

    private static async Task<Welt> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var nutzer = new FakeUserLookupService();
        var verein = new Club { Name = "Hundesportverein Nord", CreatedAt = Am(2024, 3, 1) };
        db.Clubs.Add(verein);
        var leitung = Guid.NewGuid();
        nutzer.Register(leitung, "leitung@example.org", "Lena", "Leitung");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = leitung, Role = ClubRole.Verwaltung });
        var welpen = new Group { ClubId = verein.Id, TrainerId = leitung, Name = "Welpen", CreatedAt = Am(2024, 4, 1) };
        db.Groups.Add(welpen);
        await db.SaveChangesAsync();
        return new Welt(db, new ClubOverviewService(db, nutzer, new FesteUhr(Am(2026, 12, 2))), verein, leitung, welpen);
    }

    private static ClubMembership Mitglied(Welt w, DateTimeOffset seit, DateTimeOffset? geloescht = null) =>
        new() { ClubId = w.Verein.Id, UserId = Guid.NewGuid(), Status = ClubMembershipStatus.Approved, RequestedAt = seit, DecidedAt = seit, DeletedAt = geloescht };

    [Fact]
    public async Task Mitglieder_StandAmStichtag_AuchNachtraeglichAusgetretene()
    {
        var w = await AufbauenAsync();
        w.Db.ClubMemberships.AddRange(
            Mitglied(w, Am(2025, 5, 1)),                          // 2025 und 2026
            Mitglied(w, Am(2026, 2, 1)),                          // erst 2026
            Mitglied(w, Am(2024, 6, 1), Am(2026, 3, 1)),          // 2025 ja, 2026 (ausgetreten) nein
            Mitglied(w, Am(2025, 1, 1), Am(2025, 10, 1)),         // schon 2025 ausgetreten
            new ClubMembership { ClubId = w.Verein.Id, UserId = Guid.NewGuid(), Status = ClubMembershipStatus.Pending, RequestedAt = Am(2025, 1, 1) });
        await w.Db.SaveChangesAsync();

        var b2025 = (await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, 2025)).Value!;
        var b2026 = (await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, 2026)).Value!;

        Assert.Equal(2, b2025.MemberCount);
        Assert.Equal(new DateOnly(2025, 12, 31), b2025.AsOf);
        Assert.Equal(2, b2026.MemberCount);
        Assert.Equal(new DateOnly(2026, 12, 2), b2026.AsOf);
        Assert.Equal((2024, "Hundesportverein Nord"), (b2026.FirstYear, b2026.ClubName));
    }

    [Fact]
    public async Task Gruppen_MitgliederTermineZusagenUndAnmeldungenImJahr()
    {
        var w = await AufbauenAsync();
        var anna = Guid.NewGuid();
        var s1 = new GroupTrainingSession { ClubId = w.Verein.Id, GroupId = w.Welpen.Id, StartsAt = Am(2025, 3, 10) };
        w.Db.GroupMembers.AddRange(
            new GroupMember { GroupId = w.Welpen.Id, UserId = anna, JoinedAt = Am(2025, 1, 5) },
            new GroupMember { GroupId = w.Welpen.Id, UserId = Guid.NewGuid(), JoinedAt = Am(2026, 1, 5) },
            new GroupMember { GroupId = w.Welpen.Id, UserId = Guid.NewGuid(), JoinedAt = Am(2025, 1, 5), Status = GroupMemberStatus.Pending });
        w.Db.GroupTrainingSessions.AddRange(
            s1,
            new GroupTrainingSession { ClubId = w.Verein.Id, GroupId = w.Welpen.Id, StartsAt = Am(2025, 3, 17) },
            new GroupTrainingSession { ClubId = w.Verein.Id, GroupId = w.Welpen.Id, StartsAt = Am(2025, 3, 24), Status = GroupTrainingSessionStatus.Cancelled },
            new GroupTrainingSession { ClubId = w.Verein.Id, GroupId = w.Welpen.Id, StartsAt = Am(2026, 3, 10) });
        w.Db.GroupRegistrations.AddRange(
            new GroupRegistration { GroupId = w.Welpen.Id, FirstName = "Frida", LastName = "Fremd", DogName = "Rex", RegisteredAt = Am(2025, 6, 1) },
            new GroupRegistration { GroupId = w.Welpen.Id, FirstName = "Gabi", LastName = "Grün", DogName = "Bello", RegisteredAt = Am(2026, 6, 1) });
        await w.Db.SaveChangesAsync();
        w.Db.GroupTrainingSessionResponses.Add(new GroupTrainingSessionResponse { GroupTrainingSessionId = s1.Id, UserId = anna, IsAttending = true });
        await w.Db.SaveChangesAsync();

        var b = (await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, 2025)).Value!;

        var g = Assert.Single(b.Groups);
        Assert.Equal(("Welpen", 1, 2, 1, 1, 1), (g.Name, g.MemberCount, g.Planned, g.Cancelled, g.Attendances, g.Registrations));
        Assert.Equal(12, b.Months.Count);
        Assert.Equal((2025, 1), (b.Months[0].Year, b.Months[0].Month));
        Assert.Equal((2, 1, 1), (b.Months[2].Planned, b.Months[2].Cancelled, b.Months[2].Attendances));
        Assert.Equal(3, b.Months.Sum(m => m.Planned + m.Cancelled));
    }

    [Fact]
    public async Task Pruefungen_JeOrdnung_OhneAbgesagteTage()
    {
        var w = await AufbauenAsync();
        var sport = new Sport { Code = "X", Name = "Sport X" };
        var a = new Regulation { SportId = sport.Id, Name = "Ordnung A" };
        var b = new Regulation { SportId = sport.Id, Name = "Ordnung B" };
        w.Db.Sports.Add(sport);
        w.Db.Regulations.AddRange(a, b);
        var tag1 = new ClubExam { ClubId = w.Verein.Id, Date = new DateOnly(2025, 5, 10), Status = ClubExamStatus.Done };
        var tag2 = new ClubExam { ClubId = w.Verein.Id, Date = new DateOnly(2025, 9, 6), Status = ClubExamStatus.Done };
        var abgesagt = new ClubExam { ClubId = w.Verein.Id, Date = new DateOnly(2025, 10, 4), Status = ClubExamStatus.Cancelled };
        var anderesJahr = new ClubExam { ClubId = w.Verein.Id, Date = new DateOnly(2026, 5, 9), Status = ClubExamStatus.Done };
        w.Db.ClubExams.AddRange(tag1, tag2, abgesagt, anderesJahr);
        ClubExamEntry Team(ClubExam t, Regulation o, ClubExamResult e) => new() { ExamId = t.Id, RegulationId = o.Id, Result = e, GuestHandlerName = "Gast", GuestDogName = "Hund" };
        w.Db.ClubExamEntries.AddRange(
            Team(tag1, b, ClubExamResult.Passed), Team(tag1, b, ClubExamResult.Failed), Team(tag1, a, ClubExamResult.NotStarted),
            Team(tag2, b, ClubExamResult.Passed), Team(tag2, b, ClubExamResult.Open),
            Team(abgesagt, a, ClubExamResult.Passed), Team(anderesJahr, a, ClubExamResult.Passed));
        await w.Db.SaveChangesAsync();

        var bericht = (await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, 2025)).Value!;

        Assert.Equal(2, bericht.ExamDays);
        Assert.Equal(
            new[] { ("Ordnung A", 1, 0, 0, 1), ("Ordnung B", 4, 2, 1, 0) },
            bericht.Regulations.Select(o => (o.Name, o.Teams, o.Passed, o.Failed, o.NotStarted)).ToArray());
    }

    [Theory]
    [InlineData(2023)]
    [InlineData(2027)]
    public async Task JahrAusserhalb_IstEinFehler(int jahr)
    {
        var w = await AufbauenAsync();

        var r = await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, jahr);

        Assert.False(r.Succeeded);
        Assert.False(r.IsNotFound);
    }

    public static TheoryData<ClubRole, bool> Zugriff => new()
    {
        { 0, false },
        { ClubRole.Training | ClubRole.Ausbildungswart | ClubRole.Mitgliederverwaltung, false },
        { ClubRole.Vorstand, true },
        { ClubRole.Verwaltung, true },
    };

    [Theory]
    [MemberData(nameof(Zugriff))]
    public async Task Rechte_WieDieUebersicht_FremdeBekommenNichtGefunden(ClubRole rollen, bool erlaubt)
    {
        var w = await AufbauenAsync();
        var id = Guid.NewGuid();
        if (rollen != 0) w.Db.ClubTrainers.Add(new ClubTrainer { ClubId = w.Verein.Id, UserId = id, Role = rollen });
        await w.Db.SaveChangesAsync();

        var r = await w.Dienst.GetYearReportAsync(id, false, w.Verein.Id, 2026);

        Assert.Equal(erlaubt, r.Succeeded);
        if (!erlaubt) Assert.True(r.IsNotFound);
    }

    [Fact]
    public async Task Bericht_EnthaeltNurSummen_KeineNamenOderAdressen()
    {
        var w = await AufbauenAsync();
        w.Db.GroupRegistrations.Add(new GroupRegistration
        {
            GroupId = w.Welpen.Id, FirstName = "Frida", LastName = "Fremdname", DogName = "Rexname", Phone = "0123", RegisteredAt = Am(2026, 6, 1),
        });
        await w.Db.SaveChangesAsync();

        var json = JsonSerializer.Serialize((await w.Dienst.GetYearReportAsync(w.Leitung, false, w.Verein.Id, 2026)).Value!);

        Assert.DoesNotContain("Fremdname", json);
        Assert.DoesNotContain("Rexname", json);
        Assert.DoesNotContain("0123", json);
        Assert.DoesNotContain("@", json);
        Assert.DoesNotContain(w.Leitung.ToString(), json);
    }

    [Fact]
    public void Jahresbericht_SchalterAus_DerControllerAntwortetMit404()
    {
        // Betreiber 2.12.: Der Jahresbericht kommt mit 2.0, nicht vorab.
        Assert.NotEmpty(typeof(ClubsController).GetMethod(nameof(ClubsController.GetYearReport))!
            .GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }
}
