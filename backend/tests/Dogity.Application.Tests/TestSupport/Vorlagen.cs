using Dogity.Infrastructure.Persistence;
using Dogity.Infrastructure.Persistence.Seed;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.Extensions.DependencyInjection;

namespace Dogity.Application.Tests.TestSupport;

/// <summary>
/// Einmal befüllter Datenbestand, den jeder Test als eigene Kopie bekommt. Die Seeder brauchen gegen
/// EF In-Memory Sekunden, das Kopieren der Zeilen Millisekunden - und jeder Test behält seine eigene
/// Datenbank, darf also weiter schreiben.
/// </summary>
public sealed class Vorlage(Func<Task<ApplicationDbContext>> befuellen)
{
    private readonly Lazy<Task<List<PropertyValues>>> _zeilen = new(async () => await LesenAsync(await befuellen()));

    /// <summary>Der globale Sportkatalog, wie ihn <see cref="SportCatalogSeeder"/> auf leerer Datenbank anlegt.</summary>
    public static readonly Vorlage Katalog = new(async () =>
    {
        var db = InMemoryDbContext.Create();
        await SportCatalogSeeder.SeedAsync(new ServiceCollection().AddSingleton(db).BuildServiceProvider());
        return db;
    });

    public async Task KopierenNachAsync(ApplicationDbContext ziel)
    {
        // Je Aufruf neue Objekte: EF verknüpft sie untereinander, Tests ändern sie.
        foreach (var zeile in await _zeilen.Value)
            ziel.Add(zeile.ToObject());
        await ziel.SaveChangesAsync();
    }

    private static async Task<List<PropertyValues>> LesenAsync(ApplicationDbContext db)
    {
        db.ChangeTracker.Clear();
        var zeilen = new List<PropertyValues>();
        foreach (var typ in db.Model.GetEntityTypes())
        {
            // ToObject() kennt nur echte Eigenschaften - Schattenspalten gingen still verloren.
            if (typ.GetProperties().Any(p => p.IsShadowProperty()))
                throw new InvalidOperationException($"{typ.Name} hat Schatteneigenschaften, die Vorlage kann sie nicht kopieren.");

            var menge = (IQueryable<object>)typeof(DbContext).GetMethod(nameof(DbContext.Set), Type.EmptyTypes)!
                .MakeGenericMethod(typ.ClrType).Invoke(db, null)!;
            zeilen.AddRange((await menge.IgnoreQueryFilters().ToListAsync()).Select(x => db.Entry(x).CurrentValues.Clone()));
        }
        return zeilen;
    }
}
