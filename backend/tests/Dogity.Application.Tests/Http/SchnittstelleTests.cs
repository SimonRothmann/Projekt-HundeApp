using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Dogity.Application.Abstractions;
using Dogity.Application.Tests.TestSupport;
using Dogity.Domain.Planning;
using Dogity.Infrastructure.Email;
using Microsoft.Extensions.DependencyInjection;

namespace Dogity.Application.Tests.Http;

/// <summary>
/// Routing, Anmeldung, Rechte, JSON und Statuscodes über HTTP (die Dienste selbst sind einzeln getestet).
/// Welche Endpunkte anonym sein dürfen, hält <see cref="Identity.AnonymeEndpunkteTests"/> fest.
/// </summary>
public class SchnittstelleTests(AnwendungFixture anwendung) : IClassFixture<AnwendungFixture>
{
    private static readonly string Heute = DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd");

    private static object Hund(string name) => new { name, gender = 0 };

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage antwort)
    {
        var text = await antwort.Content.ReadAsStringAsync();
        Assert.True(antwort.IsSuccessStatusCode, $"{(int)antwort.StatusCode} {text}");
        return JsonDocument.Parse(text).RootElement;
    }

    private static async Task<Guid> IdAsync(HttpResponseMessage antwort) => (await JsonAsync(antwort)).GetProperty("id").GetGuid();

    private static async Task<string[]> FehlerAsync(HttpResponseMessage antwort) =>
        JsonDocument.Parse(await antwort.Content.ReadAsStringAsync()).RootElement.GetProperty("errors").EnumerateArray().Select(e => e.GetString()!).ToArray();

    private static Task<HttpResponseMessage> AnmeldenAsync(HttpClient client, string email, string passwort) =>
        client.PostAsJsonAsync("/api/auth/login", new { email, password = passwort });

    [PostgresFact]
    public void OhneKonfiguration_WirdNichtsVersendet()
    {
        using var scope = anwendung.Dienste.CreateScope();

        Assert.IsType<LoggingEmailSender>(scope.ServiceProvider.GetRequiredService<IEmailSender>());
    }

    [PostgresFact]
    public async Task RegistrierenUndAnmelden_ZugangNurMitCookieUndKopfBeimSchreiben()
    {
        var (_, email) = await anwendung.NeuesKontoAsync();
        var client = anwendung.Client();
        Assert.Equal(HttpStatusCode.OK, (await AnmeldenAsync(client, email, AnwendungFixture.Passwort)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/dogs")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anwendung.Client().GetAsync("/api/dogs")).StatusCode);

        // Der Kopf wird nur bei ändernden Anfragen verlangt, Lesen bleibt frei (siehe KopfBeiCookies).
        client.DefaultRequestHeaders.Remove("X-Dogity");
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/dogs", Hund("Bello"))).StatusCode);
        Assert.Empty((await JsonAsync(await client.GetAsync("/api/dogs"))).EnumerateArray());
    }

    [PostgresFact]
    public async Task FalschesPasswort_AntwortetWieEineUnbekannteAdresse()
    {
        var (_, email) = await anwendung.NeuesKontoAsync();

        var falsch = await AnmeldenAsync(anwendung.Client(), email, "das-ist-es-nicht-123");
        var unbekannt = await AnmeldenAsync(anwendung.Client(), "niemand@dogity.test", "das-ist-es-nicht-123");

        Assert.Equal(HttpStatusCode.Unauthorized, falsch.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unbekannt.StatusCode);
        Assert.Equal(await falsch.Content.ReadAsStringAsync(), await unbekannt.Content.ReadAsStringAsync());
        Assert.Single(await FehlerAsync(falsch));
    }

    [PostgresFact]
    public async Task ErneuernUndAbmelden_DanachIstDerZugangWeg()
    {
        var (_, email) = await anwendung.NeuesKontoAsync();
        var client = anwendung.Client();
        Assert.Equal(HttpStatusCode.OK, (await AnmeldenAsync(client, email, AnwendungFixture.Passwort)).StatusCode);

        var erneuert = await client.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.OK, erneuert.StatusCode);
        // Den Token merken, um ihn nach dem Abmelden noch einmal ohne Cookie-Speicher vorzulegen.
        var cookie = erneuert.Headers.GetValues("Set-Cookie").Single(c => c.StartsWith("dogity_rt=")).Split(';')[0];
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/dogs")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/logout", null)).StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/dogs")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/refresh", null)).StatusCode);
        var alt = anwendung.Client(mitCookies: false);
        alt.DefaultRequestHeaders.Add("Cookie", cookie);
        Assert.Equal(HttpStatusCode.Unauthorized, (await alt.PostAsync("/api/auth/refresh", null)).StatusCode);
    }

    [PostgresFact]
    public async Task FremderHund_IstFuerAndereNichtDa_UndBleibtUnveraendert()
    {
        var (a, _) = await anwendung.NeuesKontoAsync();
        var (b, _) = await anwendung.NeuesKontoAsync();
        var (hund, training, ziel) = await HundMitTrainingUndZielAsync(a);
        await JsonAsync(await a.PutAsJsonAsync($"/api/dogs/{hund}/trainingsrhythmus", new { days = 1, hour = 17 }));

        string[] lesewege =
        [
            $"/api/dogs/{hund}", $"/api/trainings?dogId={hund}", $"/api/goals?dogId={hund}", $"/api/dogs/{hund}/trainingsrhythmus",
        ];
        async Task<string[]> StandAsync() =>
            await Task.WhenAll(lesewege.Select(async weg => (await JsonAsync(await a.GetAsync(weg))).GetRawText()));
        var vorher = await StandAsync();

        var versuche = new List<(string Name, Task<HttpResponseMessage> Antwort)>();
        foreach (var weg in lesewege)
            versuche.Add(($"GET {weg}", b.GetAsync(weg)));
        versuche.Add(("PUT Hund", b.PutAsJsonAsync($"/api/dogs/{hund}", Hund("Übernommen"))));
        versuche.Add(("DELETE Hund", b.DeleteAsync($"/api/dogs/{hund}")));
        versuche.Add(("PUT Trainingsnotiz", b.PutAsJsonAsync($"/api/trainings/{training}/notes", new { notes = "fremd" })));
        versuche.Add(("DELETE Training", b.DeleteAsync($"/api/trainings/{training}")));
        versuche.Add(("PUT Trainingstage", b.PutAsJsonAsync($"/api/dogs/{hund}/trainingsrhythmus", new { days = 2, hour = 9 })));
        versuche.Add(("DELETE Trainingstage", b.DeleteAsync($"/api/dogs/{hund}/trainingsrhythmus")));
        versuche.Add(("PUT Zielstatus", b.PutAsJsonAsync($"/api/goals/{ziel}/status", new { status = (int)GoalStatus.Cancelled })));
        versuche.Add(("DELETE Ziel", b.DeleteAsync($"/api/goals/{ziel}")));

        var abweichend = new List<string>();
        foreach (var (name, antwort) in versuche)
            if ((await antwort).StatusCode is var status && status != HttpStatusCode.NotFound)
                abweichend.Add($"{name}: {(int)status}");
        Assert.Empty(abweichend);
        // Aufzeichnende Aktionen antworten seit jeher mit 400 statt 404 (siehe ApiControllerBase.FromResultAlsBadRequest).
        Assert.Equal(HttpStatusCode.BadRequest, (await b.PostAsJsonAsync("/api/trainings", Training(hund))).StatusCode);
        Assert.Equal(vorher, await StandAsync());
    }

    [PostgresFact]
    public async Task AdminEndpunkte_SindFuerEinNormalesKontoVerboten()
    {
        var (client, _) = await anwendung.NeuesKontoAsync();

        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/stats")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/admin/clubs", new { name = "Neuer Verein" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync("/api/admin/sachkunde/questions")).StatusCode);
    }

    [PostgresFact]
    public async Task UngueltigeEingaben_Ergeben400MitLesbarerMeldung()
    {
        var (client, _) = await anwendung.NeuesKontoAsync();

        var zuLang = await client.PostAsJsonAsync("/api/dogs", Hund(new string('x', 5000)));
        var kaputt = await client.PostAsync("/api/dogs", new StringContent("{ kaputt", Encoding.UTF8, "application/json"));

        foreach (var antwort in new[] { zuLang, kaputt })
        {
            Assert.Equal(HttpStatusCode.BadRequest, antwort.StatusCode);
            Assert.NotEmpty(await FehlerAsync(antwort));
            var text = await antwort.Content.ReadAsStringAsync();
            Assert.DoesNotContain("Exception", text);
            Assert.DoesNotContain("   at ", text);
        }
        Assert.Contains("Der Name", (await FehlerAsync(zuLang))[0]);
    }

    [PostgresFact]
    public async Task Dashboard_HatDieFelderInDerFormDesFrontends()
    {
        var (client, _) = await anwendung.NeuesKontoAsync();
        await HundMitTrainingUndZielAsync(client);

        var dashboard = await JsonAsync(await client.GetAsync("/api/dashboard"));

        foreach (var feld in new[] { "openFeedback", "groupInvitations", "clubInvitations" })
            Assert.Equal(JsonValueKind.Array, dashboard.GetProperty(feld).ValueKind);
        var eintrag = dashboard.GetProperty("dogs")[0];
        Assert.Equal(JsonValueKind.Number, eintrag.GetProperty("dog").GetProperty("gender").ValueKind);
        Assert.Equal(JsonValueKind.Number, eintrag.GetProperty("activeGoals")[0].GetProperty("status").ValueKind);
        Assert.Equal(Heute, eintrag.GetProperty("lastTraining").GetProperty("date").GetString());
        Assert.False(eintrag.GetProperty("hasTrainingRhythm").GetBoolean());
    }

    private static object Training(Guid hund) => new
    {
        dogId = hund,
        date = Heute,
        durationMinutes = 20,
        exercises = new[] { new { freeTextLabel = "Spielen", rating = 4, difficulty = 0, success = true } },
    };

    private static async Task<(Guid Hund, Guid Training, Guid Ziel)> HundMitTrainingUndZielAsync(HttpClient client)
    {
        var hund = await IdAsync(await client.PostAsJsonAsync("/api/dogs", Hund("Bello")));
        var training = await IdAsync(await client.PostAsJsonAsync("/api/trainings", Training(hund)));
        var sport = (await JsonAsync(await client.GetAsync("/api/sports"))).EnumerateArray()
            .Single(s => s.GetProperty("code").GetString() == "BH").GetProperty("id").GetGuid();
        var ziel = await IdAsync(await client.PostAsJsonAsync("/api/goals",
            new { dogId = hund, sportId = sport, targetDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(90)), isCustom = true }));
        return (hund, training, ziel);
    }
}
