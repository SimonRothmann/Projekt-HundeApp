using System.Net.Http.Json;
using System.Security.Cryptography;
using Dogity.Application.Abstractions;
using Dogity.Application.Tests.TestSupport;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

namespace Dogity.Application.Tests.Http;

/// <summary>
/// Die echte Anwendung aus <c>Program.cs</c> auf einer frischen Postgres-Datenbank, einmal für die
/// ganze Gruppe (der Start mit Migrationen und Seedern kostet Sekunden). Umgebung "Testing", also
/// weder Demo-Daten noch offene CORS. Die Konfiguration steht nur hier, und nach außen geht nichts:
/// Hintergrunddienste sind entfernt, jeder HTTP-Aufruf der Anwendung scheitert.
/// </summary>
public sealed class AnwendungFixture : IAsyncLifetime
{
    public const string Passwort = "Nur-fuer-den-Test-4711";

    private readonly PostgresDatenbank _datenbank = new();
    private WebApplicationFactory<Program>? _anwendung;
    private int _adressen;

    public IServiceProvider Dienste => _anwendung!.Services;

    public async Task InitializeAsync()
    {
        if (PostgresDatenbank.Ueberspringen) return;
        await _datenbank.InitializeAsync();
        _anwendung = new WebApplicationFactory<Program>().WithWebHostBuilder(host =>
        {
            host.UseEnvironment("Testing");
            foreach (var (schluessel, wert) in new Dictionary<string, string>
            {
                ["ConnectionStrings:Default"] = _datenbank.Verbindungszeichenfolge,
                ["Jwt:Secret"] = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)),
                ["Cors:AllowedOrigins:0"] = "https://localhost",
                ["Frontend:BaseUrl"] = "https://localhost",
                // Leer, auch wenn die Umgebung des Rechners etwas anderes vorgibt.
                ["Email:Smtp:Host"] = "",
                ["Push:PublicKey"] = "",
                ["Push:PrivateKey"] = "",
                ["Admin:Email"] = "",
                ["Demo:Aktiv"] = "false",
                ["Logging:LogLevel:Default"] = "Warning",
            })
                host.UseSetting(schluessel, wert);

            host.ConfigureTestServices(dienste =>
            {
                foreach (var dienst in dienste.Where(d => d.ServiceType == typeof(IHostedService)
                             && d.ImplementationType?.Namespace == "Dogity.Api.Hosting").ToList())
                    dienste.Remove(dienst);
                dienste.ConfigureHttpClientDefaults(client => client.ConfigurePrimaryHttpMessageHandler(() => new KeinNetz()));
            });
        });
        _ = _anwendung.Server;
    }

    public async Task DisposeAsync()
    {
        if (_anwendung is not null) await _anwendung.DisposeAsync();
        await _datenbank.DisposeAsync();
    }

    /// <summary>
    /// Ein Browser: eigene Cookies, der Kopf <c>X-Dogity</c> wie im Frontend und eine eigene Adresse,
    /// damit sich die Fälle nicht die Drossel je IP teilen.
    /// </summary>
    public HttpClient Client(bool mitKopf = true, bool mitCookies = true)
    {
        var client = _anwendung!.CreateClient(new WebApplicationFactoryClientOptions
        {
            BaseAddress = new Uri("https://localhost"),
            HandleCookies = mitCookies,
        });
        var nummer = Interlocked.Increment(ref _adressen);
        client.DefaultRequestHeaders.Add("X-Forwarded-For", $"10.0.{nummer / 250}.{nummer % 250 + 1}");
        if (mitKopf) client.DefaultRequestHeaders.Add("X-Dogity", "1");
        return client;
    }

    /// <summary>Ein neues Konto, angemeldet (die Registrierung setzt die Cookies).</summary>
    public async Task<(HttpClient Client, string Email)> NeuesKontoAsync()
    {
        var client = Client();
        var email = $"{Guid.NewGuid():N}@dogity.test";
        var antwort = await client.PostAsJsonAsync("/api/auth/register",
            new { email, password = Passwort, firstName = "Test", lastName = "Person" });
        antwort.EnsureSuccessStatusCode();
        return (client, email);
    }

    private sealed class KeinNetz : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            throw new HttpRequestException("Kein Netz im Test.");
    }
}
