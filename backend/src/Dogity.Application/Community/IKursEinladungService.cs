using Dogity.Application.Common;

namespace Dogity.Application.Community;

/// <summary>
/// Der Weg von der Kursanmeldung (ohne Konto) zum Mitglied der Gruppe: Die Trainer:in erzeugt einen persönlichen,
/// einmaligen Link, die Person nimmt ihn mit ihrem Konto an. Der Code ist ein Geheimnis wie der Vereins-Einladungslink.
/// </summary>
public interface IKursEinladungService
{
    /// <summary>Trainer:in: neuer Code für die Anmeldung (ein alter wird ungültig), 14 Tage gültig. Nicht möglich, wenn schon verknüpft.</summary>
    Task<Result<KursEinladungDto>> InviteAsync(Guid callerId, Guid registrationId, CancellationToken ct = default);

    /// <summary>Öffentlich: Verein, Gruppe, Rufname. Unbekannt, abgelaufen und benutzt sind dieselbe Antwort (404).</summary>
    Task<Result<KursEinladungVorschauDto>> GetPreviewAsync(string code, CancellationToken ct = default);

    /// <summary>Die angemeldete Person wird aktives Mitglied der Gruppe, die Anmeldung dem Konto verknüpft, der Code gelöscht.</summary>
    Task<Result<AcceptKursEinladungResultDto>> AcceptAsync(Guid userId, string code, bool joinClub, CancellationToken ct = default);
}
