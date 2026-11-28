using Dogity.Api.Hosting;
using Dogity.Application;
using Dogity.Application.Abstractions;
using Dogity.Application.Community;
using Dogity.Application.Planning;
using Dogity.Application.Tracking;
using Dogity.Infrastructure;
using Dogity.Infrastructure.Identity;
using Dogity.Infrastructure.Persistence;
using Dogity.Infrastructure.Persistence.Seed;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.OpenApi;

var builder = WebApplication.CreateBuilder(args);

// Größte echte Anfrage: eine Fährte mit der Höchstzahl an Punkten
// (GpsTrackService.MaxPunkteJeAufzeichnung, ~7 MB JSON); ein Hundebild wiegt
// als Data-URI unter 3 MB. Kestrel nähme sonst 30 MB je Anfrage an - Platz für
// eine Viertelmillion GPS-Punkte, deren Auswertung den Server band.
builder.WebHost.ConfigureKestrel(kestrel => kestrel.Limits.MaxRequestBodySize = 12 * 1024 * 1024);

builder.Services.AddControllers().MitEigenenFormfehlern();

// JSON-Antworten (Trainingslisten, GPS-Tracks mit vielen Punkten) sind gut
// kompressibel - spart auf mobilen Verbindungen auf dem Hundeplatz Bandbreite
// und Ladezeit bei vernachlässigbarem CPU-Overhead.
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new OpenApiInfo { Title = "Dogity API", Version = "v1" });
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.ApiKey,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "JWT Bearer Token: \"Bearer {token}\""
    });
    // Microsoft.OpenApi v2: Das Schema wird über eine Referenz auf das Dokument
    // angesprochen, daher der Delegate statt eines fertigen Objekts.
    options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
    {
        [new OpenApiSecuritySchemeReference("Bearer", document)] = []
    });
});

// Reihenfolge folgt ARCHITECTURE.md "Entwicklungsreihenfolge": Application
// vor Infrastructure, damit Infrastructure-Implementierungen die in
// Application definierten Abstraktionen erfüllen.
builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);

// Adaptive Trainingsplan-Regenerierung im Hintergrund (P4b).
builder.Services.AddHostedService<PlanRegenerationBackgroundService>();

// Automatische Erinnerungen (Termin am Vortag, Fährte, offene Rückmeldungen) als
// Glocke + Push, alle zehn Minuten geprüft.
builder.Services.AddHostedService<ErinnerungBackgroundService>();

// Aufbewahrungsfristen: gelöschte GPS-Daten (30 Tage) und Benachrichtigungen (90 Tage),
// jede Nacht um 03:30 Uhr.
builder.Services.AddHostedService<AufbewahrungBackgroundService>();

// Aufbewahrungsfrist der Gruppen-Anmeldungen (12 Monate ohne Aktivität).
builder.Services.AddHostedService<RegistrationRetentionBackgroundService>();

// Aufbewahrungsfrist der Arbeitseinsätze (drittletztes Kalenderjahr).
builder.Services.AddHostedService<ClubWorkRetentionBackgroundService>();

// Gastzugänge ("App ausprobieren"): abgelaufene Konten und Gast-Vereine restlos löschen.
builder.Services.AddHostedService<GastkontoBackgroundService>();

// Versand von Mails und Push-Nachrichten außerhalb des Requests (Warteschlangen
// in Dogity.Infrastructure). Auch ohne SMTP/VAPID registriert: Dann
// protokolliert bzw. verwirft der Dienst nur, es ändert sich nichts an der Anwendung.
builder.Services.AddHostedService<MailVersandBackgroundService>();
builder.Services.AddHostedService<PushVersandBackgroundService>();

// Wetter von Fährten und Trainings nach dem Speichern nachtragen (Warteschlange
// in Dogity.Infrastructure): Speichern wartet nie auf Open-Meteo.
builder.Services.AddHostedService<WetterNachtragBackgroundService>();

// Abfragen der Hauptseiten einmal nach dem Start ausführen, damit der erste
// Aufruf nach einem Deploy nicht spürbar langsamer ist.
builder.Services.AddHostedService<WarmstartBackgroundService>();

// Hinter Caddy (Reverse Proxy im Docker-Netzwerk) sieht Kestrel als
// RemoteIpAddress nur die Proxy-IP. Für IP-basiertes Rate-Limiting und
// korrekte Logs die X-Forwarded-*-Header übernehmen. KnownIPNetworks/-Proxies
// leeren ist hier vertretbar: der Backend-Port ist nicht öffentlich
// exponiert (nur Caddy erreicht ihn über das interne Docker-Netzwerk),
// gespoofte Header von außen kommen also gar nicht erst an.
//
// KnownIPNetworks statt KnownNetworks seit ASP.NET Core 10 (ASPDEPR005);
// gleiche Bedeutung, die alte Eigenschaft ist als veraltet markiert.
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

// Vorschau-Schalter (Standard aus), siehe Dogity.Application.Common.Vorschau und docs/BETRIEB.md.
builder.Services.AddSingleton(new Dogity.Application.Common.Vorschau(builder.Configuration.GetValue<bool>("Vorschau:Vereinsleben")));

// Zähler je E-Mail-Adresse für die Anmeldung, siehe AnmeldeDrossel.
builder.Services.AddSingleton(_ => new AnmeldeDrossel());

// Die Anmelde-Cookies (Namen und Attribute an einer Stelle), siehe AnmeldeCookies.
builder.Services.AddSingleton(sp => new AnmeldeCookies(
    !builder.Environment.IsDevelopment(),
    sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<JwtSettings>>(),
    sp.GetRequiredService<TimeProvider>()));

// IP-basiertes Rate-Limit für die anonymen Auth-Endpoints (Login, Register,
// Forgot-Password): Identity-Lockout schützt nur pro Konto - ohne Drosselung
// pro IP bleiben Passwort-Spraying über viele Konten, Massenregistrierung
// und E-Mail-Versand-Spam über forgot-password möglich. 10 Requests/Minute
// pro IP reicht für jede legitime Nutzung (auch Familien hinter einem NAT). Nur die
// Anmeldung selbst hat eine weitere Grenze ("anmelden"), weil sich bei Veranstaltungen
// viele ein WLAN teilen.
//
// Die IP stimmt nur, weil Caddy hinter Cloudflare die echte Client-Adresse
// weiterreicht (siehe deploy/caddy/Caddyfile, servers-Block). Ohne das zählte
// dieser Topf je Cloudflare-Knoten statt je Person.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

    // Ablehnungen ins Betriebslog, damit sich messen lässt, ob die Drossel echte
    // Nutzer:innen trifft (Vereinsheim-WLAN) - der Proxy schreibt kein Zugriffs-
    // protokoll. Nur das Route-Template, nie der echte Pfad: Er kann Einladungs-
    // codes enthalten. Keine IP, kein Query-String, keine Kopfzeilen.
    options.OnRejected = (context, _) =>
    {
        var request = context.HttpContext.Request;
        var route = (context.HttpContext.GetEndpoint() as RouteEndpoint)?.RoutePattern.RawText ?? "unbekannt";
        context.HttpContext.RequestServices.GetRequiredService<ILoggerFactory>()
            .CreateLogger("Drossel")
            .LogWarning("Drossel: {Methode} {Route} abgelehnt", request.Method, route);
        return ValueTask.CompletedTask;
    };
    // Anmelden: weiter als "auth", weil sich bei Vereinsveranstaltungen viele ein WLAN (eine IP) teilen.
    // Das einzelne Konto schützt zusätzlich der Zähler je E-Mail-Adresse (AnmeldeDrossel) und Identity.
    options.AddPolicy("anmelden", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(1),
            }));

    options.AddPolicy("auth", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
            }));

    // Gastzugang anlegen (anonym): Jeder Aufruf erzeugt Konto, Hund, Verlauf und einen ganzen Verein -
    // deutlich enger als "auth", je IP und Stunde. 20 statt 3: Bei einem Schnuppertraining oder Vereinsabend
    // probieren viele über dasselbe WLAN (eine IP) die App aus. Die Last begrenzt ohnehin die Obergrenze
    // gleichzeitiger Gäste (Gastkonto.MaxAktiv).
    options.AddPolicy("gast", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromHours(1),
            }));

    // Eigener, weiterer Topf für Token-Erneuerung und Abmelden. Beides lief
    // bisher im Anmelde-Topf mit: Jede App erneuert stündlich ihren Token, und
    // ein paar Geräte hinter einem Anschluss (Vereinsheim-WLAN) reichten, um
    // echte Anmeldungen auszusperren - oder umgekehrt. Raten lässt sich hier
    // nichts, ein Refresh-Token hat 256 Bit Zufall; das Limit begrenzt nur
    // die Last.
    options.AddPolicy("refresh", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 60,
                Window = TimeSpan.FromMinutes(1),
            }));

    // Öffentliche Einladungsseite der Vereine (ohne Anmeldung erreichbar) und
    // der Beitritt darüber. Ein QR-Code am Vereinsheim wird von vielen auf
    // einmal gescannt, die hinter demselben WLAN dieselbe IP haben - daher
    // weiter als "auth", aber begrenzt, damit sich Codes nicht ausprobieren
    // lassen.
    options.AddPolicy("invite", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(1),
            }));

    // Öffentliches Anmeldeformular der Gruppen (POST, ohne Konto erreichbar).
    // Enger als "invite": Hier wird geschrieben, und der Link hängt auf einem
    // Aushang - jede:r mit dem Code könnte das Formular sonst vollschreiben
    // (zusätzlich zur Obergrenze je Gruppe und dem Köder-Feld). Zehn je Minute
    // reichen für jede echte Anmeldung, auch wenn mehrere im Vereinsheim-WLAN
    // dieselbe IP haben.
    options.AddPolicy("anmeldung", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 10,
                Window = TimeSpan.FromMinutes(1),
            }));

    // Übungsprüfung der Sachkunde (ziehen und abgeben, ohne Anmeldung). Beide
    // laden den ganzen Katalog (72 Fragen mit Antworten) aus der Datenbank -
    // schwerer als die übrigen anonymen Lesezugriffe. Eine echte Prüfung braucht
    // zwei Aufrufe in mehreren Minuten; 30 je Minute lassen auch eine Klasse
    // hinter einer IP üben, bremsen aber jede Schleife.
    options.AddPolicy("pruefung", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 30,
                Window = TimeSpan.FromMinutes(1),
            }));

    // Abmelden von den Mails über den Link in der Mail (ohne Anmeldung). Das Token
    // lässt sich nicht erraten; das Limit begrenzt nur die Last. Großzügiger als
    // "anmeldung": Mailprogramme und Link-Scanner rufen gern mehrfach auf, und
    // hinter einem Firmen-Gateway teilen sich viele eine IP.
    options.AddPolicy("abmeldung", httpContext =>
        RateLimitPartition.GetFixedWindowLimiter(
            httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = 20,
                Window = TimeSpan.FromMinutes(1),
            }));
});

builder.Services.AddCors(options =>
{
    options.AddPolicy("Frontend", policy =>
    {
        // Jede Anfrage mit Anmelde-Token ist für den Browser "nicht einfach"
        // und bekommt eine Vorab-Anfrage (OPTIONS), weil das Frontend auf einer
        // anderen Domain liegt als die API. Ohne Access-Control-Max-Age merkt
        // sich der Browser deren Antwort nur wenige Sekunden - die Startseite
        // brauchte damit auf dem Handy für jede Anfrage zwei Rundreisen.
        // Browser deckeln den Wert selbst (Chrome zwei Stunden, Safari kürzer).
        policy.SetPreflightMaxAge(TimeSpan.FromHours(2));

        // Die Anmeldung liegt in Cookies: Der Browser schickt sie nur mit, wenn die Antwort
        // der API Anmeldedaten ausdrücklich erlaubt (AllowAnyHeader deckt X-Dogity ab).
        policy.AllowCredentials();

        if (builder.Environment.IsDevelopment())
        {
            // Bewusst permissiv in Development: erlaubt z.B. das Testen von
            // einem Smartphone im selben WLAN über die LAN-IP des Rechners,
            // ohne diese (dynamische, oft per DHCP wechselnde) IP fest in
            // Cors:AllowedOrigins eintragen zu müssen. In Production bleibt
            // die feste Origin-Liste aus der Konfiguration Pflicht.
            policy.SetIsOriginAllowed(_ => true).AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("ETag");
        }
        else
        {
            var origins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
            // ETag muss ausdrücklich freigegeben werden: Das Frontend liegt auf
            // einer anderen Herkunft als die API, und ETag gehört nicht zu den
            // Kopfzeilen, die ein Browser dort von sich aus durchreicht. Ohne
            // die Freigabe liest das Frontend null und der bedingte Abruf der
            // Hundebilder (If-None-Match) käme nie zustande.
            policy.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("ETag");
        }
    });
});

var app = builder.Build();

// Migrationen, Rollen, Sportarten-/Übungskatalog und Admin-Bootstrap laufen
// IMMER beim Start, nicht nur in Development - das sind keine Demo-/
// Testdaten, sondern die Daten, die die App auch in Production für ihre
// Kernfunktion (Trainingspläne gegen echte Prüfungsordnungen) zwingend
// braucht. Ohne das würde eine Production-Instanz mit leerem Sportarten-
// katalog starten. Die erfundenen Demo-Accounts/-Daten laufen nur in
// Development oder mit Demo:Aktiv (die Testumgebung läuft als Staging und
// schaltet sie darüber ein); Swagger-UI bleibt auf Development beschränkt.
using (var scope = app.Services.CreateScope())
{
    await scope.ServiceProvider.GetRequiredService<ApplicationDbContext>().Database.MigrateAsync();
    await RoleSeeder.SeedAsync(scope.ServiceProvider);
    await SportCatalogSeeder.SeedAsync(scope.ServiceProvider);
    await CountrySeeder.SeedAsync(scope.ServiceProvider);
    // Fragenkataloge der Sachkundeprüfung - wie der Sportkatalog Stammdaten,
    // die auch eine Production-Instanz braucht, keine Demodaten.
    await SachkundeSeeder.SeedAsync(scope.ServiceProvider);
    await AdminBootstrapper.SeedAsync(scope.ServiceProvider, builder.Configuration);

    if (app.Environment.IsDevelopment() || builder.Configuration.GetValue<bool>("Demo:Aktiv"))
    {
        await DemoDataSeeder.SeedAsync(scope.ServiceProvider);
        // Danach und bei jedem Start: ergänzt die Demo-Konten um Szenarien (siehe
        // DemoSzenarienSeeder) - der DemoDataSeeder oben bricht ab, sobald es die Konten gibt.
        await DemoSzenarienSeeder.SeedAsync(scope.ServiceProvider);
    }

    // Einmaliger Backfill der Übungs-Mastery aus der bestehenden Historie
    // (P2, siehe docs/SMART_TRAINING_PLAN.md). Läuft NACH allen Seedern und
    // vor dem Serving; ist idempotent (nur solange keine Mastery-Zeilen da sind).
    await scope.ServiceProvider.GetRequiredService<IExerciseMasteryService>().BackfillIfEmptyAsync();
    // Einmalige Nachauswertung bestehender Fährten-Abläufe (idempotent: wertet
    // nur Abläufe ohne EvaluatedAt oder mit älterem Stand der Auswertung aus).
    await scope.ServiceProvider.GetRequiredService<IGpsTrackEvaluationBackfill>().BackfillAsync();
    // Trainer-Kennzeichen (Identity-Rolle TRAINER) mit der Datenlage abgleichen.
    // Die Rolle wurde bis hierher nie vergeben - Trainer:innen standen in der
    // Admin-Übersicht nur als "USER". Idempotent und in beide Richtungen.
    await scope.ServiceProvider.GetRequiredService<ITrainerRoleService>().BackfillAsync();
    // Vereins-/Gruppenzeilen gelöschter Nutzer wegräumen. Das Löschen eines
    // Kontos hat sie früher stehen lassen; sie tauchten als "(unbekannt)" in
    // den Beitrittsanfragen auf. Idempotent - ohne Waisen tut der Lauf nichts.
    var verwaiste = await scope.ServiceProvider.GetRequiredService<ICommunityOrphanCleanup>().CleanupAsync();
    if (verwaiste > 0)
        app.Logger.LogInformation("{Anzahl} verwaiste Vereins-/Gruppenzeilen entfernt.", verwaiste);

    // Anmelde-Tokens gelöschter Konten: Die Kontolöschung hat sie früher nur
    // widerrufen stehen lassen. Idempotent - ohne Altbestand findet der Lauf nichts.
    var verwaisteTokens = await scope.ServiceProvider.GetRequiredService<IRefreshTokenService>().DeleteOrphanedAsync();
    if (verwaisteTokens > 0)
        app.Logger.LogInformation("{Anzahl} Anmelde-Tokens gelöschter Konten entfernt.", verwaisteTokens);

    // Fährten gelöschter Trainings: Das Löschen eines Trainings hat sie früher
    // stehen lassen (Admin-Zähler, GPS-Punkte). Idempotent - ohne Altbestand
    // findet der Lauf nichts.
    var verwaisteFaehrten = await scope.ServiceProvider.GetRequiredService<IGpsTrackOrphanCleanup>().CleanupAsync();
    if (verwaisteFaehrten > 0)
        app.Logger.LogInformation("{Anzahl} Fährten gelöschter Trainings weich gelöscht.", verwaisteFaehrten);
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

// Muss vor allem laufen, was die Client-IP liest (Rate-Limiter, Logging).
app.UseForwardedHeaders();

app.UseResponseCompression();

app.UseHttpsRedirection();

// CORS vor der Drossel: Die 429 trägt dann schon die Freigabe-Kopfzeilen, und
// das Frontend kann "zu viele Versuche" lesen statt eines Netzwerkfehlers. Die
// Drossel-Richtlinien hängen am Endpunkt (EnableRateLimiting) und brauchen nur
// das Routing, das vorher implizit läuft - die Reihenfolge ändert daran nichts.
app.UseCors("Frontend");

// Nach CORS, damit die 403 die Freigabe-Kopfzeilen trägt (siehe KopfBeiCookies).
app.UseKopfBeiCookies();

app.UseRateLimiter();

app.UseAuthentication();
app.UseAuthorization();

// Nach CORS: Die Freigabe-Kopfzeilen stehen dann schon an der Antwort, und
// das Frontend kann die 400 lesen statt eines CORS-Fehlers.
app.UseTextZuLangAls400();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }))
    .WithName("HealthCheck");

app.MapControllers();

app.Run();
