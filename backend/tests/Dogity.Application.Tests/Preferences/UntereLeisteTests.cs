using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Preferences;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;

namespace Dogity.Application.Tests.Preferences;

/// <summary>Untere Leiste am Telefon (Vorschau Vereinsleben): Speichern je Konto, Prüfung der Schlüssel, Export, Schalter.</summary>
public class UntereLeisteTests
{
    private static PreferenceService Service(out Dogity.Infrastructure.Persistence.ApplicationDbContext db)
    {
        db = InMemoryDbContext.Create();
        return new PreferenceService(db);
    }

    [Fact]
    public async Task OhneAuswahl_GiltDieVorgabe()
    {
        var service = Service(out _);

        Assert.Null((await service.GetAsync(Guid.NewGuid())).Value!.BottomNavItems);
    }

    [Fact]
    public async Task Auswahl_WirdInFesterReihenfolgeGespeichert_UndJeKontoGetrennt()
    {
        var service = Service(out _);
        var ich = Guid.NewGuid();
        var anderer = Guid.NewGuid();

        var ergebnis = await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest(["statistiken", "hunde", "hunde"]));

        Assert.True(ergebnis.Succeeded);
        Assert.Equal(["hunde", "statistiken"], (await service.GetAsync(ich)).Value!.BottomNavItems);
        Assert.Null((await service.GetAsync(anderer)).Value!.BottomNavItems);
    }

    [Fact]
    public async Task LeereAuswahl_BleibtLeer_UndNullSetztAufDieVorgabeZurueck()
    {
        var service = Service(out _);
        var ich = Guid.NewGuid();

        await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest([]));
        Assert.Empty((await service.GetAsync(ich)).Value!.BottomNavItems!);

        await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest(null));
        Assert.Null((await service.GetAsync(ich)).Value!.BottomNavItems);
    }

    [Fact]
    public async Task UnbekannterSchluessel_WirdAbgelehnt_UndNichtGespeichert()
    {
        var service = Service(out _);
        var ich = Guid.NewGuid();
        await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest(["hunde"]));

        var ergebnis = await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest(["hunde", "profil"]));

        Assert.False(ergebnis.Succeeded);
        Assert.Equal(["hunde"], (await service.GetAsync(ich)).Value!.BottomNavItems);
    }

    [Fact]
    public async Task MehrAlsVierWaehlbare_WerdenAbgelehnt_AlleVierGehen()
    {
        var service = Service(out _);
        var ich = Guid.NewGuid();

        Assert.False((await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest([.. Leiste.Waehlbar]))).Succeeded);
        Assert.True((await service.UpdateBottomNavAsync(ich, new UpdateBottomNavRequest([.. Leiste.Waehlbar.Take(Leiste.MaxWaehlbar)]))).Succeeded);
    }

    [Fact]
    public async Task Export_NenntDieAuswahl()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        var ich = Guid.NewGuid();
        lookup.Register(ich, "ich@test.de", "Max", "Muster");
        await new PreferenceService(db).UpdateBottomNavAsync(ich, new UpdateBottomNavRequest(["verein", "admin"]));

        var export = (await new AccountDataService(db, lookup, new FakeNotificationService()).ExportAsync(ich)).Value!;

        Assert.Equal(["verein", "admin"], export.Einstellungen!.UntereLeiste);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public void Endpunkt_AntwortetBeiAusgeschaltetemSchalterMit404(bool schalter, bool erwartet404)
    {
        var dienste = new ServiceCollection().AddSingleton(new Vorschau(schalter)).BuildServiceProvider();
        var http = new DefaultHttpContext { RequestServices = dienste };
        var aktion = new ActionContext(http, new RouteData(), new ActionDescriptor());
        var kontext = new ActionExecutingContext(aktion, [], new Dictionary<string, object?>(), controller: new object());

        new VorschauVereinslebenAttribute().OnActionExecuting(kontext);

        Assert.Equal(erwartet404, kontext.Result is NotFoundResult);
    }

    [Fact]
    public void LeistenEndpunkt_TraegtDenSchalter()
    {
        var methode = typeof(PreferencesController).GetMethod(nameof(PreferencesController.UpdateBottomNav))!;

        Assert.NotEmpty(methode.GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    [Fact]
    public async Task ClubMember_MitAngenommenerMitgliedschaftOderRolle()
    {
        var db = InMemoryDbContext.Create();
        var verein = new Club { Name = "Testverein" };
        db.Clubs.Add(verein);
        var angenommen = Guid.NewGuid();
        var eingeladen = Guid.NewGuid();
        var angefragt = Guid.NewGuid();
        var nurRolle = Guid.NewGuid();
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = nurRolle, Role = ClubRole.Verwaltung });
        db.ClubMemberships.AddRange(
            new ClubMembership { ClubId = verein.Id, UserId = angenommen, Status = ClubMembershipStatus.Approved },
            new ClubMembership { ClubId = verein.Id, UserId = eingeladen, Status = ClubMembershipStatus.Invited },
            new ClubMembership { ClubId = verein.Id, UserId = angefragt, Status = ClubMembershipStatus.Pending });
        await db.SaveChangesAsync();
        var vereine = new ClubService(db, new FakeUserLookupService(), new FakeNotificationService(), new TrainerRoleService(db, new FakeUserLookupService()), new Vorschau(false));

        Assert.True(await vereine.IsMemberAnywhereAsync(angenommen));
        Assert.True(await vereine.IsMemberAnywhereAsync(nurRolle));
        Assert.False(await vereine.IsMemberAnywhereAsync(eingeladen));
        Assert.False(await vereine.IsMemberAnywhereAsync(angefragt));
        Assert.False(await vereine.IsMemberAnywhereAsync(Guid.NewGuid()));
    }
}
