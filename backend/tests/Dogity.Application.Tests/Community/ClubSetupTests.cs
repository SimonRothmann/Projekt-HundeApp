using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;

namespace Dogity.Application.Tests.Community;

/// <summary>Checkliste "Verein einrichten" (VE1): jede Bedingung, die Rechte und der Vorschau-Schalter.</summary>
public class ClubSetupTests
{
    private sealed class Szene
    {
        public required ApplicationDbContext Db { get; init; }
        public required ClubSetupService Dienst { get; init; }
        public required Club Verein { get; init; }
        public required Guid Verwaltung { get; init; }
    }

    private static async Task<Szene> AufbauenAsync()
    {
        var db = InMemoryDbContext.Create();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        var verwaltung = Guid.NewGuid();
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        await db.SaveChangesAsync();
        return new Szene { Db = db, Dienst = new ClubSetupService(db, TimeProvider.System), Verein = verein, Verwaltung = verwaltung };
    }

    private static async Task<ClubSetupDto> StandAsync(Szene s) => (await s.Dienst.GetAsync(s.Verwaltung, s.Verein.Id)).Value!;

    [Fact]
    public async Task LeererVerein_NichtsErledigt()
    {
        var s = await AufbauenAsync();
        Assert.Equal(new ClubSetupDto(false, false, false, false, false, false, false, false), await StandAsync(s));
    }

    [Fact]
    public async Task Beschreibung_NurMitInhalt()
    {
        var s = await AufbauenAsync();
        s.Verein.Description = "   ";
        await s.Db.SaveChangesAsync();
        Assert.False((await StandAsync(s)).Beschreibung);
        s.Verein.Description = "Wir trainieren dienstags.";
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Beschreibung);
    }

    [Fact]
    public async Task Gruppe_UndTrainerin_VerwaltungAlsHauptverantwortlicheZaehltNicht()
    {
        var s = await AufbauenAsync();
        var gruppe = new Group { Name = "Dienstag", ClubId = s.Verein.Id, TrainerId = s.Verwaltung };
        s.Db.Groups.Add(gruppe);
        await s.Db.SaveChangesAsync();
        var stand = await StandAsync(s);
        Assert.True(stand.Gruppe);
        Assert.False(stand.Trainerin);

        s.Db.GroupTrainers.Add(new GroupTrainer { GroupId = gruppe.Id, UserId = Guid.NewGuid(), Status = GroupTrainerStatus.Invited });
        await s.Db.SaveChangesAsync();
        Assert.False((await StandAsync(s)).Trainerin);

        s.Db.GroupTrainers.Add(new GroupTrainer { GroupId = gruppe.Id, UserId = Guid.NewGuid(), Status = GroupTrainerStatus.Active });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Trainerin);
    }

    [Fact]
    public async Task Trainerin_AuchWennHauptverantwortlicheKeineVerwaltungIst()
    {
        var s = await AufbauenAsync();
        s.Db.Groups.Add(new Group { Name = "Dienstag", ClubId = s.Verein.Id, TrainerId = Guid.NewGuid() });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Trainerin);
    }

    [Fact]
    public async Task Mitglieder_ZweiFreigegebeneAusserDerEigenen()
    {
        var s = await AufbauenAsync();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = s.Verwaltung, Status = ClubMembershipStatus.Approved });
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = Guid.NewGuid(), Status = ClubMembershipStatus.Approved });
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = Guid.NewGuid(), Status = ClubMembershipStatus.Pending });
        await s.Db.SaveChangesAsync();
        Assert.False((await StandAsync(s)).Mitglieder);

        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = Guid.NewGuid(), Status = ClubMembershipStatus.Approved });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Mitglieder);
    }

    [Fact]
    public async Task Mitgliederliste_MindestensEinDatensatz()
    {
        var s = await AufbauenAsync();
        s.Db.ClubMemberRecords.Add(new ClubMemberRecord { ClubId = s.Verein.Id, FirstName = "Max", LastName = "Muster" });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Mitgliederliste);
    }

    [Fact]
    public async Task Termin_NurKuenftigeUndNichtAbgesagte_VereinsterminOderGruppentermin()
    {
        var s = await AufbauenAsync();
        var gruppe = new Group { Name = "Dienstag", ClubId = s.Verein.Id, TrainerId = s.Verwaltung };
        s.Db.Groups.Add(gruppe);
        s.Db.ClubEvents.Add(new ClubEvent { ClubId = s.Verein.Id, Title = "Alt", StartsAt = DateTimeOffset.UtcNow.AddDays(-3) });
        s.Db.ClubEvents.Add(new ClubEvent { ClubId = s.Verein.Id, Title = "Abgesagt", StartsAt = DateTimeOffset.UtcNow.AddDays(3), Status = GroupTrainingSessionStatus.Cancelled });
        await s.Db.SaveChangesAsync();
        Assert.False((await StandAsync(s)).Termin);

        s.Db.GroupTrainingSessions.Add(new GroupTrainingSession { ClubId = s.Verein.Id, GroupId = gruppe.Id, StartsAt = DateTimeOffset.UtcNow.AddDays(2) });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Termin);
    }

    [Fact]
    public async Task Termin_VereinstermineZaehlenAuch()
    {
        var s = await AufbauenAsync();
        s.Db.ClubEvents.Add(new ClubEvent { ClubId = s.Verein.Id, Title = "Versammlung", StartsAt = DateTimeOffset.UtcNow.AddDays(5) });
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).Termin);
    }

    [Fact]
    public async Task ArbeitsstundenSoll_Gesetzt()
    {
        var s = await AufbauenAsync();
        s.Verein.WorkHoursTargetPerYear = 10;
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).ArbeitsstundenSoll);
    }

    [Fact]
    public async Task Rechte_NurVerwaltung_SonstNichtGefunden()
    {
        var s = await AufbauenAsync();
        var vorstand = Guid.NewGuid();
        var training = Guid.NewGuid();
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.Verein.Id, UserId = vorstand, Role = ClubRole.Vorstand | ClubRole.Mitgliederverwaltung });
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.Verein.Id, UserId = training, Role = ClubRole.Training });
        await s.Db.SaveChangesAsync();

        foreach (var fremd in new[] { vorstand, training, Guid.NewGuid() })
            Assert.True((await s.Dienst.GetAsync(fremd, s.Verein.Id)).IsNotFound);
        Assert.True((await s.Dienst.GetAsync(s.Verwaltung, Guid.NewGuid())).IsNotFound);
    }

    [Fact]
    public async Task OeffentlicheSeite_ErledigtMitAktivemSchalter()
    {
        var s = await AufbauenAsync();
        Assert.False((await StandAsync(s)).OeffentlicheSeite);
        s.Verein.OeffentlichAktiv = true;
        await s.Db.SaveChangesAsync();
        Assert.True((await StandAsync(s)).OeffentlicheSeite);
    }

    [Fact]
    public void Controller_HinterVorschauSchalter() =>
        Assert.NotEmpty(typeof(ClubSetupController).GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
}
