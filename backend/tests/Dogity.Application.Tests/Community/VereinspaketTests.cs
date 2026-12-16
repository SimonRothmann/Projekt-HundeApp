using System.Reflection;
using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Reminders;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Notifications;
using Dogity.Infrastructure.Identity;
using Microsoft.Extensions.Logging.Abstractions;

namespace Dogity.Application.Tests.Community;

/// <summary>Vereinspaket (VP1): Statusfunktion, Speichern, Sicht der Verwaltung, Erinnerung an die Admins. Nichts wird gesperrt.</summary>
public class VereinspaketTests
{
    private static readonly DateOnly Heute = new(2026, 12, 16);

    private sealed class Uhr(DateTimeOffset jetzt) : TimeProvider
    {
        public DateTimeOffset Jetzt { get; set; } = jetzt;
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    // Mittwoch, 16.12.2026, 12:00 Uhr deutscher Zeit (MEZ).
    private static readonly DateTimeOffset Mittag = new(2026, 12, 16, 11, 0, 0, TimeSpan.Zero);

    // ---------------------------------------------------------------- Statusfunktion

    [Theory]
    [InlineData(null, null, PaketStatus.Keins)]
    [InlineData("2026-12-16", null, PaketStatus.Test)]      // Grenztag: einschließlich
    [InlineData("2026-12-15", null, PaketStatus.Abgelaufen)]
    [InlineData(null, "2026-12-16", PaketStatus.Bezahlt)]
    [InlineData(null, "2026-12-15", PaketStatus.Abgelaufen)]
    [InlineData("2027-03-01", "2026-12-16", PaketStatus.Bezahlt)] // bezahlt geht vor Test
    [InlineData("2026-12-01", "2027-12-16", PaketStatus.Bezahlt)]
    [InlineData("2027-01-10", "2026-01-10", PaketStatus.Test)]    // Bezahlzeit vorbei, Test läuft noch
    public void Status_AlleFaelle(string? test, string? bezahlt, PaketStatus erwartet)
    {
        var (status, _) = Vereinspaket.Berechne(Datum(test), Datum(bezahlt), Heute);
        Assert.Equal(erwartet, status);
    }

    [Fact]
    public void GiltBis_IstDasSpaetereDatum()
    {
        Assert.Equal(new DateOnly(2027, 3, 1), Vereinspaket.Berechne(new(2027, 3, 1), new(2026, 12, 20), Heute).GiltBis);
        Assert.Null(Vereinspaket.Berechne(null, null, Heute).GiltBis);
        Assert.Equal(new DateOnly(2026, 12, 1), Vereinspaket.Berechne(new(2026, 12, 1), null, Heute).GiltBis);
    }

    [Fact]
    public void EinJahr_RechnetAbDemSpaeterenVonHeuteUndBisherigemDatum()
    {
        Assert.Equal(new DateOnly(2027, 12, 16), Vereinspaket.EinJahrAb(null, Heute));
        Assert.Equal(new DateOnly(2027, 12, 16), Vereinspaket.EinJahrAb(new(2026, 1, 1), Heute));
        Assert.Equal(new DateOnly(2028, 2, 1), Vereinspaket.EinJahrAb(new(2027, 2, 1), Heute));
    }

    private static DateOnly? Datum(string? s) => s is null ? null : DateOnly.Parse(s);

    // ---------------------------------------------------------------- Service

    private static (VereinspaketService Dienst, Infrastructure.Persistence.ApplicationDbContext Db) Dienst()
    {
        var db = InMemoryDbContext.Create();
        return (new VereinspaketService(db, new Uhr(Mittag)), db);
    }

    [Fact]
    public async Task Speichern_UndListe_ZeigtStatus_OhneGastVereine()
    {
        var (dienst, db) = Dienst();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        db.Clubs.Add(new Club { Name = "Gast", GuestUntil = Mittag.AddHours(4) });
        await db.SaveChangesAsync();

        var r = await dienst.SetAsync(verein.Id, new SetVereinspaketRequest(new(2027, 3, 16), null, "  Name e.V.  ", "Weg 1\n12345 Ort", "k@verein.de", "  "));
        Assert.True(r.Succeeded);
        Assert.Equal(PaketStatus.Test, r.Value!.Status);
        Assert.Equal("Name e.V.", r.Value.Rechnungsname);
        Assert.Null(r.Value.Notiz);

        var liste = (await dienst.GetAllAsync()).Value!;
        Assert.Equal("Verein", Assert.Single(liste).ClubName);
        Assert.True(await dienst.HatVereinspaketAsync(verein.Id));
    }

    [Fact]
    public async Task Speichern_PrueftLaengeEmailUndVerein()
    {
        var (dienst, db) = Dienst();
        var verein = new Club { Name = "Verein" };
        db.Clubs.Add(verein);
        await db.SaveChangesAsync();

        Assert.False((await dienst.SetAsync(verein.Id, new(null, null, new string('x', Textlaengen.PaketRechnungsname + 1), null, null, null))).Succeeded);
        Assert.False((await dienst.SetAsync(verein.Id, new(null, null, null, null, "keine-adresse", null))).Succeeded);
        Assert.True((await dienst.SetAsync(Guid.NewGuid(), new(null, null, null, null, null, null))).IsNotFound);
    }

    [Fact]
    public async Task Verwaltung_SiehtNurStand_AndereBekommenNotFound()
    {
        var (dienst, db) = Dienst();
        var verein = new Club { Name = "Verein", PaketTestBis = new(2027, 1, 1), PaketNotiz = "geheim" };
        var verwaltung = Guid.NewGuid();
        var training = Guid.NewGuid();
        db.Clubs.Add(verein);
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = training, Role = ClubRole.Training });
        await db.SaveChangesAsync();

        var ok = await dienst.GetFuerVerwaltungAsync(verwaltung, verein.Id);
        Assert.Equal(PaketStatus.Test, ok.Value!.Status);
        Assert.True((await dienst.GetFuerVerwaltungAsync(training, verein.Id)).IsNotFound);
        Assert.True((await dienst.GetFuerVerwaltungAsync(Guid.NewGuid(), verein.Id)).IsNotFound);
    }

    // ---------------------------------------------------------------- Controller: Rechte und Schalter

    [Theory]
    [InlineData(typeof(AdminController), nameof(AdminController.GetClubPakete))]
    [InlineData(typeof(AdminController), nameof(AdminController.SetClubPaket))]
    [InlineData(typeof(ClubsController), nameof(ClubsController.GetPaket))]
    public void Endpunkte_LiegenHinterDemSchalter_UndLockernDieRechteNicht(Type controller, string methode)
    {
        var m = controller.GetMethod(methode)!;
        Assert.NotEmpty(m.GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
        Assert.Empty(m.GetCustomAttributes(typeof(Microsoft.AspNetCore.Authorization.AllowAnonymousAttribute), inherit: true));
    }

    [Fact]
    public void AdminEndpunkte_BleibenNurFuerAdmins()
    {
        var klasse = typeof(AdminController).GetCustomAttributes<Microsoft.AspNetCore.Authorization.AuthorizeAttribute>().First();
        Assert.Equal(Roles.Admin, klasse.Roles);
        Assert.Empty(typeof(AdminController).GetMethod(nameof(AdminController.SetClubPaket))!.GetCustomAttributes<Microsoft.AspNetCore.Authorization.AuthorizeAttribute>());
    }

    // ---------------------------------------------------------------- Erinnerung (reine Regeln)

    private static readonly Guid Admin = Guid.NewGuid();
    private static readonly Guid ClubId = Guid.NewGuid();
    private static readonly IReadOnlySet<ErinnerungsSchluessel> NichtsGesendet = new HashSet<ErinnerungsSchluessel>();

    private static IReadOnlyList<FaelligeErinnerung> Regeln(DateOnly? test, DateOnly? bezahlt, DateTimeOffset? jetzt = null, IReadOnlySet<ErinnerungsSchluessel>? gesendet = null) =>
        Erinnerungsregeln.VereinspaketErinnerungen(jetzt ?? Mittag, [new PaketKandidat(ClubId, "Verein", test, bezahlt)], [Admin], gesendet ?? NichtsGesendet);

    [Theory]
    [InlineData(31, false)]
    [InlineData(30, true)]
    [InlineData(8, true)]
    [InlineData(7, true)]
    [InlineData(0, true)]
    [InlineData(-1, true)]
    [InlineData(-3, true)]
    [InlineData(-4, false)]
    public void Regel_Zeitfenster(int tageBisEnde, bool faellig)
    {
        var ende = Heute.AddDays(tageBisEnde);
        Assert.Equal(faellig, Regeln(ende, null).Count == 1);
    }

    [Fact]
    public void Regel_StufenSchliessenEinanderAus_UndTypenPassen()
    {
        Assert.Equal(ReminderType.VereinspaketFrist30, Assert.Single(Regeln(Heute.AddDays(30), null)).Schluessel.Typ);
        Assert.Equal(ReminderType.VereinspaketFrist7, Assert.Single(Regeln(Heute.AddDays(7), null)).Schluessel.Typ);
        Assert.Equal(ReminderType.VereinspaketAbgelaufen, Assert.Single(Regeln(Heute.AddDays(-1), null)).Schluessel.Typ);
    }

    [Fact]
    public void Regel_Texte_JeStand()
    {
        Assert.Equal("Vereinspaket {verein}: Testzeit endet am {datum}.", Regeln(Heute.AddDays(7), null)[0].Meldung.Vorlage);
        Assert.Equal("Vereinspaket {verein}: bezahlt bis {datum} - Rechnung schicken.", Regeln(null, Heute.AddDays(7))[0].Meldung.Vorlage);
        Assert.Equal("Vereinspaket {verein}: seit {datum} abgelaufen.", Regeln(Heute.AddDays(-1), null)[0].Meldung.Vorlage);
    }

    [Fact]
    public void Regel_KeineDoppelung_UndKeinPaketNichts()
    {
        var erste = Regeln(Heute.AddDays(7), null);
        var gesendet = erste.Select(e => e.Schluessel).ToHashSet();
        Assert.Empty(Regeln(Heute.AddDays(7), null, gesendet: gesendet));
        // Verlängert: neues Ende, neue Erinnerung.
        Assert.Single(Regeln(Heute.AddDays(6), null, gesendet: gesendet));
        Assert.Empty(Regeln(null, null));
    }

    [Fact]
    public void Regel_NurImVersandfenster()
    {
        var nachts = new DateTimeOffset(2026, 12, 16, 3, 0, 0, TimeSpan.Zero);
        Assert.Empty(Regeln(Heute.AddDays(7), null, nachts));
    }

    // ---------------------------------------------------------------- Erinnerung (Dienst gegen Datenbank)

    private static async Task<(ErinnerungService Dienst, FakeNotificationService Meldungen)> DienstMitVereinAsync(bool schalter)
    {
        var db = InMemoryDbContext.Create();
        var meldungen = new FakeNotificationService();
        var lookup = new FakeUserLookupService();
        lookup.Rollen["ADMIN"] = [Admin];
        db.Clubs.Add(new Club { Name = "Verein", PaketTestBis = Heute.AddDays(7) });
        await db.SaveChangesAsync();
        return (new ErinnerungService(db, meldungen, new Uhr(Mittag), lookup, NullLogger<ErinnerungService>.Instance, new Vorschau(schalter)), meldungen);
    }

    [Fact]
    public async Task Dienst_SchicktAnAdmins_EinmalUndNurMitSchalter()
    {
        var (dienst, meldungen) = await DienstMitVereinAsync(true);
        Assert.Equal(1, await dienst.VersendeFaelligeAsync());
        Assert.Equal(0, await dienst.VersendeFaelligeAsync());
        var m = Assert.Single(meldungen.Created);
        Assert.Equal(Admin, m.UserId);
        Assert.Contains("Verein", m.Message);
        Assert.Equal("/admin/vereine", m.LinkPath);

        var (aus, meldungenAus) = await DienstMitVereinAsync(false);
        Assert.Equal(0, await aus.VersendeFaelligeAsync());
        Assert.Empty(meldungenAus.Created);
    }
}
