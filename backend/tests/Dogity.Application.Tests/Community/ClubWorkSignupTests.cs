using Dogity.Api.Controllers;
using Dogity.Api.Hosting;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Community;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Community;

/// <summary>
/// Arbeitsstunden ausbauen (VL9, Vorschau Vereinsleben): freiwilliges Soll je Verein, Zu- und Absagen zu Einsätzen
/// als reine Planung, Abhaken aus den Zusagen, 180 Tage Vorlauf, Absage-Hinweis, Stand je Person. Ohne den Schalter
/// verhält sich alles wie vorher.
/// </summary>
public class ClubWorkSignupTests
{
    private static readonly DateTimeOffset Jetzt = new(2026, 10, 20, 12, 0, 0, TimeSpan.Zero);
    private static readonly DateOnly Heute = new(2026, 10, 20);

    private sealed class FesteUhr : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => Jetzt;
    }

    private sealed record Welt(
        ApplicationDbContext Db,
        FakeUserLookupService Nutzer,
        FakeNotificationService Meldungen,
        ClubWorkService Dienst,
        Club Verein,
        Guid Verwaltung,
        Guid Vorstand,
        Guid Max,
        Guid Anna,
        Guid Fremde);

    private static async Task<Welt> AufbauenAsync(bool schalter = true)
    {
        var db = InMemoryDbContext.Create();
        var nutzer = new FakeUserLookupService();
        var meldungen = new FakeNotificationService();
        var verein = new Club { Name = "Hundesportverein Nord" };
        db.Clubs.Add(verein);
        var verwaltung = Guid.NewGuid();
        nutzer.Register(verwaltung, "verwaltung@example.org", "Vera", "Verwaltung");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = verwaltung, Role = ClubRole.Verwaltung });
        var vorstand = Guid.NewGuid();
        nutzer.Register(vorstand, "vorstand@example.org", "Volker", "Vorstand");
        db.ClubTrainers.Add(new ClubTrainer { ClubId = verein.Id, UserId = vorstand, Role = ClubRole.Vorstand });
        var max = Guid.NewGuid();
        nutzer.Register(max, "max@example.org", "Max", "Mustermann");
        var anna = Guid.NewGuid();
        nutzer.Register(anna, "anna@example.org", "Anna", "Abel");
        db.ClubMemberships.AddRange(
            new ClubMembership { ClubId = verein.Id, UserId = max, Status = ClubMembershipStatus.Approved },
            new ClubMembership { ClubId = verein.Id, UserId = anna, Status = ClubMembershipStatus.Approved });
        var fremde = Guid.NewGuid();
        nutzer.Register(fremde, "fremde@example.org", "Frieda", "Fremd");
        await db.SaveChangesAsync();
        return new Welt(db, nutzer, meldungen, new ClubWorkService(db, nutzer, meldungen, new Vorschau(schalter), new FesteUhr()), verein, verwaltung, vorstand, max, anna, fremde);
    }

    private static async Task<Guid> AnlegenAsync(Welt w, int tage = 5, string titel = "Frühjahrsputz")
    {
        var einsatz = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, new SaveClubWorkEventRequest(Heute.AddDays(tage), titel, null, 120));
        Assert.True(einsatz.Succeeded, string.Join(";", einsatz.Errors));
        return einsatz.Value!.Id;
    }

    // ------------------------------------------------------------ Soll

    [Fact]
    public async Task Soll_NurDieVerwaltungSetzt_VorstandUndMitgliedNicht()
    {
        var w = await AufbauenAsync();
        var id = w.Verein.Id;

        Assert.True((await w.Dienst.SetTargetAsync(w.Vorstand, id, new SetClubWorkTargetRequest(10))).IsNotFound);
        Assert.True((await w.Dienst.SetTargetAsync(w.Max, id, new SetClubWorkTargetRequest(10))).IsNotFound);
        Assert.True((await w.Dienst.SetTargetAsync(w.Fremde, id, new SetClubWorkTargetRequest(10))).IsNotFound);
        Assert.Null((await w.Db.Clubs.SingleAsync()).WorkHoursTargetPerYear);

        Assert.True((await w.Dienst.SetTargetAsync(w.Verwaltung, id, new SetClubWorkTargetRequest(10))).Succeeded);
        Assert.Equal(10, (await w.Db.Clubs.SingleAsync()).WorkHoursTargetPerYear);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    [InlineData(201)]
    public async Task Soll_AusserhalbDerGrenzen_WirdAbgelehnt(int stunden)
    {
        var w = await AufbauenAsync();

        var ergebnis = await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(stunden));

        Assert.False(ergebnis.Succeeded);
        Assert.False(ergebnis.IsNotFound);
        Assert.Null((await w.Db.Clubs.SingleAsync()).WorkHoursTargetPerYear);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(200)]
    public async Task Soll_AnDenGrenzen_IstErlaubt(int stunden)
    {
        var w = await AufbauenAsync();

        Assert.True((await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(stunden))).Succeeded);
        Assert.Equal(stunden, (await w.Db.Clubs.SingleAsync()).WorkHoursTargetPerYear);
    }

    [Fact]
    public async Task Soll_Leer_LoeschtDasSoll()
    {
        var w = await AufbauenAsync();
        await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(8));

        Assert.True((await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(null))).Succeeded);

        Assert.Null((await w.Db.Clubs.SingleAsync()).WorkHoursTargetPerYear);
        Assert.Null((await w.Dienst.GetMineAsync(w.Max, w.Verein.Id)).Value!.TargetHours);
    }

    [Fact]
    public async Task StandJePerson_ZeigtSollUndGeleisteteMinuten_NurMitSchalter()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w, tage: 0);
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, einsatz, new AddClubWorkParticipantsRequest([w.Max]));
        await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(5));

        var mein = (await w.Dienst.GetMineAsync(w.Max, w.Verein.Id)).Value!;
        Assert.Equal(5, mein.TargetHours);
        Assert.Equal(120, mein.YearMinutes);
        Assert.Equal(5, (await w.Dienst.GetMineAsync(w.Anna, w.Verein.Id)).Value!.TargetHours);

        // Schalter aus: Das Soll steht noch in der Datenbank, wird aber nicht ausgeliefert.
        var aus = new ClubWorkService(w.Db, w.Nutzer, w.Meldungen, new Vorschau(false), new FesteUhr());
        Assert.Null((await aus.GetMineAsync(w.Max, w.Verein.Id)).Value!.TargetHours);
        Assert.Null((await aus.GetSummaryAsync(w.Verwaltung, w.Verein.Id, null)).Value!.TargetHours);
    }

    [Fact]
    public async Task Auswertung_MitSoll_ZeigtErfuelltOffenUndWerNochNichtsGeleistetHat()
    {
        var w = await AufbauenAsync();
        var lang = await w.Dienst.CreateAsync(w.Verwaltung, w.Verein.Id, new SaveClubWorkEventRequest(Heute, "Aufbau", null, 180));
        var kurz = await AnlegenAsync(w, tage: 0, titel: "Kleinkram");
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, lang.Value!.Id, new AddClubWorkParticipantsRequest([w.Max]));
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, kurz, new AddClubWorkParticipantsRequest([w.Anna]));
        var gast = (await w.Dienst.CreateGuestAsync(w.Verwaltung, w.Verein.Id, new SaveClubWorkGuestRequest("Karl", null))).Value!;
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, lang.Value.Id, new AddClubWorkParticipantsRequest(null, [gast.Id]));
        await w.Dienst.SetTargetAsync(w.Verwaltung, w.Verein.Id, new SetClubWorkTargetRequest(3));

        var summe = (await w.Dienst.GetSummaryAsync(w.Vorstand, w.Verein.Id, null)).Value!;

        Assert.Equal(3, summe.TargetHours);
        Assert.True(summe.Rows.Single(r => r.FirstName == "Max").Met);
        Assert.True(summe.Rows.Single(r => r.FirstName == "Karl" && r.Guest).Met);
        Assert.False(summe.Rows.Single(r => r.FirstName == "Anna").Met);
        // Die Verwaltung hat nichts geleistet: Sie steht mit 0 in der Liste (mit Soll weiß man so, wer noch fehlt).
        var vera = summe.Rows.Single(r => r.FirstName == "Vera");
        Assert.Equal(0, vera.Minutes);
        Assert.False(vera.Met);
    }

    [Fact]
    public async Task Auswertung_OhneSoll_BleibtWieVorher()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w, tage: 0);
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, einsatz, new AddClubWorkParticipantsRequest([w.Max]));

        var summe = (await w.Dienst.GetSummaryAsync(w.Verwaltung, w.Verein.Id, null)).Value!;

        Assert.Null(summe.TargetHours);
        var zeile = Assert.Single(summe.Rows);
        Assert.Null(zeile.Met);
    }

    // ------------------------------------------------------------ Zusagen

    [Fact]
    public async Task Zusage_Vereinsperson_ZusagenAendernUndZurueckziehen()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        var id = w.Verein.Id;

        var zugesagt = await w.Dienst.RespondAsync(w.Max, id, einsatz, true);
        Assert.True(zugesagt.Succeeded, string.Join(";", zugesagt.Errors));
        Assert.True(zugesagt.Value!.MyResponse);
        Assert.Equal(1, zugesagt.Value.Zusagen);
        Assert.Equal(0, zugesagt.Value.Absagen);
        Assert.True(zugesagt.Value.KannAntworten);

        // Umentscheiden ändert die Zeile, es entsteht keine zweite.
        var abgesagt = await w.Dienst.RespondAsync(w.Max, id, einsatz, false);
        Assert.False(abgesagt.Value!.MyResponse);
        Assert.Equal(0, abgesagt.Value.Zusagen);
        Assert.Equal(1, abgesagt.Value.Absagen);
        Assert.Equal(1, await w.Db.ClubWorkSignups.CountAsync());

        // Eine Trainerin des Vereins gehört auch zu den Vereinsleuten.
        Assert.True((await w.Dienst.RespondAsync(w.Verwaltung, id, einsatz, true)).Succeeded);

        var zurueck = await w.Dienst.WithdrawAsync(w.Max, id, einsatz);
        Assert.True(zurueck.Succeeded);
        Assert.Null(zurueck.Value!.MyResponse);
        Assert.Equal(1, zurueck.Value.Zusagen);
        // Endgültig weg, nicht nur ausgeblendet.
        Assert.Equal(1, await w.Db.ClubWorkSignups.IgnoreQueryFilters().CountAsync());
    }

    [Fact]
    public async Task Zusage_NurVereinspersonen_UndNurFuerEinsaetzeAbHeute()
    {
        var w = await AufbauenAsync();
        var kuenftig = await AnlegenAsync(w);
        var heute = await AnlegenAsync(w, tage: 0, titel: "Heute");
        // Ein vergangener Einsatz (nachgetragen).
        var vergangen = await AnlegenAsync(w, tage: -3, titel: "Neulich");
        var id = w.Verein.Id;

        Assert.True((await w.Dienst.RespondAsync(w.Fremde, id, kuenftig, true)).IsNotFound);
        Assert.True((await w.Dienst.WithdrawAsync(w.Fremde, id, kuenftig)).IsNotFound);
        Assert.True((await w.Dienst.RespondAsync(w.Max, id, Guid.NewGuid(), true)).IsNotFound);
        // Ein Einsatz eines anderen Vereins ist unter diesem Verein nicht zu finden.
        Assert.True((await w.Dienst.RespondAsync(w.Max, Guid.NewGuid(), kuenftig, true)).IsNotFound);

        Assert.True((await w.Dienst.RespondAsync(w.Max, id, heute, true)).Succeeded);
        var zuSpaet = await w.Dienst.RespondAsync(w.Max, id, vergangen, true);
        Assert.False(zuSpaet.Succeeded);
        Assert.False(zuSpaet.IsNotFound);
        Assert.False((await w.Dienst.WithdrawAsync(w.Max, id, vergangen)).Succeeded);
        Assert.Equal(1, await w.Db.ClubWorkSignups.CountAsync());
    }

    [Fact]
    public void Zusage_SchalterAus_DerControllerAntwortetMit404()
    {
        Assert.NotEmpty(typeof(ClubWorkEventsController).GetMethod(nameof(ClubWorkEventsController.Signup))!
            .GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
        Assert.NotEmpty(typeof(ClubWorkEventsController).GetMethod(nameof(ClubWorkEventsController.WithdrawSignup))!
            .GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
        Assert.NotEmpty(typeof(ClubWorkEventsController).GetMethod(nameof(ClubWorkEventsController.AddFromSignups))!
            .GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
        Assert.NotEmpty(typeof(ClubWorkEventsController).GetMethod(nameof(ClubWorkEventsController.SetTarget))!
            .GetCustomAttributes(typeof(VorschauVereinslebenAttribute), inherit: true));
    }

    // ------------------------------------------------------------ Sichtbarkeit

    [Fact]
    public async Task Sichtbarkeit_VerwaltungUndVorstandSehenNamenDerZusagen_DerKalenderNurZahlen()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz, false);

        foreach (var leser in new[] { w.Verwaltung, w.Vorstand })
        {
            var dto = (await w.Dienst.GetAsync(leser, w.Verein.Id, einsatz)).Value!;
            Assert.Equal(1, dto.ComingCount);
            Assert.Equal(1, dto.NotComingCount);
            var kommt = Assert.Single(dto.Coming!);
            Assert.Equal("Max", kommt.FirstName);
        }
        // Mitglieder dürfen den Einsatz in der Verwaltung nicht lesen (nur die Zahlen im Kalender, siehe unten).
        Assert.True((await w.Dienst.GetAsync(w.Max, w.Verein.Id, einsatz)).IsNotFound);
    }

    [Fact]
    public async Task Sichtbarkeit_SchalterAus_KeineZusagenImEinsatz()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        var aus = new ClubWorkService(w.Db, w.Nutzer, w.Meldungen, new Vorschau(false), new FesteUhr());

        var dto = (await aus.GetAsync(w.Verwaltung, w.Verein.Id, einsatz)).Value!;

        Assert.Null(dto.Coming);
        Assert.Equal(0, dto.ComingCount);
    }

    [Fact]
    public async Task Kalender_MitglieddSiehtZahlenUndEigeneAntwort_OhneSchalterNichts()
    {
        var w = await AufbauenAsync();
        var einsatz = new ClubWorkEvent { ClubId = w.Verein.Id, Date = Vereinszeit.Heute().AddDays(5), Title = "Putzen", DurationMinutes = 60 };
        w.Db.ClubWorkEvents.Add(einsatz);
        await w.Db.SaveChangesAsync();
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz.Id, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz.Id, false);

        async Task<ClubCalendarEntryDto> Eintrag(bool schalter, Guid wer)
        {
            var meldungen = new FakeNotificationService();
            var termine = new GroupTrainingScheduleService(w.Db, w.Nutzer, meldungen, new Vorschau(schalter));
            var kalender = new ClubCalendarService(w.Db, termine, meldungen, new Vorschau(schalter));
            return (await kalender.GetAsync(wer, w.Verein.Id, null, null)).Value!.Single(e => e.Art == KalenderArt.Arbeitseinsatz);
        }

        var max = await Eintrag(true, w.Max);
        Assert.True(max.MyResponse);
        Assert.Equal(1, max.Zusagen);
        Assert.Equal(1, max.Absagen);
        Assert.True(max.KannAntworten);
        Assert.False((await Eintrag(true, w.Anna)).MyResponse);

        var aus = await Eintrag(false, w.Max);
        Assert.Null(aus.MyResponse);
        Assert.Null(aus.Zusagen);
        Assert.False(aus.KannAntworten);
    }

    // ------------------------------------------------------------ Abhaken aus Zusagen

    [Fact]
    public async Task AusZusagenAbhaken_NurZusagerinnen_UndNieDoppelt()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w, tage: 0);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz, false);
        await w.Dienst.RespondAsync(w.Verwaltung, w.Verein.Id, einsatz, true);
        // Die Verwaltung hat Max schon (mit anderer Dauer) abgehakt: Das bleibt unverändert.
        await w.Dienst.AddParticipantsAsync(w.Verwaltung, w.Verein.Id, einsatz, new AddClubWorkParticipantsRequest([w.Max]));
        var teilnahme = await w.Db.ClubWorkParticipations.SingleAsync(p => p.UserId == w.Max);
        Assert.True((await w.Dienst.SetMinutesAsync(w.Verwaltung, w.Verein.Id, einsatz, teilnahme.Id, new SetClubWorkMinutesRequest(45))).Succeeded);

        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Verwaltung, w.Verein.Id, einsatz)).Succeeded);
        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Verwaltung, w.Verein.Id, einsatz)).Succeeded);

        var zeilen = await w.Db.ClubWorkParticipations.AsNoTracking().ToListAsync();
        Assert.Equal(2, zeilen.Count);
        Assert.Equal(45, zeilen.Single(z => z.UserId == w.Max).Minutes);
        Assert.Null(zeilen.Single(z => z.UserId == w.Verwaltung).Minutes);
        Assert.DoesNotContain(zeilen, z => z.UserId == w.Anna);
    }

    [Fact]
    public async Task AusZusagenAbhaken_NurDieVerwaltung_UndErstAbDemTag()
    {
        var w = await AufbauenAsync();
        var spaeter = await AnlegenAsync(w, tage: 4);
        var heute = await AnlegenAsync(w, tage: 0, titel: "Heute");
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, heute, true);

        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Vorstand, w.Verein.Id, heute)).IsNotFound);
        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Max, w.Verein.Id, heute)).IsNotFound);
        Assert.False((await w.Dienst.AddFromSignupsAsync(w.Verwaltung, w.Verein.Id, spaeter)).Succeeded);
        Assert.Empty(w.Db.ClubWorkParticipations);

        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Verwaltung, w.Verein.Id, heute)).Succeeded);
        Assert.Equal(w.Max, (await w.Db.ClubWorkParticipations.SingleAsync()).UserId);
    }

    [Fact]
    public async Task AusZusagenAbhaken_OhneZusagen_IstKeinFehler()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w, tage: 0);

        Assert.True((await w.Dienst.AddFromSignupsAsync(w.Verwaltung, w.Verein.Id, einsatz)).Succeeded);
        Assert.Empty(w.Db.ClubWorkParticipations);
    }

    // ------------------------------------------------------------ Vorlauf

    [Fact]
    public async Task Vorlauf_MitSchalter180Tage_OhneSchalter30()
    {
        var an = await AufbauenAsync();
        Assert.True((await an.Dienst.CreateAsync(an.Verwaltung, an.Verein.Id, new SaveClubWorkEventRequest(Heute.AddDays(180), "Frühjahrsputz", null, 120))).Succeeded);
        Assert.False((await an.Dienst.CreateAsync(an.Verwaltung, an.Verein.Id, new SaveClubWorkEventRequest(Heute.AddDays(181), "Zu früh", null, 120))).Succeeded);

        var aus = await AufbauenAsync(schalter: false);
        Assert.True((await aus.Dienst.CreateAsync(aus.Verwaltung, aus.Verein.Id, new SaveClubWorkEventRequest(Heute.AddDays(30), "Gerade noch", null, 120))).Succeeded);
        var zuweit = await aus.Dienst.CreateAsync(aus.Verwaltung, aus.Verein.Id, new SaveClubWorkEventRequest(Heute.AddDays(31), "Zu früh", null, 120));
        Assert.False(zuweit.Succeeded);
        Assert.Contains("30", string.Join(";", zuweit.Errors));
    }

    // ------------------------------------------------------------ Absage

    [Fact]
    public async Task Absage_ZusagerinnenErfahrenEs_AbsagerinUndLoeschendeNicht()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz, false);
        await w.Dienst.RespondAsync(w.Verwaltung, w.Verein.Id, einsatz, true);
        w.Meldungen.Created.Clear();

        Assert.True((await w.Dienst.DeleteAsync(w.Verwaltung, w.Verein.Id, einsatz)).Succeeded);

        var hinweis = Assert.Single(w.Meldungen.Created);
        Assert.Equal(w.Max, hinweis.UserId);
        Assert.StartsWith("Der Arbeitseinsatz Frühjahrsputz am ", hinweis.Message);
        Assert.EndsWith(" fällt aus.", hinweis.Message);
        Assert.Equal($"/verein/kalender?verein={w.Verein.Id}", hinweis.LinkPath);
        // Die Zusagen sind endgültig weg.
        Assert.Empty(await w.Db.ClubWorkSignups.IgnoreQueryFilters().ToListAsync());
    }

    [Fact]
    public async Task Absage_EinVergangenerEinsatzUndEinAusgeschalteterSchalter_MeldenNichts()
    {
        var w = await AufbauenAsync();
        var vergangen = new ClubWorkEvent { ClubId = w.Verein.Id, Date = Heute.AddDays(-2), Title = "Alt", DurationMinutes = 60 };
        w.Db.ClubWorkEvents.Add(vergangen);
        w.Db.ClubWorkSignups.Add(new ClubWorkSignup { ClubWorkEventId = vergangen.Id, UserId = w.Max, IsComing = true });
        await w.Db.SaveChangesAsync();
        Assert.True((await w.Dienst.DeleteAsync(w.Verwaltung, w.Verein.Id, vergangen.Id)).Succeeded);
        Assert.Empty(w.Meldungen.Created);

        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        w.Meldungen.Created.Clear();
        var aus = new ClubWorkService(w.Db, w.Nutzer, w.Meldungen, new Vorschau(false), new FesteUhr());
        Assert.True((await aus.DeleteAsync(w.Verwaltung, w.Verein.Id, einsatz)).Succeeded);
        Assert.Empty(w.Meldungen.Created);
    }

    // ------------------------------------------------------------ Aufräumen, Austritt, Konto

    [Fact]
    public async Task Aufraeumen_LoeschtDieZusagenAlterEinsaetze()
    {
        var w = await AufbauenAsync();
        var alt = new ClubWorkEvent { ClubId = w.Verein.Id, Date = new DateOnly(2023, 5, 1), Title = "Uralt", DurationMinutes = 60 };
        var neu = new ClubWorkEvent { ClubId = w.Verein.Id, Date = Heute.AddDays(3), Title = "Neu", DurationMinutes = 60 };
        w.Db.ClubWorkEvents.AddRange(alt, neu);
        w.Db.ClubWorkSignups.AddRange(
            new ClubWorkSignup { ClubWorkEventId = alt.Id, UserId = w.Max, IsComing = true },
            new ClubWorkSignup { ClubWorkEventId = neu.Id, UserId = w.Max, IsComing = true });
        await w.Db.SaveChangesAsync();

        Assert.Equal(1, await new ClubWorkRetention(w.Db).CleanupAsync(Jetzt));

        Assert.Equal(neu.Id, (await w.Db.ClubWorkSignups.IgnoreQueryFilters().SingleAsync()).ClubWorkEventId);
    }

    [Fact]
    public async Task Austritt_NimmtDieZusagenDesVereinsMit_DieAndererBleiben()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz, true);
        var vereine = new ClubService(w.Db, w.Nutzer, w.Meldungen, new TrainerRoleService(w.Db, w.Nutzer), new Vorschau(true));

        Assert.True((await vereine.LeaveClubAsync(w.Max, w.Verein.Id)).Succeeded);

        Assert.Equal(w.Anna, (await w.Db.ClubWorkSignups.IgnoreQueryFilters().SingleAsync()).UserId);
    }

    [Fact]
    public async Task Konto_ExportEnthaeltNurDieEigenenZusagen_LoeschenEntferntSie()
    {
        var w = await AufbauenAsync();
        var einsatz = await AnlegenAsync(w);
        await w.Dienst.RespondAsync(w.Max, w.Verein.Id, einsatz, true);
        await w.Dienst.RespondAsync(w.Anna, w.Verein.Id, einsatz, false);
        var konto = new AccountDataService(w.Db, w.Nutzer, w.Meldungen);

        var export = (await konto.ExportAsync(w.Max)).Value!;
        var zusage = Assert.Single(export.Arbeitszusagen!);
        Assert.Equal("Hundesportverein Nord", zusage.Verein);
        Assert.Equal("Frühjahrsputz", zusage.Titel);
        Assert.Equal(Heute.AddDays(5), zusage.Datum);
        Assert.True(zusage.Zugesagt);

        Assert.True((await konto.PurgeAsync(w.Max)).Succeeded);

        var rest = await w.Db.ClubWorkSignups.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(w.Anna, Assert.Single(rest).UserId);
    }
}
