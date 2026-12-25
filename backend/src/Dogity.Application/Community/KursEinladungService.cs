using Dogity.Application.Abstractions;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

public class KursEinladungService(
    IApplicationDbContext db,
    IClubService clubs,
    IUserLookupService userLookup,
    INotificationService notifications) : IKursEinladungService
{
    /// <summary>So lange gilt ein persönlicher Link.</summary>
    public const int GueltigTage = 14;

    // Eine Meldung für jeden Grund, warum ein Code nicht zieht: unbekannt, abgelaufen, schon benutzt,
    // Gruppe gelöscht, falsche Form. Nichts davon geht Fremde etwas an.
    private const string CodeUngueltig = "Dieser Link ist abgelaufen oder wurde schon benutzt.";

    public async Task<Result<KursEinladungDto>> InviteAsync(Guid callerId, Guid registrationId, CancellationToken ct = default)
    {
        var zeile = await db.GroupRegistrations.FirstOrDefaultAsync(r => r.Id == registrationId, ct);
        // Dasselbe Recht wie die übrigen Aktionen an Anmeldungen; sonst "gibt es nicht".
        var gruppe = zeile is null ? null : await db.GetManageableGroupAsync(callerId, zeile.GroupId, ct);
        if (zeile is null || gruppe is null) return Result<KursEinladungDto>.NotFound("Anmeldung nicht gefunden.");

        // Der Link wäre von außen erreichbar - in einem Gast-Verein gibt es keinen.
        if (await db.Clubs.AnyAsync(c => c.Id == gruppe.ClubId && c.GuestUntil != null, ct))
            return Result<KursEinladungDto>.Failure(Gastkonto.NichtImDemoModus);
        // Nur solange das verknüpfte Konto in der jetzigen Gruppe ist - nach dem Übernehmen in eine andere braucht es einen neuen Link.
        if (zeile.LinkedUserId is { } konto
            && await db.GroupMembers.AnyAsync(m => m.GroupId == zeile.GroupId && m.UserId == konto && m.Status == GroupMemberStatus.Active, ct))
            return Result<KursEinladungDto>.Failure("Diese Anmeldung gehört schon zu einem Konto.");

        // Ein neuer Code ersetzt den alten.
        var gueltigBis = DateTimeOffset.UtcNow.AddDays(GueltigTage);
        zeile.InviteCode = ClubInviteCode.Erzeugen();
        zeile.InviteExpiresAt = gueltigBis;
        zeile.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result<KursEinladungDto>.Success(new KursEinladungDto($"/kurs/{zeile.InviteCode}", gueltigBis));
    }

    public async Task<Result<KursEinladungVorschauDto>> GetPreviewAsync(string code, CancellationToken ct = default)
    {
        var treffer = await FindeAsync(code, ct);
        return treffer is not var (zeile, gruppe, verein)
            ? Result<KursEinladungVorschauDto>.NotFound(CodeUngueltig)
            : Result<KursEinladungVorschauDto>.Success(new KursEinladungVorschauDto(verein?.Name, gruppe.Name, zeile.DogName));
    }

    public async Task<Result<AcceptKursEinladungResultDto>> AcceptAsync(Guid userId, string code, bool joinClub, CancellationToken ct = default)
    {
        var treffer = await FindeAsync(code, ct);
        if (treffer is not var (zeile, gruppe, verein)) return Result<AcceptKursEinladungResultDto>.NotFound(CodeUngueltig);

        // Gast und echter Verein (oder umgekehrt): wie "gibt es nicht".
        if ((verein?.GuestUntil is not null) != await userLookup.IsGuestAsync(userId, ct))
            return Result<AcceptKursEinladungResultDto>.NotFound(CodeUngueltig);

        // Eine verknüpfte Anmeldung bleibt bei ihrem Konto.
        if (zeile.LinkedUserId is { } verknuepft && verknuepft != userId)
            return Result<AcceptKursEinladungResultDto>.NotFound(CodeUngueltig);

        var jetzt = DateTimeOffset.UtcNow;
        // Auch entfernte Zeilen ansehen (Soft-Delete + eindeutiger Index): Wer früher in der Gruppe war, bekäme sonst einen 500er.
        var (mitglied, istAktuell) = await db.GroupMembers.FindIncludingRemovedAsync(m => m.GroupId == gruppe.Id && m.UserId == userId, ct);
        if (mitglied is null)
            db.GroupMembers.Add(new GroupMember { GroupId = gruppe.Id, UserId = userId, Status = GroupMemberStatus.Active, JoinedAt = jetzt });
        else if (!istAktuell || mitglied.Status != GroupMemberStatus.Active)
        {
            // Frühere Mitgliedschaft, offene Anfrage oder Einladung: Die Person sagt mit dem Link selbst zu, die Trainer:in hat ihn erzeugt.
            mitglied.DeletedAt = null;
            mitglied.Status = GroupMemberStatus.Active;
            mitglied.JoinedAt = jetzt;
            mitglied.InvitedEmail = null;
        }

        zeile.LinkedUserId = userId;
        zeile.InviteCode = null;
        zeile.InviteExpiresAt = null;
        zeile.UpdatedAt = jetzt;
        await db.SaveChangesAsync(ct);

        // Wer schon zum Verein gehört oder schon angefragt hat, bekommt keine zweite Anfrage.
        if (joinClub && verein is not null
            && !await db.GehoertZumVereinAsync(userId, verein.Id, ct)
            && !await db.ClubMemberships.AnyAsync(m => m.ClubId == verein.Id && m.UserId == userId && m.Status == ClubMembershipStatus.Pending, ct))
            await clubs.RequestJoinAsync(userId, verein.Id, ClubMembershipSource.Directory, ct);

        await HinweisAsync(gruppe, userId, ct);

        var name = zeile.DogName.ToLower();
        var hatHund = await db.DogOwners.AnyAsync(o => o.UserId == userId && o.Dog!.ArchivedAt == null && o.Dog.Name.ToLower() == name, ct);
        return Result<AcceptKursEinladungResultDto>.Success(new AcceptKursEinladungResultDto(
            gruppe.Id, gruppe.Name, verein?.Name, new KursHundDto(zeile.DogName, zeile.DogBreed, zeile.DogBirthDate), hatHund));
    }

    /// <summary>Leitung und Mit-Betreuung erfahren, wer die Einladung angenommen hat.</summary>
    private async Task HinweisAsync(Group gruppe, Guid userId, CancellationToken ct)
    {
        var info = (await userLookup.FindByIdsAsync([userId], ct)).GetValueOrDefault(userId);
        var name = info is null ? "" : $"{info.FirstName} {info.LastName}".Trim();
        var meldung = name.Length == 0
            ? Meldung.Von("Jemand hat die Einladung angenommen und ist jetzt in der Gruppe \"{gruppe}\".", ("gruppe", gruppe.Name))
            : Meldung.Von("{name} hat die Einladung angenommen und ist jetzt in der Gruppe \"{gruppe}\".", ("name", name), ("gruppe", gruppe.Name));
        var empfaenger = (await db.GroupTrainers.Where(t => t.GroupId == gruppe.Id).Select(t => t.UserId).ToListAsync(ct))
            .Append(gruppe.TrainerId)
            .Where(id => id != userId)
            .Distinct();
        foreach (var id in empfaenger)
            await notifications.CreateAsync(id, meldung, $"/trainer/{gruppe.Id}?ansicht=anmeldungen", ct);
    }

    /// <summary>Die offene Einladung zum Code samt Gruppe und Verein - oder null (unbekannt, abgelaufen, benutzt, Gruppe weg).</summary>
    private async Task<(GroupRegistration Zeile, Group Gruppe, Club? Verein)?> FindeAsync(string code, CancellationToken ct)
    {
        // Vor der Abfrage: Was nie ein Code war, braucht keinen Datenbankzugriff.
        if (!ClubInviteCode.IstGueltigeForm(code)) return null;
        var jetzt = DateTimeOffset.UtcNow;
        var zeile = await db.GroupRegistrations.FirstOrDefaultAsync(
            r => r.InviteCode == code && r.InviteExpiresAt > jetzt, ct);
        if (zeile is null) return null;
        var gruppe = await db.Groups.FirstOrDefaultAsync(g => g.Id == zeile.GroupId, ct);
        if (gruppe is null) return null;
        var verein = gruppe.ClubId is { } id ? await db.Clubs.FirstOrDefaultAsync(c => c.Id == id, ct) : null;
        return (zeile, gruppe, verein);
    }
}
