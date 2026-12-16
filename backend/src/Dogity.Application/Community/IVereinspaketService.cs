using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>Freischaltung des Vereinspakets je Verein. Die Rechte (Admin) prüft der Controller; gesperrt wird nichts.</summary>
public interface IVereinspaketService
{
    /// <summary>Der Paketstand aller echten Vereine (Gast-Vereine ausgenommen).</summary>
    Task<Result<IReadOnlyList<VereinspaketDto>>> GetAllAsync(CancellationToken ct = default);

    Task<Result<VereinspaketDto>> SetAsync(Guid clubId, SetVereinspaketRequest request, CancellationToken ct = default);

    /// <summary>Der Stand für die Verwaltung des Vereins; wer ihn nicht verwaltet, bekommt "nicht gefunden".</summary>
    Task<Result<VereinspaketKurzDto>> GetFuerVerwaltungAsync(Guid userId, Guid clubId, CancellationToken ct = default);

    /// <summary>Zentrale Abfrage für später - noch nirgends zum Sperren benutzt.</summary>
    Task<bool> HatVereinspaketAsync(Guid clubId, CancellationToken ct = default);
}
