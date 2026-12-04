namespace Dogity.Application.Community;

/// <summary>
/// Eine Zeile der Vereinsliste (Paket VL8): ein Dogity-Konto mit Mitgliedschaft (auch ohne Stammdaten - dann sind die
/// Felder leer) oder eine Person ohne Konto. Keine E-Mail-Adresse: Auch der Vorstand liest mit.
/// </summary>
/// <param name="RecordId">Leer, solange für das Konto-Mitglied keine Stammdaten angelegt sind.</param>
/// <param name="UserId">Leer bei Personen ohne Konto.</param>
/// <param name="FamilyHeadId">Der Datensatz (<paramref name="RecordId"/>) des Hauptmitglieds, wenn die Person zu dessen Familie gehört.</param>
/// <param name="FamilySize">Bei einem Hauptmitglied: es selbst plus Angehörige; sonst 0.</param>
/// <param name="IsFormer">Der Austritt liegt vor heute (Vereinszeit).</param>
/// <param name="Note">Die Notiz der Verwaltung; die Liste lesen ohnehin nur Mitgliederverwaltung, Verwaltung und Vorstand.</param>
/// <param name="FeeStatus">Der Beitrag im gewählten Jahr: <see cref="ClubFeeStatus"/>.</param>
public record ClubMemberListItemDto(
    Guid? RecordId,
    Guid? UserId,
    string FirstName,
    string LastName,
    string DisplayName,
    bool HasAccount,
    string? MemberNumber,
    DateOnly? JoinedOn,
    DateOnly? LeftOn,
    Guid? FamilyHeadId,
    string? FamilyHeadName,
    int FamilySize,
    bool IsFormer,
    string? Note,
    string FeeStatus);

/// <summary>Die Werte von <see cref="ClubMemberListItemDto.FeeStatus"/> (wie im Frontend).</summary>
public static class ClubFeeStatus
{
    public const string Paid = "paid";
    public const string Open = "open";
    /// <summary>Angehörige: bezahlt wird beim Hauptmitglied.</summary>
    public const string ViaFamily = "viaFamily";
    /// <summary>Eintritt nach dem 31.12. oder Austritt vor dem 1.1. des Jahres.</summary>
    public const string NotActive = "notActive";
}

/// <summary>
/// Die Angaben zu einer Person. Der Name zählt nur bei Personen ohne Konto (dort Pflicht); bei einem Konto kommt er
/// aus dem Konto, und diese Felder werden ignoriert.
/// </summary>
public record SaveClubMemberRecordRequest(
    string? FirstName,
    string? LastName,
    string? MemberNumber,
    DateOnly? JoinedOn,
    DateOnly? LeftOn,
    Guid? FamilyHeadId,
    string? Note = null);

/// <param name="UserId">Das Konto-Mitglied (freigegeben, noch ohne Stammdaten), das die Person ab jetzt ist.</param>
public record LinkClubMemberRecordRequest(Guid UserId);

/// <summary>Eine Zeile der CSV-Datei: der Name bestimmt, wen sie meint; leere Angaben lassen den bisherigen Wert stehen.</summary>
public record ImportClubMemberRow(string? LastName, string? FirstName, string? MemberNumber, DateOnly? JoinedOn, DateOnly? LeftOn);

/// <param name="DryRun">Nur prüfen und auswerten, nichts speichern (Vorschau).</param>
public record ImportClubMembersRequest(IReadOnlyList<ImportClubMemberRow>? Rows, bool DryRun);

/// <param name="Status">Einer der Werte von <see cref="ClubImportStatus"/>.</param>
public record ImportClubMemberRowResult(string Status, string? Message);

public record ImportClubMembersResultDto(
    IReadOnlyList<ImportClubMemberRowResult> Rows,
    int New,
    int Updated,
    int Account,
    int Unchanged,
    int Errors);

public static class ClubImportStatus
{
    public const string New = "new";
    public const string Updated = "updated";
    /// <summary>Stammdaten für ein Mitglied mit Konto angelegt (der Name bleibt im Konto).</summary>
    public const string Account = "account";
    public const string Unchanged = "unchanged";
    public const string Error = "error";
}
