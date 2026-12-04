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
    /// <summary>
    /// Alle Personen des Vereins mit Konto (auch ohne Stammdaten) und alle Personen ohne Konto, nach Nachname und Vorname.
    /// <paramref name="year"/>: das Jahr für den Beitragsstatus (leer = das laufende, 2000 bis laufendes Jahr + 1).
    /// </summary>
    Task<Result<IReadOnlyList<ClubMemberListItemDto>>> GetListAsync(Guid userId, Guid clubId, int? year = null, CancellationToken ct = default);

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

    /// <summary>Vermerkt den Beitrag des Jahres als bezahlt (nicht bei Angehörigen: dort zählt das Hauptmitglied). Antwort: die Zeile für dieses Jahr.</summary>
    Task<Result<ClubMemberListItemDto>> SetFeePaidAsync(Guid userId, Guid clubId, Guid recordId, int year, CancellationToken ct = default);

    /// <summary>Wie <see cref="SetFeePaidAsync"/> für ein Konto-Mitglied; legt den Datensatz bei Bedarf an.</summary>
    Task<Result<ClubMemberListItemDto>> SetAccountFeePaidAsync(Guid userId, Guid clubId, Guid accountUserId, int year, CancellationToken ct = default);

    /// <summary>Nimmt den Vermerk "bezahlt" zurück (auch ohne vorhandenen Vermerk in Ordnung).</summary>
    Task<Result<ClubMemberListItemDto>> RemoveFeeAsync(Guid userId, Guid clubId, Guid recordId, int year, CancellationToken ct = default);

    /// <summary>Übernimmt Zeilen einer CSV-Datei (höchstens <see cref="ClubMemberRecordService.MaxImportZeilen"/>); mit <c>DryRun</c> wird nur ausgewertet.</summary>
    Task<Result<ImportClubMembersResultDto>> ImportAsync(Guid userId, Guid clubId, ImportClubMembersRequest request, CancellationToken ct = default);
}
