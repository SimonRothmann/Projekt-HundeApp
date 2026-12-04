using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>
/// Die Vereinsliste mit Stammdaten (Paket VL8, Vorschau Vereinsleben): Konten und Personen ohne Konto in einer Liste.
/// Lesen darf die Mitgliederverwaltung, die Verwaltung und der Vorstand, schreiben die Mitgliederverwaltung und die
/// Verwaltung (<see cref="Domain.Community.ClubRollen.Mitglieder"/>). Fehlt das Recht oder gehört der Verein
/// jemand anderem, ist das Ergebnis "nicht gefunden".
/// </summary>
public interface IClubMemberRecordService
{
    /// <summary>Alle freigegebenen Mitglieder mit Konto (auch ohne Stammdaten) und alle Personen ohne Konto, nach Nachname und Vorname.</summary>
    Task<Result<IReadOnlyList<ClubMemberListItemDto>>> GetListAsync(Guid userId, Guid clubId, CancellationToken ct = default);

    /// <summary>Legt eine Person ohne Konto an. Namensgleiche sind erlaubt; die Oberfläche weist vorher darauf hin.</summary>
    Task<Result<ClubMemberListItemDto>> CreateAsync(Guid userId, Guid clubId, SaveClubMemberRecordRequest request, CancellationToken ct = default);

    /// <summary>Ändert die Angaben eines Datensatzes; den Namen nur bei einer Person ohne Konto.</summary>
    Task<Result<ClubMemberListItemDto>> UpdateRecordAsync(Guid userId, Guid clubId, Guid recordId, SaveClubMemberRecordRequest request, CancellationToken ct = default);

    /// <summary>Setzt die Stammdaten eines Konto-Mitglieds und legt den Datensatz bei Bedarf an (nur für freigegebene Mitglieder).</summary>
    Task<Result<ClubMemberListItemDto>> SetAccountAsync(Guid userId, Guid clubId, Guid accountUserId, SaveClubMemberRecordRequest request, CancellationToken ct = default);

    /// <summary>Löscht eine Person ohne Konto endgültig; Mitglieder mit Konto verlassen den Verein über die vorhandenen Wege.</summary>
    Task<Result> DeleteRecordAsync(Guid userId, Guid clubId, Guid recordId, CancellationToken ct = default);

    /// <summary>"Nutzt jetzt Dogity": ordnet den Datensatz einer Person ohne Konto einem freigegebenen Mitglied ohne eigenen Datensatz zu; der Name wird geleert.</summary>
    Task<Result> LinkAsync(Guid userId, Guid clubId, Guid recordId, LinkClubMemberRecordRequest request, CancellationToken ct = default);
}
