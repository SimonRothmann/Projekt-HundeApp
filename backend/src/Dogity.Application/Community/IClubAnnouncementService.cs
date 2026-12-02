using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>Mitteilungen an den Verein oder eine Gruppe (siehe <see cref="ClubAnnouncementService"/>).</summary>
public interface IClubAnnouncementService
{
    /// <summary>Die für die Person sichtbaren Mitteilungen der letzten 365 Tage, neueste zuerst. Nur für Personen des Vereins, sonst 404.</summary>
    Task<Result<IReadOnlyList<ClubAnnouncementDto>>> GetAsync(Guid userId, Guid clubId, CancellationToken ct = default);

    Task<Result<AnnouncementTargetsDto>> GetTargetsAsync(Guid userId, Guid clubId, CancellationToken ct = default);

    /// <summary>Anlegen und allen Lesenden (außer der schreibenden Person) Bescheid sagen. Der Seeder legt ohne Hinweise an.</summary>
    Task<Result<ClubAnnouncementDto>> CreateAsync(Guid userId, Guid clubId, SaveClubAnnouncementRequest request, CancellationToken ct = default, bool hinweise = true);

    /// <summary>Löschen: die Verfasser:in oder die Verwaltung des Vereins. Bearbeiten gibt es bewusst nicht.</summary>
    Task<Result> DeleteAsync(Guid userId, Guid clubId, Guid id, CancellationToken ct = default);
}
