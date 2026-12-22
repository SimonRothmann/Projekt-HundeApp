using System.Data.Common;
using Dogity.Application.Abstractions;
using Dogity.Application.Account;
using Dogity.Application.Common;
using Dogity.Application.Notifications;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Community;

public class GroupRegistrationService(IApplicationDbContext db, INotificationService notifications) : IGroupRegistrationService
{
    // Dieselbe Meldung für "gibt es nicht" und "darfst du nicht": dass die
    // Gruppe oder die Anmeldung existiert, geht Fremde nichts an.
    private const string GruppeNichtGefunden = "Gruppe nicht gefunden.";
    private const string AnmeldungNichtGefunden = "Anmeldung nicht gefunden.";

    /// <summary>Wie weit zurück die Tagesauswahl der Anwesenheit Termine anbietet.</summary>
    private const int TageZurueck = 28;
    private const int TageVoraus = 14;

    /// <summary>So weit zurück lässt sich Anwesenheit nachtragen - ein Tippfehler im Jahr soll keine Zeile von 0001 anlegen.</summary>
    private const int MaxNachtragJahre = 2;

    public async Task<Result<GroupRegistrationLinkDto?>> GetLinkAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null) return Result<GroupRegistrationLinkDto?>.NotFound(GruppeNichtGefunden);

        return Result<GroupRegistrationLinkDto?>.Success(
            string.IsNullOrEmpty(group.RegistrationCode) ? null : new GroupRegistrationLinkDto(group.RegistrationCode));
    }

    public async Task<Result<GroupRegistrationLinkDto>> RegenerateLinkAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null) return Result<GroupRegistrationLinkDto>.NotFound(GruppeNichtGefunden);

        // Der Anmeldelink wäre von außen erreichbar - in einem Gast-Verein gibt es keinen.
        if (await db.Clubs.AnyAsync(c => c.Id == group.ClubId && c.GuestUntil != null, ct))
            return Result<GroupRegistrationLinkDto>.Failure(Gastkonto.NichtImDemoModus);

        // Dieselbe Code-Erzeugung wie beim Vereinslink - ein Code ist ein Code.
        group.RegistrationCode = ClubInviteCode.Erzeugen();
        group.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result<GroupRegistrationLinkDto>.Success(new GroupRegistrationLinkDto(group.RegistrationCode));
    }

    public async Task<Result> DisableLinkAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null) return Result.NotFound(GruppeNichtGefunden);

        if (group.RegistrationCode is null) return Result.Success();

        group.RegistrationCode = null;
        group.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<GroupRegistrationDto>>> ListAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null)
            return Result<IReadOnlyList<GroupRegistrationDto>>.NotFound(GruppeNichtGefunden);

        var zeilen = await db.GroupRegistrations
            .Where(r => r.GroupId == groupId)
            .OrderByDescending(r => r.RegisteredAt)
            .ThenByDescending(r => r.CreatedAt)
            .AsNoTracking()
            .ToListAsync(ct);

        var ids = zeilen.Select(r => r.Id).ToList();
        var anwesenheiten = await db.GroupRegistrationAttendances
            .Where(a => ids.Contains(a.RegistrationId))
            .GroupBy(a => a.RegistrationId)
            .Select(g => new { Id = g.Key, Anzahl = g.Count() })
            .ToDictionaryAsync(x => x.Id, x => x.Anzahl, ct);

        var mitKonto = await MitgliederIdsAsync(groupId, ct);
        return Result<IReadOnlyList<GroupRegistrationDto>>.Success(
            zeilen.Select(r => ToDto(r, anwesenheiten.GetValueOrDefault(r.Id), group.MaxAgeWeeks, mitKonto)).ToList());
    }

    public async Task<Result<GroupRegistrationDto>> CreateAsync(Guid callerId, Guid groupId, GroupRegistrationRequest request, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null)
            return Result<GroupRegistrationDto>.NotFound(GruppeNichtGefunden);

        var heute = Vereinszeit.Heute();
        var (eingabe, fehler) = GroupRegistrationRules.Pruefen(
            request.FirstName, request.LastName, request.DogName, request.DogBreed,
            request.DogBirthDate, request.Phone, request.Notes, heute, referenztag: heute);
        if (eingabe is null) return Result<GroupRegistrationDto>.Failure(fehler!);

        var hoechstensJeGruppe = GroupRegistrationRules.MaxProGruppe;
        if (await db.GroupRegistrations.CountAsync(r => r.GroupId == groupId, ct) >= hoechstensJeGruppe)
            return Result<GroupRegistrationDto>.Failure(
                $"Mehr als {hoechstensJeGruppe} Anmeldungen je Gruppe sind nicht möglich. Lösche alte Einträge.");

        var zeile = new GroupRegistration
        {
            GroupId = groupId,
            Source = GroupRegistrationSource.Manual,
            RegisteredAt = DateTimeOffset.UtcNow,
        };
        Uebernehmen(zeile, eingabe);
        db.GroupRegistrations.Add(zeile);
        await db.SaveChangesAsync(ct);
        return Result<GroupRegistrationDto>.Success(ToDto(zeile, 0, group.MaxAgeWeeks, []));
    }

    public async Task<Result<GroupRegistrationDto>> UpdateAsync(Guid callerId, Guid groupId, Guid registrationId, GroupRegistrationRequest request, CancellationToken ct = default)
    {
        var gefunden = await FindeMitGruppeAsync(callerId, groupId, registrationId, ct);
        if (gefunden is not var (zeile, group)) return Result<GroupRegistrationDto>.NotFound(AnmeldungNichtGefunden);

        // Gegen den Tag der Anmeldung geprüft, nicht gegen heute: Sonst ließe
        // sich bei einer Anmeldung von vor zwei Jahren nicht einmal mehr die
        // Telefonnummer berichtigen.
        var (eingabe, fehler) = GroupRegistrationRules.Pruefen(
            request.FirstName, request.LastName, request.DogName, request.DogBreed,
            request.DogBirthDate, request.Phone, request.Notes,
            Vereinszeit.Heute(), referenztag: Vereinszeit.Tag(zeile.RegisteredAt));
        if (eingabe is null) return Result<GroupRegistrationDto>.Failure(fehler!);

        Uebernehmen(zeile, eingabe);
        zeile.UpdatedAt = DateTimeOffset.UtcNow;
        await db.SaveChangesAsync(ct);
        return Result<GroupRegistrationDto>.Success(ToDto(zeile, await ZaehleAnwesenheitAsync(zeile.Id, ct), group.MaxAgeWeeks, await MitgliederIdsAsync(groupId, ct)));
    }

    public async Task<Result> DeleteAsync(Guid callerId, Guid groupId, Guid registrationId, CancellationToken ct = default)
    {
        var zeile = await FindeAsync(callerId, groupId, registrationId, ct);
        if (zeile is null) return Result.NotFound(AnmeldungNichtGefunden);

        await GroupRegistrationErasure.EntfernenAsync(db, db.GroupRegistrations.Where(r => r.Id == registrationId), ct);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<GroupRegistrationDto>> SetPaidAsync(Guid callerId, Guid groupId, Guid registrationId, bool paid, CancellationToken ct = default)
    {
        var gefunden = await FindeMitGruppeAsync(callerId, groupId, registrationId, ct);
        if (gefunden is not var (zeile, group)) return Result<GroupRegistrationDto>.NotFound(AnmeldungNichtGefunden);

        var jetzt = DateTimeOffset.UtcNow;
        // Schon im gewünschten Zustand (zweites Gerät, Doppeltipp): Wer zuerst
        // bezahlt gesetzt hat, bleibt stehen.
        if (paid && zeile.PaidAt is null)
        {
            zeile.PaidAt = jetzt;
            zeile.PaidByUserId = callerId;
            zeile.UpdatedAt = jetzt;
            await db.SaveChangesAsync(ct);
        }
        else if (!paid && zeile.PaidAt is not null)
        {
            zeile.PaidAt = null;
            zeile.PaidByUserId = null;
            zeile.UpdatedAt = jetzt;
            await db.SaveChangesAsync(ct);
        }

        return Result<GroupRegistrationDto>.Success(ToDto(zeile, await ZaehleAnwesenheitAsync(zeile.Id, ct), group.MaxAgeWeeks, await MitgliederIdsAsync(groupId, ct)));
    }

    public async Task<Result<IReadOnlyList<RegistrationTransferTargetDto>>> GetTransferTargetsAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null) return Result<IReadOnlyList<RegistrationTransferTargetDto>>.NotFound(GruppeNichtGefunden);
        if (group.ClubId is null) return Result<IReadOnlyList<RegistrationTransferTargetDto>>.Success([]);

        var ziele = await db.Groups
            .Where(g => g.ClubId == group.ClubId && g.Id != groupId)
            .OrderBy(g => g.Name)
            .Select(g => new RegistrationTransferTargetDto(g.Id, g.Name))
            .AsNoTracking()
            .ToListAsync(ct);
        return Result<IReadOnlyList<RegistrationTransferTargetDto>>.Success(ziele);
    }

    public async Task<Result> TransferAsync(Guid callerId, Guid groupId, Guid registrationId, Guid targetGroupId, CancellationToken ct = default)
    {
        var gefunden = await FindeMitGruppeAsync(callerId, groupId, registrationId, ct);
        if (gefunden is not var (zeile, quelle)) return Result.NotFound(AnmeldungNichtGefunden);

        // Nur Gruppen desselben Vereins: Die Angaben bleiben so im Verein, dem die Person sie anvertraut hat.
        var ziel = quelle.ClubId is null || targetGroupId == groupId
            ? null
            : await db.Groups.FirstOrDefaultAsync(g => g.Id == targetGroupId && g.ClubId == quelle.ClubId, ct);
        if (ziel is null) return Result.NotFound("Zielgruppe nicht gefunden.");

        var hoechstensJeGruppe = GroupRegistrationRules.MaxProGruppe;
        if (await db.GroupRegistrations.CountAsync(r => r.GroupId == ziel.Id, ct) >= hoechstensJeGruppe)
            return Result.Failure($"Mehr als {hoechstensJeGruppe} Anmeldungen je Gruppe sind nicht möglich.");

        // Anwesenheit der alten Gruppe gehört zu deren Terminen; auch weich entfernte Haken weg.
        var haken = await db.GroupRegistrationAttendances.IgnoreQueryFilters()
            .Where(a => a.RegistrationId == registrationId)
            .ToListAsync(ct);
        db.GroupRegistrationAttendances.RemoveRange(haken);

        var jetzt = DateTimeOffset.UtcNow;
        zeile.GroupId = ziel.Id;
        zeile.Source = GroupRegistrationSource.Uebernommen;
        zeile.RegisteredAt = jetzt;
        // Die Kursgebühr gilt je Gruppe.
        zeile.PaidAt = null;
        zeile.PaidByUserId = null;
        zeile.UpdatedAt = jetzt;
        await db.SaveChangesAsync(ct);

        var text = Meldung.Von(
            "Übernommen aus {quelle} in {gruppe}: {hund} ({rasse}).",
            ("quelle", quelle.Name), ("gruppe", ziel.Name), ("hund", zeile.DogName), ("rasse", zeile.DogBreed));
        var empfaenger = await db.GruppenTrainerinnen()
            .Where(p => p.GroupId == ziel.Id && p.UserId != callerId)
            .Select(p => p.UserId)
            .Distinct()
            .ToListAsync(ct);
        foreach (var id in empfaenger)
            await notifications.CreateAsync(id, text, $"/trainer/{ziel.Id}?ansicht=anmeldungen", ct);

        return Result.Success();
    }

    public async Task<Result<IReadOnlyList<AttendanceDayDto>>> GetAttendanceDaysAsync(Guid callerId, Guid groupId, CancellationToken ct = default)
    {
        if (await db.GetManageableGroupAsync(callerId, groupId, ct) is null)
            return Result<IReadOnlyList<AttendanceDayDto>>.NotFound(GruppeNichtGefunden);

        var heute = Vereinszeit.Heute();
        var von = Vereinszeit.TagesBeginn(heute.AddDays(-TageZurueck));
        var bis = Vereinszeit.TagesBeginn(heute.AddDays(TageVoraus + 1));
        var termine = await db.GroupTrainingSessions
            .Where(s => s.GroupId == groupId && s.Status == GroupTrainingSessionStatus.Planned
                && s.StartsAt >= von && s.StartsAt < bis)
            .OrderBy(s => s.StartsAt)
            .Select(s => new { s.Id, s.StartsAt })
            .AsNoTracking()
            .ToListAsync(ct);

        var tage = termine
            .Select(s => new AttendanceDayDto(Vereinszeit.Tag(s.StartsAt), s.Id, s.StartsAt))
            // Mehrere Termine am selben Tag: ein Chip, der früheste.
            .GroupBy(t => t.Date)
            .Select(g => g.First())
            .OrderBy(t => t.Date)
            .ToList();
        return Result<IReadOnlyList<AttendanceDayDto>>.Success(tage);
    }

    public async Task<Result<IReadOnlyList<Guid>>> GetAttendanceAsync(Guid callerId, Guid groupId, DateOnly date, CancellationToken ct = default)
    {
        if (await db.GetManageableGroupAsync(callerId, groupId, ct) is null)
            return Result<IReadOnlyList<Guid>>.NotFound(GruppeNichtGefunden);

        var ids = await db.GroupRegistrationAttendances
            .Where(a => a.Date == date && a.Registration!.GroupId == groupId)
            .Select(a => a.RegistrationId)
            .ToListAsync(ct);
        return Result<IReadOnlyList<Guid>>.Success(ids);
    }

    public async Task<Result> SetAttendanceAsync(Guid callerId, Guid groupId, Guid registrationId, DateOnly date, bool present, CancellationToken ct = default)
    {
        var zeile = await FindeAsync(callerId, groupId, registrationId, ct);
        if (zeile is null) return Result.NotFound(AnmeldungNichtGefunden);

        var heute = Vereinszeit.Heute();
        if (date > heute)
            return Result.Failure("Für einen Tag in der Zukunft lässt sich die Anwesenheit nicht eintragen.");
        if (date < heute.AddYears(-MaxNachtragJahre))
            return Result.Failure("Für diesen Tag lässt sich die Anwesenheit nicht mehr eintragen.");

        var jetzt = DateTimeOffset.UtcNow;
        // Auch entfernte Zeilen ansehen (Soft-Delete + eindeutiger Index), sonst
        // gäbe es beim erneuten Abhaken ein Duplikat bzw. einen 500er.
        var (haken, istAktiv) = await db.GroupRegistrationAttendances
            .FindIncludingRemovedAsync(a => a.RegistrationId == registrationId && a.Date == date, ct);

        if (!present)
        {
            if (haken is null || !istAktiv) return Result.Success();
            haken.DeletedAt = jetzt;
            haken.UpdatedAt = jetzt;
        }
        else if (haken is null)
        {
            var neu = new GroupRegistrationAttendance
            {
                RegistrationId = registrationId,
                Date = date,
                GroupTrainingSessionId = await FindeTerminAsync(groupId, date, ct),
                MarkedByUserId = callerId,
                MarkedAt = jetzt,
            };
            db.GroupRegistrationAttendances.Add(neu);
            zeile.UpdatedAt = jetzt;
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException ex) when (ex.InnerException is DbException { SqlState: EindeutigerIndexVerletzt })
            {
                // Zwei Trainer:innen haken denselben Tag gleichzeitig ab: Die
                // andere Anfrage war schneller. Kein Fehler - es steht schon da.
                db.GroupRegistrationAttendances.Remove(neu);
            }
            return Result.Success();
        }
        else
        {
            haken.DeletedAt = null;
            haken.GroupTrainingSessionId = await FindeTerminAsync(groupId, date, ct);
            haken.MarkedByUserId = callerId;
            haken.MarkedAt = jetzt;
            haken.UpdatedAt = jetzt;
        }

        // Zuletzt Aktives an der Anmeldung festhalten: Daran bemisst sich die
        // Aufbewahrungsfrist (GroupRegistrationRetention).
        zeile.UpdatedAt = jetzt;
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result<ImportRegistrationsResultDto>> ImportAsync(Guid callerId, Guid groupId, ImportRegistrationsRequest request, CancellationToken ct = default)
    {
        if (await db.GetManageableGroupAsync(callerId, groupId, ct) is null)
            return Result<ImportRegistrationsResultDto>.NotFound(GruppeNichtGefunden);

        var zeilen = request.Rows;
        if (zeilen is null || zeilen.Count == 0)
            return Result<ImportRegistrationsResultDto>.Failure("Die Datei enthält keine Zeilen zum Importieren.");
        var hoechstensZeilen = GroupRegistrationRules.MaxImportZeilen;
        if (zeilen.Count > hoechstensZeilen)
            return Result<ImportRegistrationsResultDto>.Failure(
                $"Ein Import nimmt höchstens {hoechstensZeilen} Zeilen auf. Teile die Datei auf.");

        var vorhandene = await db.GroupRegistrations
            .Where(r => r.GroupId == groupId)
            .Select(r => new { r.Phone, r.DogName, r.RegisteredAt })
            .AsNoTracking()
            .ToListAsync(ct);
        var schluessel = vorhandene.Select(v => GroupRegistrationRules.SchluesselVon(v.Phone, v.DogName, v.RegisteredAt)).ToList();
        var hoechstensJeGruppe = GroupRegistrationRules.MaxProGruppe;
        var platz = hoechstensJeGruppe - vorhandene.Count;

        var heute = Vereinszeit.Heute();
        var jetzt = DateTimeOffset.UtcNow;
        var angelegt = 0;
        var uebersprungen = 0;
        var fehler = new List<ImportRegistrationErrorDto>();

        foreach (var z in zeilen)
        {
            // Ein Zeitstempel aus der Zukunft oder ohne Wert wird zum Moment des Imports.
            var angemeldet = z.RegisteredAt is { } t && t <= jetzt ? t : jetzt;

            var (eingabe, meldung) = GroupRegistrationRules.Pruefen(
                z.FirstName, z.LastName, z.DogName, z.DogBreed, z.DogBirthDate, z.Phone, notiz: null,
                heute, referenztag: Vereinszeit.Tag(angemeldet));
            if (eingabe is null)
            {
                fehler.Add(new ImportRegistrationErrorDto(z.Zeile, meldung!));
                continue;
            }

            var neu = GroupRegistrationRules.SchluesselVon(eingabe.Phone, eingabe.DogName, angemeldet);
            // Keine Zeitgrenze wie beim Formular: Eine Liste enthält ohnehin nur
            // Altes, und dieselbe Person soll nicht zweimal erscheinen.
            if (GroupRegistrationRules.IstDoppelt(schluessel, neu, nurSeit: null))
            {
                uebersprungen++;
                continue;
            }

            if (platz <= 0)
            {
                fehler.Add(new ImportRegistrationErrorDto(z.Zeile,
                    $"Mehr als {hoechstensJeGruppe} Anmeldungen je Gruppe sind nicht möglich."));
                continue;
            }

            var zeile = new GroupRegistration
            {
                GroupId = groupId,
                Source = GroupRegistrationSource.Import,
                RegisteredAt = angemeldet,
            };
            Uebernehmen(zeile, eingabe);
            db.GroupRegistrations.Add(zeile);
            schluessel.Add(neu);
            platz--;
            angelegt++;
        }

        if (angelegt > 0) await db.SaveChangesAsync(ct);
        return Result<ImportRegistrationsResultDto>.Success(new ImportRegistrationsResultDto(angelegt, uebersprungen, fehler));
    }

    /// <summary>Die Anmeldung, wenn der/die Aufrufer:in die Gruppe verwalten darf und sie zu ihr gehört - sonst null.</summary>
    private async Task<GroupRegistration?> FindeAsync(Guid callerId, Guid groupId, Guid registrationId, CancellationToken ct)
    {
        if (await db.GetManageableGroupAsync(callerId, groupId, ct) is null) return null;
        return await db.GroupRegistrations.FirstOrDefaultAsync(r => r.Id == registrationId && r.GroupId == groupId, ct);
    }

    /// <summary>Wie <see cref="FindeAsync"/>, dazu die Gruppe (für das Höchstalter in der Antwort).</summary>
    private async Task<(GroupRegistration Zeile, Group Gruppe)?> FindeMitGruppeAsync(Guid callerId, Guid groupId, Guid registrationId, CancellationToken ct)
    {
        var group = await db.GetManageableGroupAsync(callerId, groupId, ct);
        if (group is null) return null;
        var zeile = await db.GroupRegistrations.FirstOrDefaultAsync(r => r.Id == registrationId && r.GroupId == groupId, ct);
        return zeile is null ? null : (zeile, group);
    }

    /// <summary>Der Termin der Gruppe an diesem Tag (Vereinszeit), falls es einen gibt - der früheste, ohne abgesagte.</summary>
    private async Task<Guid?> FindeTerminAsync(Guid groupId, DateOnly date, CancellationToken ct)
    {
        var von = Vereinszeit.TagesBeginn(date);
        var bis = Vereinszeit.TagesBeginn(date.AddDays(1));
        return await db.GroupTrainingSessions
            .Where(s => s.GroupId == groupId && s.Status == GroupTrainingSessionStatus.Planned
                && s.StartsAt >= von && s.StartsAt < bis)
            .OrderBy(s => s.StartsAt)
            .Select(s => (Guid?)s.Id)
            .FirstOrDefaultAsync(ct);
    }

    private Task<int> ZaehleAnwesenheitAsync(Guid registrationId, CancellationToken ct) =>
        db.GroupRegistrationAttendances.CountAsync(a => a.RegistrationId == registrationId, ct);

    private static void Uebernehmen(GroupRegistration zeile, GroupRegistrationInput eingabe)
    {
        zeile.FirstName = eingabe.FirstName;
        zeile.LastName = eingabe.LastName;
        zeile.DogName = eingabe.DogName;
        zeile.DogBreed = eingabe.DogBreed;
        zeile.DogBirthDate = eingabe.DogBirthDate;
        zeile.Phone = eingabe.Phone;
        zeile.Notes = eingabe.Notes;
    }

    private async Task<HashSet<Guid>> MitgliederIdsAsync(Guid groupId, CancellationToken ct) =>
        (await db.GroupMembers.Where(m => m.GroupId == groupId && m.Status == GroupMemberStatus.Active).Select(m => m.UserId).ToListAsync(ct)).ToHashSet();

    // "Hat ein Konto" heißt: das verknüpfte Konto ist in DIESER Gruppe - sonst bietet die Liste die Einladung wieder an.
    private static GroupRegistrationDto ToDto(GroupRegistration r, int anwesenheiten, int? hoechstalterWochen, HashSet<Guid> mitKonto) =>
        new(r.Id, r.FirstName, r.LastName, r.DogName, r.DogBreed, r.DogBirthDate, r.Phone, r.Source,
            r.RegisteredAt, r.PaidAt, r.Notes, anwesenheiten,
            GroupRegistrationRules.WaechstHeraus(r.DogBirthDate, hoechstalterWochen, Vereinszeit.Heute()),
            r.LinkedUserId is { } konto && mitKonto.Contains(konto),
            r.InviteCode is not null && r.InviteExpiresAt > DateTimeOffset.UtcNow ? r.InviteExpiresAt : null);
}
