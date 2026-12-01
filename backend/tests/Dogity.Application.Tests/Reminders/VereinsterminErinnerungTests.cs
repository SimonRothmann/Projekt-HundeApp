using Dogity.Application.Common;
using Dogity.Application.Reminders;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace Dogity.Application.Tests.Reminders;

/// <summary>Die Erinnerung am Vortag für Vereinstermine (Vorschau Vereinsleben): wie bei Gruppenterminen, nur für Vereinsleute.</summary>
public class VereinsterminErinnerungTests
{
    private sealed class Uhr(DateTimeOffset jetzt) : TimeProvider
    {
        public DateTimeOffset Jetzt { get; set; } = jetzt;
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    // Donnerstag, 22.10.2026, 18:30 Uhr deutscher Zeit (CEST); der Termin liegt am Freitag um 18:00 Uhr.
    private static DateTimeOffset Utc(int tag, int stunde, int minute = 0) => new(2026, 10, tag, stunde, minute, 0, TimeSpan.Zero);

    private sealed record Szene(ApplicationDbContext Db, FakeNotificationService Meldungen, Uhr Uhr, ErinnerungService Dienst, Club Verein, Guid TerminId);

    private static async Task<Szene> AufbauenAsync(bool schalter, GroupTrainingSessionStatus status = GroupTrainingSessionStatus.Planned)
    {
        var db = InMemoryDbContext.Create();
        var meldungen = new FakeNotificationService();
        var uhr = new Uhr(Utc(22, 16, 30));
        var verein = new Club { Name = "Verein" };
        var termin = new ClubEvent { ClubId = verein.Id, Title = "Sommerfest", StartsAt = Utc(23, 16), DurationMinutes = 120, Status = status };
        db.Clubs.Add(verein);
        db.ClubEvents.Add(termin);
        await db.SaveChangesAsync();
        var dienst = new ErinnerungService(db, meldungen, uhr, new FakeUserLookupService(), NullLogger<ErinnerungService>.Instance, new Vorschau(schalter));
        return new Szene(db, meldungen, uhr, dienst, verein, termin.Id);
    }

    private static async Task<Guid> MitgliedAsync(Szene s, bool? kommt = null)
    {
        var id = Guid.NewGuid();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
        if (kommt is { } k)
            s.Db.ClubEventResponses.Add(new ClubEventResponse { ClubEventId = s.TerminId, UserId = id, IsAttending = k });
        await s.Db.SaveChangesAsync();
        return id;
    }

    [Fact]
    public async Task Vereinstermin_Zusager_Offene_Absager_Trainerin_SchalterAn()
    {
        var s = await AufbauenAsync(true);
        var zusager = await MitgliedAsync(s, kommt: true);
        var offen = await MitgliedAsync(s);
        var absager = await MitgliedAsync(s, kommt: false);
        var eingeladen = Guid.NewGuid();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = eingeladen, Status = ClubMembershipStatus.Invited });
        var trainerin = Guid.NewGuid();
        s.Db.ClubTrainers.Add(new ClubTrainer { ClubId = s.Verein.Id, UserId = trainerin, Role = ClubRole.Verwaltung });
        await s.Db.SaveChangesAsync();

        var anzahl = await s.Dienst.VersendeFaelligeAsync();

        Assert.Equal(3, anzahl);
        var gesendet = s.Meldungen.Created;
        Assert.Equal("Morgen 18:00: Sommerfest - du hast zugesagt.", Assert.Single(gesendet, g => g.UserId == zusager).Message);
        Assert.Equal("Morgen 18:00: Sommerfest - kommst du?", Assert.Single(gesendet, g => g.UserId == offen).Message);
        Assert.Single(gesendet, g => g.UserId == trainerin);
        Assert.DoesNotContain(gesendet, g => g.UserId == absager || g.UserId == eingeladen);
        Assert.All(gesendet, g => Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", g.LinkPath));
        Assert.Empty(s.Meldungen.Wichtige);
    }

    [Fact]
    public async Task Vereinstermin_ZweiterLauf_SchicktNichtsNochmal()
    {
        var s = await AufbauenAsync(true);
        await MitgliedAsync(s);

        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        s.Uhr.Jetzt = Utc(22, 16, 40);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        Assert.Single(s.Meldungen.Created);
    }

    [Fact]
    public async Task Vereinstermin_SchalterAus_KommtNichts()
    {
        var s = await AufbauenAsync(false);
        await MitgliedAsync(s);

        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        Assert.Empty(s.Meldungen.Created);
    }

    [Fact]
    public async Task Vereinstermin_Abgesagt_KommtNichts()
    {
        var s = await AufbauenAsync(true, GroupTrainingSessionStatus.Cancelled);
        await MitgliedAsync(s);

        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
    }
}
