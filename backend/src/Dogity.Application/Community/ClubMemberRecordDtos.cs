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
    bool IsFormer);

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
    Guid? FamilyHeadId);

/// <param name="UserId">Das Konto-Mitglied (freigegeben, noch ohne Stammdaten), das die Person ab jetzt ist.</param>
public record LinkClubMemberRecordRequest(Guid UserId);
