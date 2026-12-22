using Dogity.Infrastructure;
using Dogity.Infrastructure.Identity;
using Dogity.Infrastructure.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Dogity.Application.Tests.Identity;

/// <summary>Die Passwortregel, wie AddInfrastructure sie einrichtet - nur die Datenbank ist ausgetauscht.</summary>
public class PasswortregelTests
{
    private static ServiceProvider Baue()
    {
        var konfiguration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = "Host=localhost;Database=test",
                ["Jwt:Secret"] = new string('x', 48),
            })
            .Build();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddInfrastructure(konfiguration);
        services.RemoveAll<DbContextOptions<ApplicationDbContext>>();
        services.RemoveAll<IDbContextOptionsConfiguration<ApplicationDbContext>>();
        var datenbank = Guid.NewGuid().ToString();
        services.AddDbContext<ApplicationDbContext>(o => o.UseInMemoryDatabase(datenbank));
        return services.BuildServiceProvider();
    }

    private static ApplicationUser Konto() => new()
    {
        UserName = "erika.beispiel@beispiel.de", Email = "erika.beispiel@beispiel.de", FirstName = "Erika", LastName = "Beispiel",
    };

    private static async Task<IdentityResult> AnlegenAsync(string passwort)
    {
        await using var provider = Baue();
        using var scope = provider.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>().CreateAsync(Konto(), passwort);
    }

    [Theory]
    [InlineData("Passwort123")]
    [InlineData("  iloveyou123  ")]
    [InlineData("qwertz1234")]
    [InlineData("aaaaaaaaaaaa")]
    [InlineData("12345678901234")]
    [InlineData("9876543210")]
    [InlineData("qwertzuiop")]
    [InlineData("poiuztrewq")]
    [InlineData("Erika.Beispiel@beispiel.de")]
    [InlineData("erika.beispiel")]
    [InlineData("Dogity2026")]
    public async Task LeichtZuErratendes_WirdAbgelehnt(string passwort)
    {
        var ergebnis = await AnlegenAsync(passwort);

        Assert.Equal(HaeufigePasswoerter.Meldung, Assert.Single(ergebnis.Errors).Description);
    }

    [Theory]
    [InlineData("hund sucht die leine")]
    [InlineData("kmvtrplqzw")]
    [InlineData("dogity macht spass")]
    public async Task WoerterOhneZiffernUndGrossbuchstaben_Reichen(string passwort) =>
        Assert.True((await AnlegenAsync(passwort)).Succeeded);

    [Fact]
    public async Task NeunZeichen_SindZuKurz()
    {
        var ergebnis = await AnlegenAsync("kmvtrplqz");

        Assert.Equal("PasswordTooShort", Assert.Single(ergebnis.Errors).Code);
    }

    [Fact]
    public async Task BestehendesKontoMitSchwachemPasswort_MeldetSichWeiterAn()
    {
        await using var provider = Baue();
        using var scope = provider.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var konto = Konto();
        konto.PasswordHash = users.PasswordHasher.HashPassword(konto, "Abc12345");
        Assert.True((await users.CreateAsync(konto)).Succeeded);

        Assert.True(await users.CheckPasswordAsync(konto, "Abc12345"));
    }
}
