using Dogity.Application.Account;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Community;
using Dogity.Domain.Dogs;
using Dogity.Domain.Learning;
using Dogity.Domain.Notifications;
using Dogity.Domain.Planning;
using Dogity.Domain.Preferences;
using Dogity.Domain.Tracking;
using Dogity.Domain.Training;
using Dogity.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Tests.Account;

/// <summary>
/// Auskunft und Löschung (Art. 15, 17, 20 DSGVO).
///
/// Die Löschtests prüfen absichtlich mit <c>IgnoreQueryFilters()</c> nach:
/// Ein Soft-Delete würde jeden Test bestehen lassen, der nur die normale
/// Abfrage benutzt - die Zeile ist dann ausgeblendet, aber eben noch da.
/// Genau das wäre der Fehler, den diese Tests verhindern sollen.
/// </summary>
public class AccountDataServiceTests
{
    private static (AccountDataService Dienst, ApplicationDbContext Db, FakeUserLookupService Lookup) Aufsetzen()
    {
        var db = InMemoryDbContext.Create();
        var lookup = new FakeUserLookupService();
        return (new AccountDataService(db, lookup, new FakeNotificationService()), db, lookup);
    }

    /// <summary>Hund mit Training, Fährte und einem GPS-Punkt - der typische Datenbestand.</summary>
    private static Guid HundMitAllem(ApplicationDbContext db, Guid nutzer, string name)
    {
        var hund = new Dog { Name = name };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = nutzer });

        var einheit = new TrainingSession
        {
            UserId = nutzer,
            DogId = hund.Id,
            Date = new DateOnly(2026, 9, 1),
            DurationMinutes = 45,
            LocationName = "Hundeplatz",
        };
        db.TrainingSessions.Add(einheit);
        db.TrainingExercises.Add(new TrainingExercise
        {
            TrainingSessionId = einheit.Id,
            FreeTextLabel = "Fußarbeit",
            Rating = 4,
            Success = true,
        });

        var faehrte = new GpsTrack { TrainingSessionId = einheit.Id, LengthMeters = 300 };
        db.GpsTracks.Add(faehrte);
        db.GpsPoints.Add(new GpsPoint
        {
            TrackId = faehrte.Id,
            Latitude = 48.9,
            Longitude = 8.5,
            Timestamp = DateTimeOffset.UtcNow,
        });

        return hund.Id;
    }

    [Fact]
    public async Task Export_LiefertEigeneHundeUndTrainings()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        await db.SaveChangesAsync();
        db.TrainingSessions.Single().RewardFreeExercises = 4;
        await db.SaveChangesAsync();

        var ergebnis = await dienst.ExportAsync(nutzer);

        Assert.True(ergebnis.Succeeded);
        var export = ergebnis.Value!;
        Assert.Equal("ich@test.de", export.Konto.EMail);
        Assert.Equal("Bello", Assert.Single(export.Hunde).Name);
        var training = Assert.Single(export.Trainings);
        Assert.Equal("Hundeplatz", training.Ort);
        Assert.Equal(4, training.UebungenOhneBelohnung);
        Assert.Equal("Fußarbeit", Assert.Single(training.Uebungen).Uebung);
        // Die Fährtenpunkte müssen mit - sie sind der Kern der Auskunft.
        Assert.Single(Assert.Single(export.Faehrten).Punkte);
    }

    [Fact]
    public async Task Export_EnthaeltDieMantrailingAngabenVonTrailUndLauf()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        var faehrte = db.GpsTracks.Local.Single();
        faehrte.Kind = GpsTrackKind.Mantrailing;
        faehrte.AgeMinutes = 90;
        faehrte.DoubleBlind = true;
        faehrte.NegativeTrail = true;
        faehrte.ScentArticle = "Mütze";
        db.GpsWalkRuns.Add(new GpsWalkRun { TrackId = faehrte.Id, PersonFound = true, Indication = TrailIndication.SittingInFront });
        await db.SaveChangesAsync();

        var trail = Assert.Single((await dienst.ExportAsync(nutzer)).Value!.Faehrten);

        Assert.Equal("Mantrailing", trail.Spurart);
        Assert.Equal(90, trail.AlterMinuten);
        Assert.True(trail.Doppelblind);
        Assert.True(trail.NegativTrail);
        Assert.Equal("Mütze", trail.Geruchsartikel);
        var lauf = Assert.Single(trail.Ablaeufe);
        Assert.True(lauf.PersonGefunden);
        Assert.Equal("SittingInFront", lauf.Anzeigeverhalten);
    }

    [Fact]
    public async Task Export_EnthaeltDieAngabenDerSchweissfaehrte()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        var spur = db.GpsTracks.Local.Single();
        spur.Kind = GpsTrackKind.Schweissfaehrte;
        spur.Verfahren = "Fährtenschuh";
        spur.Wildart = "Schwarzwild";
        spur.SchweissMl = 100;
        spur.StehzeitStunden = 40;
        await db.SaveChangesAsync();

        var export = Assert.Single((await dienst.ExportAsync(nutzer)).Value!.Faehrten);

        Assert.Equal("Schweissfaehrte", export.Spurart);
        Assert.Equal("Fährtenschuh", export.Verfahren);
        Assert.Equal("Schwarzwild", export.Wildart);
        Assert.Equal(100, export.SchweissMl);
        Assert.Equal(40, export.StehzeitStunden);
    }

    [Fact]
    public async Task Export_EnthaeltDasPruefungsergebnisDesZiels()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        var hund = HundMitAllem(db, nutzer, "Bello");
        db.Goals.Add(new Goal
        {
            DogId = hund,
            SportId = Guid.NewGuid(),
            TargetDate = new DateOnly(2026, 9, 20),
            Status = GoalStatus.Achieved,
            ExamDate = new DateOnly(2026, 9, 19),
            ExamScore = 272,
            ExamNote = "Fährte war schwer",
        });
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(nutzer)).Value!;

        var ziel = Assert.Single(export.Ziele);
        Assert.Equal(new DateOnly(2026, 9, 19), ziel.Pruefungstag);
        Assert.Equal(272, ziel.Punkte);
        Assert.Equal("Fährte war schwer", ziel.Pruefungsnotiz);
    }

    [Fact]
    public async Task Purge_EntferntAuchDasPruefungsergebnis()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        var hund = HundMitAllem(db, nutzer, "Bello");
        db.Goals.Add(new Goal
        {
            DogId = hund,
            SportId = Guid.NewGuid(),
            TargetDate = new DateOnly(2026, 9, 20),
            Status = GoalStatus.Achieved,
            ExamDate = new DateOnly(2026, 9, 19),
            ExamScore = 272,
            ExamNote = "Privat",
        });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);

        // Mit dem Ziel ist das Ergebnis weg, nicht nur ausgeblendet.
        Assert.Empty(db.Goals.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Purge_EntferntAuchSchenkelUndWinkelDerAbläufe()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        HundMitAllem(db, nutzer, "Bello");
        var lauf = new GpsWalkRun { TrackId = db.GpsTracks.Local.Single().Id };
        db.GpsWalkRuns.Add(lauf);
        db.GpsWalkRunLegs.Add(new GpsWalkRunLeg { WalkRunId = lauf.Id, Number = 1, LengthMeters = 80 });
        db.GpsWalkRunCorners.Add(new GpsWalkRunCorner { WalkRunId = lauf.Id, Number = 1, Latitude = 48.9, Longitude = 8.5 });
        db.GpsWalkRunDistractions.Add(new GpsWalkRunDistraction { WalkRunId = lauf.Id, Number = 1, Latitude = 48.9, Longitude = 8.5 });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);

        // Die Lage der Winkel liegt im Gelände des Kontos - sie darf nicht übrig bleiben.
        Assert.Empty(db.GpsWalkRunLegs.IgnoreQueryFilters());
        Assert.Empty(db.GpsWalkRunCorners.IgnoreQueryFilters());
        Assert.Empty(db.GpsWalkRunDistractions.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Export_EnthaeltDiePruefungsstufeDerFaehrte()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        db.GpsTracks.Local.Single().Pruefungsstufe = "igp2";
        await db.SaveChangesAsync();

        var export = Assert.Single((await dienst.ExportAsync(nutzer)).Value!.Faehrten);

        Assert.Equal("igp2", export.Pruefungsstufe);
    }

    [Fact]
    public async Task Purge_EntferntAuchDieGegenstandsangabenDerAbläufe()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        HundMitAllem(db, nutzer, "Bello");
        var lauf = new GpsWalkRun { TrackId = db.GpsTracks.Local.Single().Id };
        db.GpsWalkRuns.Add(lauf);
        db.GpsWalkRunArticles.Add(new GpsWalkRunArticle { WalkRunId = lauf.Id, PointId = Guid.NewGuid(), Result = ArticleResult.Missed });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);

        Assert.Empty(db.GpsWalkRunArticles.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Export_EnthaeltMaterialGegenstandsergebnisseUndDasHerausnehmenAusDerEntwicklung()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        var spur = db.GpsTracks.Local.Single();
        spur.ExcludeFromStats = true;
        var gegenstand = new GpsPoint
        {
            TrackId = spur.Id, Latitude = 48.9, Longitude = 8.5, Timestamp = DateTimeOffset.UtcNow,
            PointType = GpsPointType.Manual, MarkerType = GpsMarkerType.Article, Material = "Leder",
        };
        db.GpsPoints.Add(gegenstand);
        db.GpsPoints.Add(new GpsPoint { TrackId = spur.Id, Latitude = 48.9, Longitude = 8.5, Timestamp = DateTimeOffset.UtcNow, PointType = GpsPointType.Automatic });
        var lauf = new GpsWalkRun { TrackId = spur.Id };
        db.GpsWalkRuns.Add(lauf);
        db.GpsWalkRunArticles.Add(new GpsWalkRunArticle { WalkRunId = lauf.Id, PointId = gegenstand.Id, Result = ArticleResult.PickedUp });
        await db.SaveChangesAsync();

        var auskunft = (await dienst.ExportAsync(nutzer)).Value!;

        var faehrte = Assert.Single(auskunft.Faehrten);
        Assert.True(faehrte.NichtInDerEntwicklung);
        Assert.Equal("Leder", Assert.Single(faehrte.Punkte, p => p.Id == gegenstand.Id).Material);
        // Die Id geht nur an Markern mit, nicht an den GPS-Punkten der Linie.
        Assert.All(faehrte.Punkte.Where(p => p.Art != "Manual"), p => Assert.Null(p.Id));
        var angabe = Assert.Single(Assert.Single(faehrte.Ablaeufe).Gegenstaende);
        Assert.Equal(gegenstand.Id, angabe.PunktId);
        Assert.Equal("PickedUp", angabe.Ergebnis);
    }

    [Fact]
    public async Task Export_EnthaeltSchrittlaengeUndBodenzustand()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        HundMitAllem(db, nutzer, "Bello");
        db.GpsTracks.Local.Single().GroundCondition = "feucht, Schnee";
        db.UserPreferences.Add(new UserPreference { UserId = nutzer, StepLengthCm = 82 });
        await db.SaveChangesAsync();

        var auskunft = (await dienst.ExportAsync(nutzer)).Value!;

        Assert.Equal(82, auskunft.Einstellungen!.SchrittlaengeCm);
        Assert.Equal("feucht, Schnee", Assert.Single(auskunft.Faehrten).Bodenzustand);
    }

    [Fact]
    public async Task Export_NenntDieHerkunftDerVereinsanfrage()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        var verein = new Club { Name = "Testverein" };
        db.Clubs.Add(verein);
        db.ClubMemberships.Add(new ClubMembership { ClubId = verein.Id, UserId = nutzer, Source = ClubMembershipSource.InviteLink });
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(nutzer)).Value!;

        // Es ist eine Angabe über die Person - sie gehört in die Auskunft.
        Assert.Equal("InviteLink", Assert.Single(export.Vereine).Herkunft);
    }

    [Fact]
    public async Task Export_EnthaeltKeineFremdenDaten()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        lookup.Register(ich, "ich@test.de");
        HundMitAllem(db, ich, "Bello");
        HundMitAllem(db, andere, "Fremder Hund");
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(ich)).Value!;

        Assert.Equal("Bello", Assert.Single(export.Hunde).Name);
        Assert.Single(export.Trainings);
    }

    [Fact]
    public async Task Export_UnbekanntesKonto_MeldetNichtGefunden()
    {
        var (dienst, _, _) = Aufsetzen();

        var ergebnis = await dienst.ExportAsync(Guid.NewGuid());

        Assert.False(ergebnis.Succeeded);
        Assert.True(ergebnis.IsNotFound);
    }

    [Fact]
    public async Task Purge_EntferntHundTrainingUndFaehrteWirklich()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        HundMitAllem(db, nutzer, "Bello");
        db.UserPreferences.Add(new UserPreference { UserId = nutzer, Locale = "de" });
        db.Notifications.Add(new Notification { UserId = nutzer, Message = "Hallo" });
        db.QuizMasteries.Add(new QuizMastery { UserId = nutzer, QuestionId = Guid.NewGuid(), Box = 2 });
        await db.SaveChangesAsync();

        var ergebnis = await dienst.PurgeAsync(nutzer);

        Assert.True(ergebnis.Succeeded);
        // IgnoreQueryFilters: Ein Soft-Delete würde hier durchrutschen, ist
        // für Art. 17 DSGVO aber keine Löschung - der Name stünde weiter da.
        Assert.Empty(db.Dogs.IgnoreQueryFilters());
        Assert.Empty(db.DogOwners.IgnoreQueryFilters());
        Assert.Empty(db.TrainingSessions.IgnoreQueryFilters());
        Assert.Empty(db.TrainingExercises.IgnoreQueryFilters());
        Assert.Empty(db.GpsTracks.IgnoreQueryFilters());
        Assert.Empty(db.GpsPoints.IgnoreQueryFilters());
        Assert.Empty(db.UserPreferences.IgnoreQueryFilters());
        Assert.Empty(db.Notifications.IgnoreQueryFilters());
        Assert.Empty(db.QuizMasteries.IgnoreQueryFilters());
    }

    // ---- Sachkunde-Übungsprüfungen ----

    private static QuizCatalog PruefungsKatalog(ApplicationDbContext db)
    {
        var katalog = new QuizCatalog { Code = "SWHV-BHVT-ERW", Name = "Sachkunde BH/VT – Erwachsene", Publisher = "swhv", ExamQuestionCount = 25 };
        db.QuizCatalogs.Add(katalog);
        return katalog;
    }

    private static QuizExamAttempt Versuch(Guid nutzer, QuizCatalog katalog, int punkte, bool bestanden, DateTimeOffset am) => new()
    {
        UserId = nutzer, CatalogId = katalog.Id, SubmittedAt = am, Points = punkte, MaxPoints = 50, Passed = bestanden,
        QuestionCount = 25, CorrectCount = punkte / 2,
        SectionResultsJson = "[{\"Key\":\"A\",\"Name\":\"Verhalten\",\"Points\":10,\"MaxPoints\":16}]",
    };

    [Fact]
    public async Task Export_EnthaeltMeineUebungspruefungen_NichtDieAnderer()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        lookup.Register(ich, "ich@test.de", "Max", "Muster");
        var katalog = PruefungsKatalog(db);
        db.QuizExamAttempts.AddRange(
            Versuch(ich, katalog, 30, false, new DateTimeOffset(2026, 10, 1, 12, 0, 0, TimeSpan.Zero)),
            Versuch(ich, katalog, 40, true, new DateTimeOffset(2026, 10, 10, 12, 0, 0, TimeSpan.Zero)),
            Versuch(andere, katalog, 50, true, new DateTimeOffset(2026, 10, 5, 12, 0, 0, TimeSpan.Zero)));
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(ich)).Value!;

        Assert.Equal(2, export.Uebungspruefungen.Count);
        var neueste = export.Uebungspruefungen[0];
        Assert.Equal("Sachkunde BH/VT – Erwachsene", neueste.Fragenkatalog);
        Assert.Equal(40, neueste.Punkte);
        Assert.Equal(50, neueste.HoechstePunkte);
        Assert.True(neueste.Bestanden);
        Assert.Equal(25, neueste.Fragen);
        var komplex = Assert.Single(neueste.Komplexe);
        Assert.Equal(("Verhalten", 10, 16), (komplex.Komplex, komplex.Punkte, komplex.HoechstePunkte));
        Assert.False(export.Uebungspruefungen[1].Bestanden);
    }

    [Fact]
    public async Task Purge_EntferntDiePruefungsergebnisseWirklich_AuchWeichGeloeschte()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        var katalog = PruefungsKatalog(db);
        var weich = Versuch(ich, katalog, 20, false, DateTimeOffset.UtcNow);
        weich.DeletedAt = DateTimeOffset.UtcNow;
        db.QuizExamAttempts.AddRange(
            Versuch(ich, katalog, 40, true, DateTimeOffset.UtcNow), weich,
            Versuch(andere, katalog, 44, true, DateTimeOffset.UtcNow));
        await db.SaveChangesAsync();

        var ergebnis = await dienst.PurgeAsync(ich);

        Assert.True(ergebnis.Succeeded);
        // IgnoreQueryFilters: ein Soft-Delete ließe die Punkte in der Tabelle stehen.
        var rest = await db.QuizExamAttempts.IgnoreQueryFilters().ToListAsync();
        Assert.Equal(andere, Assert.Single(rest).UserId);
        // Der Katalog gehört niemandem und bleibt.
        Assert.Single(db.QuizCatalogs);
    }

    [Fact]
    public async Task Purge_NimmtAuchWeichGeloeschteZeilenMit()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        var hundId = HundMitAllem(db, nutzer, "Bello");
        await db.SaveChangesAsync();

        // Der Hund wurde schon einmal "gelöscht" - er ist nur ausgeblendet.
        // Ausgerechnet diese Zeilen dürfen beim Kontolöschen nicht liegen
        // bleiben; jemand wollte sie bereits los sein.
        var hund = await db.Dogs.IgnoreQueryFilters().FirstAsync(d => d.Id == hundId);
        hund.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);

        Assert.Empty(db.Dogs.IgnoreQueryFilters());
        Assert.Empty(db.TrainingSessions.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Purge_GeteilterHundBleibtBeiDerAnderenPerson()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var mitbesitzer = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = mitbesitzer });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        // Der Hund gehört auch jemand anderem - er verschwindet nicht, nur
        // meine Verknüpfung damit.
        Assert.Single(db.Dogs.IgnoreQueryFilters().Where(d => d.Id == hundId));
        Assert.Empty(db.DogOwners.IgnoreQueryFilters().Where(o => o.UserId == ich));
        Assert.Single(db.DogOwners.IgnoreQueryFilters().Where(o => o.UserId == mitbesitzer));
        // Meine Einheiten gehören zu seinem Tagebuch: Sie gehen samt Übungen und Fährte an die andere Person.
        Assert.Equal(mitbesitzer, Assert.Single(db.TrainingSessions.IgnoreQueryFilters()).UserId);
        Assert.Single(db.TrainingExercises.IgnoreQueryFilters());
        Assert.Single(db.GpsTracks.IgnoreQueryFilters());
        Assert.Single(db.GpsPoints.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Purge_TrainingsAmGeteiltenHund_GehenAnDiePersonDieAmLaengstenDabeiIst()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var laenger = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        // Eine eingeladene und eine frühere Mitbesitzer:in zählen nicht, auch wenn sie älter sind.
        db.DogOwners.AddRange(
            new DogOwner { DogId = hundId, UserId = Guid.NewGuid(), CreatedAt = DateTimeOffset.UtcNow.AddDays(1) },
            new DogOwner { DogId = hundId, UserId = laenger, CreatedAt = DateTimeOffset.UtcNow.AddDays(-1) },
            new DogOwner { DogId = hundId, UserId = Guid.NewGuid(), CreatedAt = DateTimeOffset.UtcNow.AddDays(-5), Status = DogOwnerStatus.Invited },
            new DogOwner { DogId = hundId, UserId = Guid.NewGuid(), CreatedAt = DateTimeOffset.UtcNow.AddDays(-9), DeletedAt = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        Assert.Equal(laenger, Assert.Single(db.TrainingSessions.IgnoreQueryFilters()).UserId);
    }

    [Fact]
    public async Task Purge_GeloeschtesAmGeteiltenHund_WirdNichtUebergeben()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        var geloeschterHund = HundMitAllem(db, ich, "Rex");
        db.DogOwners.AddRange(
            new DogOwner { DogId = hundId, UserId = andere },
            new DogOwner { DogId = geloeschterHund, UserId = andere });
        db.Dogs.Local.Single(d => d.Id == geloeschterHund).DeletedAt = DateTimeOffset.UtcNow;
        var einheit = db.TrainingSessions.Local.Single(s => s.DogId == hundId);
        db.TrainingExercises.Add(new TrainingExercise { TrainingSessionId = einheit.Id, FreeTextLabel = "Weg", Rating = 1, DeletedAt = DateTimeOffset.UtcNow });
        db.GpsTracks.Add(new GpsTrack { TrainingSessionId = einheit.Id, DeletedAt = DateTimeOffset.UtcNow });
        db.TrainingSessions.Add(new TrainingSession { UserId = ich, DogId = hundId, Date = new DateOnly(2026, 9, 2), DeletedAt = DateTimeOffset.UtcNow });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        Assert.Equal(einheit.Id, Assert.Single(db.TrainingSessions.IgnoreQueryFilters()).Id);
        Assert.Equal("Fußarbeit", Assert.Single(db.TrainingExercises.IgnoreQueryFilters()).FreeTextLabel);
        Assert.Single(db.GpsTracks.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Purge_NurEingeladeneZaehltNichtAlsAndereBesitzerin()
    {
        // Eine offene Einladung ist keine Zusage. Bliebe der Hund deshalb
        // stehen, erbte ihn - samt meinem Tagebuch - jemand, der nie
        // angenommen hat.
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var eingeladen = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = eingeladen, Status = DogOwnerStatus.Invited, InvitedByUserId = ich });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        Assert.Empty(db.Dogs.IgnoreQueryFilters().Where(d => d.Id == hundId));
        Assert.Empty(db.DogOwners.IgnoreQueryFilters().Where(o => o.DogId == hundId));
    }

    [Fact]
    public async Task Purge_EntferntDenVerweisAufDieEinladendePerson()
    {
        // Was anderen gehört, bleibt - nur der Verweis auf mich geht.
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        var eingeladen = Guid.NewGuid();
        var hundId = HundMitAllem(db, andere, "Geteilt");
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = ich });
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = eingeladen, Status = DogOwnerStatus.Invited, InvitedByUserId = ich });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        var einladung = db.DogOwners.IgnoreQueryFilters().Single(o => o.UserId == eingeladen);
        Assert.Null(einladung.InvitedByUserId);
    }

    [Fact]
    public async Task Purge_MeineOffeneEinladungLaesstDenFremdenHundInRuhe()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        var hundId = HundMitAllem(db, andere, "Fremder Hund");
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = ich, Status = DogOwnerStatus.Invited, InvitedByUserId = andere });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        Assert.Single(db.Dogs.IgnoreQueryFilters().Where(d => d.Id == hundId));
        Assert.Single(db.TrainingSessions.IgnoreQueryFilters().Where(s => s.DogId == hundId));
        Assert.Empty(db.DogOwners.IgnoreQueryFilters().Where(o => o.UserId == ich));
    }

    [Fact]
    public async Task Purge_LoestAusVereinUndGruppe()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        var aufbau = new Aufbau(db);
        aufbau.Vereinsmitglied(nutzer, ClubMembershipStatus.Pending);
        aufbau.Vereinstrainer(nutzer);
        aufbau.Gruppenmitglied(nutzer, GroupMemberStatus.Active);
        await aufbau.Speichern();

        await dienst.PurgeAsync(nutzer);

        // Sonst steht die offene Beitrittsanfrage für immer als "(unbekannt)"
        // in der Liste einer Trainerin, die sie nicht mehr auflösen kann.
        Assert.Empty(db.ClubMemberships.IgnoreQueryFilters().Where(m => m.UserId == nutzer));
        Assert.Empty(db.ClubTrainers.IgnoreQueryFilters().Where(t => t.UserId == nutzer));
        Assert.Empty(db.GroupMembers.IgnoreQueryFilters().Where(m => m.UserId == nutzer));
    }

    [Fact]
    public async Task Purge_EntferntOffeneVereinseinladungMitDerEingegebenenAdresse()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        var verein = new Club { Name = "Testverein" };
        db.Clubs.Add(verein);
        db.ClubMemberships.Add(new ClubMembership
        {
            ClubId = verein.Id, UserId = nutzer, Status = ClubMembershipStatus.Invited,
            Source = ClubMembershipSource.Invitation, InvitedEmail = "ich@test.de",
        });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);

        // Die eingegebene Adresse ist eine Angabe über die Person und darf nicht
        // in einer weich gelöschten Zeile überleben.
        Assert.Empty(db.ClubMemberships.IgnoreQueryFilters().Where(m => m.UserId == nutzer));
    }

    [Fact]
    public async Task Export_ZeigtEineOffeneVereinseinladungAlsSolche()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        lookup.Register(nutzer, "ich@test.de", "Max", "Muster");
        var verein = new Club { Name = "Testverein" };
        db.Clubs.Add(verein);
        db.ClubMemberships.Add(new ClubMembership
        {
            ClubId = verein.Id, UserId = nutzer, Status = ClubMembershipStatus.Invited,
            Source = ClubMembershipSource.Invitation, InvitedEmail = "ich@test.de",
        });
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(nutzer)).Value!;

        var eintrag = Assert.Single(export.Vereine);
        Assert.Equal("Invited", eintrag.Status);
        Assert.Equal("Invitation", eintrag.Herkunft);
    }

    [Fact]
    public async Task Purge_UebergibtGruppeAnZweiteTrainerin()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var kollegin = Guid.NewGuid();
        var gruppe = new Group { Name = "Fährtengruppe", TrainerId = ich };
        db.Groups.Add(gruppe);
        db.GroupTrainers.Add(new GroupTrainer { GroupId = gruppe.Id, UserId = kollegin });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        var danach = await db.Groups.IgnoreQueryFilters().FirstAsync(g => g.Id == gruppe.Id);
        Assert.Equal(kollegin, danach.TrainerId);
        Assert.Null(danach.DeletedAt);
    }

    [Fact]
    public async Task Purge_OhneNachfolgeWirdDieGruppeGeschlossen()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var gruppe = new Group { Name = "Fährtengruppe", TrainerId = ich };
        db.Groups.Add(gruppe);
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        // Ohne Trainer:in führt die Gruppe niemand mehr. Bewusst weich
        // gelöscht und nicht entfernt: An ihr hängen Termine und Übungen des
        // Vereins, die anderen gehören.
        var danach = await db.Groups.IgnoreQueryFilters().FirstAsync(g => g.Id == gruppe.Id);
        Assert.NotNull(danach.DeletedAt);
    }

    [Fact]
    public async Task Purge_LaeuftEinZweitesMalOhneFehler()
    {
        var (dienst, db, _) = Aufsetzen();
        var nutzer = Guid.NewGuid();
        HundMitAllem(db, nutzer, "Bello");
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(nutzer);
        var zweiterLauf = await dienst.PurgeAsync(nutzer);

        Assert.True(zweiterLauf.Succeeded);
    }

    // ---- Zusagen zu Gruppenterminen und Antworten auf Trainer-Feedback ----

    private static async Task<(Guid TerminId, Guid GruppeId)> TerminMitZusageAsync(ApplicationDbContext db, Guid nutzer, Guid anderer)
    {
        var gruppe = new Group { Name = "Dienstagsgruppe", TrainerId = Guid.NewGuid() };
        db.Groups.Add(gruppe);
        var termin = new GroupTrainingSession
        {
            ClubId = Guid.NewGuid(), GroupId = gruppe.Id, StartsAt = DateTimeOffset.UtcNow.AddDays(3),
        };
        db.GroupTrainingSessions.Add(termin);
        db.GroupTrainingSessionResponses.AddRange(
            new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = nutzer, IsAttending = true },
            new GroupTrainingSessionResponse { GroupTrainingSessionId = termin.Id, UserId = anderer, IsAttending = false });
        await db.SaveChangesAsync();
        return (termin.Id, gruppe.Id);
    }

    [Fact]
    public async Task Export_EnthaeltEigeneTerminzusagenUndNichtDieAnderer()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        var anderer = Guid.NewGuid();
        lookup.Register(ich, "ich@dogity.test", "Ich", "Selbst");
        var (terminId, _) = await TerminMitZusageAsync(db, ich, anderer);

        var export = (await dienst.ExportAsync(ich)).Value!;

        var zusage = Assert.Single(export.Terminzusagen);
        Assert.Equal(terminId, zusage.TerminId);
        Assert.Equal("Dienstagsgruppe", zusage.Gruppe);
        Assert.True(zusage.Zugesagt);
    }

    [Fact]
    public async Task Purge_EntferntEigeneTerminzusagenWirklich_FremdeBleiben()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var anderer = Guid.NewGuid();
        await TerminMitZusageAsync(db, ich, anderer);
        // Auch eine weich entfernte Zeile muss mit.
        var entfernt = await db.GroupTrainingSessionResponses.FirstAsync(r => r.UserId == ich);
        entfernt.DeletedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        var rest = await db.GroupTrainingSessionResponses.IgnoreQueryFilters().ToListAsync();
        Assert.DoesNotContain(rest, r => r.UserId == ich);
        Assert.Contains(rest, r => r.UserId == anderer);
    }

    [Fact]
    public async Task Export_EnthaeltReaktionUndRueckfrageZumFeedback()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        lookup.Register(ich, "ich@dogity.test", "Ich", "Selbst");
        var hund = new Dog { Name = "Bello" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = ich });
        db.TrainingSessions.Add(new TrainingSession
        {
            UserId = ich, DogId = hund.Id, Date = new DateOnly(2026, 9, 1), DurationMinutes = 30,
            TrainerFeedback = "Gut!", OwnerReaction = FeedbackReaction.Understood,
            OwnerReply = "Wie oft üben?", OwnerReplyAt = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();

        var training = Assert.Single((await dienst.ExportAsync(ich)).Value!.Trainings);

        Assert.Equal("Understood", training.ReaktionAufRueckmeldung);
        Assert.Equal("Wie oft üben?", training.RueckfrageZurRueckmeldung);
        Assert.NotNull(training.RueckfrageAm);
    }

    [Fact]
    public async Task Export_EnthaeltAbhakzeitpunktDerTrainerin()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        lookup.Register(ich, "ich@dogity.test", "Ich", "Selbst");
        var hund = new Dog { Name = "Bello" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = ich });
        db.TrainingSessions.Add(new TrainingSession
        {
            UserId = ich, DogId = hund.Id, Date = new DateOnly(2026, 9, 1), DurationMinutes = 30,
            TrainerReviewedAt = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();

        var training = Assert.Single((await dienst.ExportAsync(ich)).Value!.Trainings);

        Assert.NotNull(training.VonTrainerAbgehaktAm);
    }

    // --- Trainingspausen ---------------------------------------------------------

    [Fact]
    public async Task Export_EnthaeltDiePausenMeinerHundeMitGrundUndNotiz_NichtDieFremder()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        var andere = Guid.NewGuid();
        lookup.Register(ich, "ich@dogity.test", "Ich", "Selbst");
        var meinHund = new Dog { Name = "Flitzer", Gender = DogGender.Female };
        var fremderHund = new Dog { Name = "Fremder" };
        db.Dogs.AddRange(meinHund, fremderHund);
        db.DogOwners.Add(new DogOwner { DogId = meinHund.Id, UserId = ich });
        db.DogOwners.Add(new DogOwner { DogId = fremderHund.Id, UserId = andere });
        db.DogPauses.Add(new DogPause
        {
            DogId = meinHund.Id, Reason = DogPauseReason.InHeat, StartDate = new DateOnly(2026, 10, 1),
            EndDate = new DateOnly(2026, 10, 22), Note = "Tag 3", CreatedByUserId = ich,
        });
        db.DogPauses.Add(new DogPause { DogId = fremderHund.Id, Reason = DogPauseReason.Sick, StartDate = new DateOnly(2026, 10, 1) });
        await db.SaveChangesAsync();

        var export = (await dienst.ExportAsync(ich)).Value!;

        var pause = Assert.Single(export.Trainingspausen);
        Assert.Equal(meinHund.Id, pause.HundId);
        Assert.Equal("läufig", pause.Grund);
        Assert.Equal(new DateOnly(2026, 10, 22), pause.Bis);
        Assert.Equal("Tag 3", pause.Notiz);
    }

    [Fact]
    public async Task Export_PauseEinesGeteiltenHundes_AuchWennDieMitbesitzerinSieEintrug()
    {
        var (dienst, db, lookup) = Aufsetzen();
        var ich = Guid.NewGuid();
        var mitbesitzerin = Guid.NewGuid();
        lookup.Register(ich, "ich@dogity.test", "Ich", "Selbst");
        var hund = new Dog { Name = "Bello" };
        db.Dogs.Add(hund);
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = ich });
        db.DogOwners.Add(new DogOwner { DogId = hund.Id, UserId = mitbesitzerin });
        db.DogPauses.Add(new DogPause
        {
            DogId = hund.Id, Reason = DogPauseReason.Injured, StartDate = new DateOnly(2026, 10, 1), CreatedByUserId = mitbesitzerin,
        });
        await db.SaveChangesAsync();

        Assert.Single((await dienst.ExportAsync(ich)).Value!.Trainingspausen);
    }

    [Fact]
    public async Task Purge_EntferntDiePausenEigenerHundeWirklich_AuchWeichGeloeschte()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        db.DogPauses.Add(new DogPause { DogId = hundId, Reason = DogPauseReason.Injured, StartDate = new DateOnly(2026, 10, 1), Note = "Privat" });
        db.DogPauses.Add(new DogPause
        {
            DogId = hundId, Reason = DogPauseReason.Sick, StartDate = new DateOnly(2026, 8, 1),
            EndDate = new DateOnly(2026, 8, 5), Note = "Alt", DeletedAt = DateTimeOffset.UtcNow,
        });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        Assert.Empty(db.DogPauses.IgnoreQueryFilters());
        Assert.Empty(db.Dogs.IgnoreQueryFilters());
    }

    [Fact]
    public async Task Purge_PauseEinesGeteiltenHundes_BleibtBeiDenAnderen_NurDerVerweisAufMichGeht()
    {
        var (dienst, db, _) = Aufsetzen();
        var ich = Guid.NewGuid();
        var mitbesitzer = Guid.NewGuid();
        var hundId = HundMitAllem(db, ich, "Bello");
        db.DogOwners.Add(new DogOwner { DogId = hundId, UserId = mitbesitzer });
        db.DogPauses.Add(new DogPause { DogId = hundId, Reason = DogPauseReason.Injured, StartDate = new DateOnly(2026, 10, 1), CreatedByUserId = ich });
        await db.SaveChangesAsync();

        await dienst.PurgeAsync(ich);

        var pause = Assert.Single(db.DogPauses.IgnoreQueryFilters());
        Assert.Equal(hundId, pause.DogId);
        Assert.Null(pause.CreatedByUserId);
    }
}
