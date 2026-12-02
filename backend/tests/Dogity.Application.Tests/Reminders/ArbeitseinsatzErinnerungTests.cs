using Dogity.Application.Common;
using Dogity.Application.Reminders;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.Extensions.Logging.Abstractions;

namespace Dogity.Application.Tests.Reminders;

/// <summary>Die Erinnerung am Vortag für Arbeitseinsätze (VL9, Vorschau Vereinsleben): nur wer zugesagt hat.</summary>
public class ArbeitseinsatzErinnerungTests
{
    private sealed class Uhr(DateTimeOffset jetzt) : TimeProvider
    {
        public DateTimeOffset Jetzt { get; set; } = jetzt;
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    // Donnerstag, 22.10.2026, 18:30 Uhr deutscher Zeit (CEST); der Einsatz liegt am Freitag, 23.10.
    private static DateTimeOffset Utc(int tag, int stunde, int minute = 0) => new(2026, 10, tag, stunde, minute, 0, TimeSpan.Zero);

    private sealed record Szene(ApplicationDbContext Db, FakeNotificationService Meldungen, Uhr Uhr, ErinnerungService Dienst, Club Verein, Guid EinsatzId);

    private static async Task<Szene> AufbauenAsync(bool schalter, int tag = 23)
    {
        var db = InMemoryDbContext.Create();
        var meldungen = new FakeNotificationService();
        var uhr = new Uhr(Utc(22, 16, 30));
        var verein = new Club { Name = "Verein" };
        var einsatz = new ClubWorkEvent { ClubId = verein.Id, Title = "Frühjahrsputz", Date = new DateOnly(2026, 10, tag), DurationMinutes = 120 };
        db.Clubs.Add(verein);
        db.ClubWorkEvents.Add(einsatz);
        await db.SaveChangesAsync();
        var dienst = new ErinnerungService(db, meldungen, uhr, new FakeUserLookupService(), NullLogger<ErinnerungService>.Instance, new Vorschau(schalter));
        return new Szene(db, meldungen, uhr, dienst, verein, einsatz.Id);
    }

    private static async Task<Guid> PersonAsync(Szene s, bool? kommt)
    {
        var id = Guid.NewGuid();
        s.Db.ClubMemberships.Add(new ClubMembership { ClubId = s.Verein.Id, UserId = id, Status = ClubMembershipStatus.Approved });
        if (kommt is { } k)
            s.Db.ClubWorkSignups.Add(new ClubWorkSignup { ClubWorkEventId = s.EinsatzId, UserId = id, IsComing = k });
        await s.Db.SaveChangesAsync();
        return id;
    }

    [Fact]
    public async Task Zusagerin_BekommtErinnerung_AbsagerinUndOffeneNicht()
    {
        var s = await AufbauenAsync(true);
        var zusager = await PersonAsync(s, true);
        await PersonAsync(s, false);
        await PersonAsync(s, null);

        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());

        var gesendet = Assert.Single(s.Meldungen.Created);
        Assert.Equal(zusager, gesendet.UserId);
        Assert.Equal("Morgen: Arbeitseinsatz Frühjahrsputz.", gesendet.Message);
        Assert.Equal($"/verein/kalender?verein={s.Verein.Id}", gesendet.LinkPath);
    }

    [Fact]
    public async Task ZweiterLauf_SchicktNichtsNochmal()
    {
        var s = await AufbauenAsync(true);
        await PersonAsync(s, true);

        Assert.Equal(1, await s.Dienst.VersendeFaelligeAsync());
        s.Uhr.Jetzt = Utc(22, 16, 40);
        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
        Assert.Single(s.Meldungen.Created);
    }

    [Fact]
    public async Task SchalterAus_UndEinsatzNichtAmFolgetag_KommtNichts()
    {
        var aus = await AufbauenAsync(false);
        await PersonAsync(aus, true);
        Assert.Equal(0, await aus.Dienst.VersendeFaelligeAsync());

        var anderer = await AufbauenAsync(true, tag: 25);
        await PersonAsync(anderer, true);
        Assert.Equal(0, await anderer.Dienst.VersendeFaelligeAsync());
        Assert.Empty(anderer.Meldungen.Created);
    }

    [Fact]
    public async Task VorAchtzehnUhr_KommtNochNichts()
    {
        var s = await AufbauenAsync(true);
        await PersonAsync(s, true);
        s.Uhr.Jetzt = Utc(22, 14, 30);

        Assert.Equal(0, await s.Dienst.VersendeFaelligeAsync());
    }
}
