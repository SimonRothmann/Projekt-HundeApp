using System.Data.Common;
using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;
using static Dogity.Application.Common.SqlStates;

namespace Dogity.Application.Community;

/// <summary>
/// Die Vereinsliste mit Stammdaten (Paket VL8): Name (nur ohne Konto), Mitgliedsnummer, Eintritt, Austritt und
/// Familie. Die Liste führt Konten mit Mitgliedschaft und Personen ohne Konto zusammen; ein Datensatz hängt am
/// Konto oder trägt selbst den Namen. Das Ende der Dogity-Mitgliedschaft löscht den Datensatz (siehe
/// <see cref="ClubMemberRecordCleanup"/>) - die Verwaltung kann die Person dann als "ohne Konto" neu anlegen.
/// Keine E-Mail-Adressen: Auch der Vorstand liest mit.
/// </summary>
public class ClubMemberRecordService(IApplicationDbContext db, IUserLookupService userLookup, TimeProvider timeProvider) : IClubMemberRecordService
{
    // ---------- Lesen ----------

    public async Task<Result<IReadOnlyList<ClubMemberListItemDto>>> GetListAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct) && !await db.CanViewClubOverviewAsync(userId, clubId, ct))
            return Result<IReadOnlyList<ClubMemberListItemDto>>.NotFound("Verein nicht gefunden.");
        return Result<IReadOnlyList<ClubMemberListItemDto>>.Success(await BaueListeAsync(clubId, ct));
    }

    private async Task<IReadOnlyList<ClubMemberListItemDto>> BaueListeAsync(Guid clubId, CancellationToken ct)
    {
        var heute = Vereinszeit.Tag(timeProvider.GetUtcNow());
        var datensaetze = await db.ClubMemberRecords.Where(r => r.ClubId == clubId).AsNoTracking().ToListAsync(ct);
        var jeKonto = datensaetze.Where(r => r.UserId is not null).ToDictionary(r => r.UserId!.Value);
        // Wer zum Verein gehört (auch nur mit Rolle, etwa die Gründer:in) - dieselbe Definition wie bei den übrigen Vereinsfunktionen.
        var mitglieder = await db.VereinsPersonenIds(clubId).ToListAsync(ct);
        var konten = await userLookup.FindByIdsAsync(mitglieder, ct);

        // Wen es als Konto nicht mehr gibt, steht nicht in der Liste; die tägliche Bereinigung räumt ihn ab.
        var zeilen = mitglieder
            .Where(konten.ContainsKey)
            .Select(id => new Zeile(id, jeKonto.GetValueOrDefault(id), konten[id].FirstName, konten[id].LastName))
            .Concat(datensaetze
                .Where(r => r.UserId is null)
                .Select(r => new Zeile(null, r, r.FirstName ?? "", r.LastName ?? "")))
            .ToList();

        static string Anzeige(string vorname, string nachname) => $"{vorname} {nachname}".Trim();
        var namen = zeilen.Where(z => z.Satz is not null).ToDictionary(z => z.Satz!.Id, z => Anzeige(z.Vorname, z.Nachname));
        var angehoerige = zeilen.Where(z => z.Satz?.FamilyHeadId is not null).GroupBy(z => z.Satz!.FamilyHeadId!.Value).ToDictionary(g => g.Key, g => g.Count());

        return zeilen
            .Select(z =>
            {
                var satz = z.Satz;
                var kopf = satz?.FamilyHeadId;
                var groesse = satz is not null && angehoerige.TryGetValue(satz.Id, out var n) ? n + 1 : 0;
                return new ClubMemberListItemDto(
                    satz?.Id,
                    z.Konto,
                    z.Vorname,
                    z.Nachname,
                    Anzeige(z.Vorname, z.Nachname),
                    z.Konto is not null,
                    satz?.MemberNumber,
                    satz?.JoinedOn,
                    satz?.LeftOn,
                    kopf,
                    kopf is { } k && namen.TryGetValue(k, out var kopfName) ? kopfName : null,
                    groesse,
                    satz?.LeftOn is { } weg && weg < heute);
            })
            // Ohne Nachnamen (ein Konto ohne Angabe) zählt der Vorname.
            .OrderBy(i => i.LastName.Length > 0 ? i.LastName : i.FirstName, StringComparer.CurrentCultureIgnoreCase)
            .ThenBy(i => i.LastName.Length > 0 ? i.FirstName : "", StringComparer.CurrentCultureIgnoreCase)
            .ToList();
    }

    /// <summary>Eine Person der Liste: das Konto (leer ohne Konto), der Datensatz (leer, solange keine Stammdaten da sind) und der Name.</summary>
    private sealed record Zeile(Guid? Konto, ClubMemberRecord? Satz, string Vorname, string Nachname);

    // ---------- Schreiben ----------

    public async Task<Result<ClubMemberListItemDto>> CreateAsync(Guid userId, Guid clubId, SaveClubMemberRecordRequest request, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct))
            return Result<ClubMemberListItemDto>.NotFound("Verein nicht gefunden.");
        var fehler = await PruefeAsync(clubId, null, request, ohneKonto: true, ct);
        if (fehler is not null) return Result<ClubMemberListItemDto>.Failure(fehler);

        var satz = new ClubMemberRecord { ClubId = clubId, CreatedByUserId = userId };
        Uebernimm(satz, request, ohneKonto: true);
        db.ClubMemberRecords.Add(satz);
        await db.SaveChangesAsync(ct);
        return await ErgebnisAsync(clubId, i => i.RecordId == satz.Id, ct);
    }

    public async Task<Result<ClubMemberListItemDto>> UpdateRecordAsync(Guid userId, Guid clubId, Guid recordId, SaveClubMemberRecordRequest request, CancellationToken ct = default)
    {
        var satz = await LadeAsync(userId, clubId, recordId, ct);
        if (satz is null) return Result<ClubMemberListItemDto>.NotFound("Person nicht gefunden.");
        var ohneKonto = satz.UserId is null;
        var fehler = await PruefeAsync(clubId, satz.Id, request, ohneKonto, ct);
        if (fehler is not null) return Result<ClubMemberListItemDto>.Failure(fehler);

        Uebernimm(satz, request, ohneKonto);
        satz.UpdatedAt = timeProvider.GetUtcNow();
        await db.SaveChangesAsync(ct);
        return await ErgebnisAsync(clubId, i => i.RecordId == satz.Id, ct);
    }

    public async Task<Result<ClubMemberListItemDto>> SetAccountAsync(Guid userId, Guid clubId, Guid accountUserId, SaveClubMemberRecordRequest request, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct))
            return Result<ClubMemberListItemDto>.NotFound("Verein nicht gefunden.");
        if (!await db.GehoertZumVereinAsync(accountUserId, clubId, ct))
            return Result<ClubMemberListItemDto>.NotFound("Mitglied nicht gefunden.");

        var satz = await db.ClubMemberRecords.FirstOrDefaultAsync(r => r.ClubId == clubId && r.UserId == accountUserId, ct);
        var fehler = await PruefeAsync(clubId, satz?.Id, request, ohneKonto: false, ct);
        if (fehler is not null) return Result<ClubMemberListItemDto>.Failure(fehler);

        if (satz is null)
        {
            satz = new ClubMemberRecord { ClubId = clubId, UserId = accountUserId, CreatedByUserId = userId };
            db.ClubMemberRecords.Add(satz);
        }
        else satz.UpdatedAt = timeProvider.GetUtcNow();
        Uebernimm(satz, request, ohneKonto: false);

        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (IstEindeutigerIndexVerletzt(ex))
        {
            // Zwei Anfragen legen gleichzeitig den ersten Datensatz an: Die andere war schneller, ein neuer Versuch ändert deren Zeile.
            return Result<ClubMemberListItemDto>.Failure("Das hat sich mit einer anderen Änderung überschnitten. Bitte versuche es noch einmal.");
        }
        return await ErgebnisAsync(clubId, i => i.RecordId == satz.Id, ct);
    }

    public async Task<Result> DeleteRecordAsync(Guid userId, Guid clubId, Guid recordId, CancellationToken ct = default)
    {
        var satz = await LadeAsync(userId, clubId, recordId, ct);
        if (satz is null) return Result.NotFound("Person nicht gefunden.");
        if (satz.UserId is not null)
            return Result.Failure("Mitglieder mit Dogity-Konto verlassen den Verein über die Mitgliederliste des Vereins; die Stammdaten gehen dann mit.");

        // Endgültig: Es sind Angaben zu einer Person ohne eigenes Konto, die der Verein auf Wunsch entfernen können muss.
        await ClubMemberRecordCleanup.EntfernenAsync(db, [satz], ct);
        await db.SaveChangesAsync(ct);
        return Result.Success();
    }

    public async Task<Result> LinkAsync(Guid userId, Guid clubId, Guid recordId, LinkClubMemberRecordRequest request, CancellationToken ct = default)
    {
        var satz = await LadeAsync(userId, clubId, recordId, ct);
        if (satz is null) return Result.NotFound("Person nicht gefunden.");
        if (satz.UserId is not null) return Result.Failure("Diese Person hat schon ein Dogity-Konto.");
        if (!await db.GehoertZumVereinAsync(request.UserId, clubId, ct))
            return Result.Failure("Diese Person gehört nicht zum Verein.");
        if (await db.ClubMemberRecords.AnyAsync(r => r.ClubId == clubId && r.UserId == request.UserId, ct))
            return Result.Conflict("Für dieses Mitglied gibt es schon Stammdaten. Lösche sie zuerst oder ändere sie dort.");

        satz.UserId = request.UserId;
        satz.FirstName = null;
        satz.LastName = null;
        satz.UpdatedAt = timeProvider.GetUtcNow();
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (IstEindeutigerIndexVerletzt(ex))
        {
            return Result.Conflict("Für dieses Mitglied gibt es schon Stammdaten. Lösche sie zuerst oder ändere sie dort.");
        }
        return Result.Success();
    }

    // ---------- Hilfen ----------

    /// <summary>Der Datensatz des Vereins, wenn die Person schreiben darf (Mitgliederverwaltung, Verwaltung) - sonst null.</summary>
    private async Task<ClubMemberRecord?> LadeAsync(Guid userId, Guid clubId, Guid recordId, CancellationToken ct)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct)) return null;
        return await db.ClubMemberRecords.FirstOrDefaultAsync(r => r.Id == recordId && r.ClubId == clubId, ct);
    }

    private async Task<Result<ClubMemberListItemDto>> ErgebnisAsync(Guid clubId, Func<ClubMemberListItemDto, bool> gesucht, CancellationToken ct)
    {
        var zeile = (await BaueListeAsync(clubId, ct)).FirstOrDefault(gesucht);
        return zeile is null
            ? Result<ClubMemberListItemDto>.NotFound("Person nicht gefunden.")
            : Result<ClubMemberListItemDto>.Success(zeile);
    }

    /// <summary>Die erste Verletzung der Eingaben als Meldung - sonst null. <paramref name="selbst"/>: der Datensatz, der geändert wird.</summary>
    private async Task<string?> PruefeAsync(Guid clubId, Guid? selbst, SaveClubMemberRecordRequest request, bool ohneKonto, CancellationToken ct)
    {
        if (ohneKonto)
        {
            if (string.IsNullOrWhiteSpace(request.FirstName)) return "Bitte einen Vornamen angeben.";
            if (string.IsNullOrWhiteSpace(request.LastName)) return "Bitte einen Nachnamen angeben.";
            var name = Textlaengen.ZuLang(request.FirstName, Textlaengen.MitgliedsName, "Der Vorname")
                ?? Textlaengen.ZuLang(request.LastName, Textlaengen.MitgliedsName, "Der Nachname");
            if (name is not null) return name;
        }

        var nummer = Texte.NullIfBlank(request.MemberNumber);
        var zuLang = Textlaengen.ZuLang(nummer, Textlaengen.Mitgliedsnummer, "Die Mitgliedsnummer");
        if (zuLang is not null) return zuLang;
        if (nummer is not null)
        {
            // Ohne Groß-/Kleinschreibung und Rand-Leerzeichen (gespeichert wird getrimmt).
            var klein = nummer.ToLower();
            if (await db.ClubMemberRecords.AnyAsync(r => r.ClubId == clubId && r.Id != selbst && r.MemberNumber != null && r.MemberNumber.ToLower() == klein, ct))
                return "Diese Mitgliedsnummer ist im Verein schon vergeben.";
        }

        if (request.JoinedOn is { } ein && request.LeftOn is { } aus && aus < ein)
            return "Der Austritt darf nicht vor dem Eintritt liegen.";
        // Ältere Austritte löschte der tägliche Lauf (nur bei Personen ohne Konto) gleich wieder.
        var grenze = ClubWorkRetention.Grenze(Vereinszeit.Tag(timeProvider.GetUtcNow()));
        var jahr = grenze.Year;
        if (ohneKonto && request.LeftOn is { } weg && weg < grenze)
            return $"Austritte vor dem Jahr {jahr} werden bei Personen ohne Konto nicht aufbewahrt.";

        if (request.FamilyHeadId is { } kopfId)
        {
            if (kopfId == selbst) return "Eine Person kann nicht ihr eigenes Hauptmitglied sein.";
            var kopf = await db.ClubMemberRecords.AsNoTracking().FirstOrDefaultAsync(r => r.Id == kopfId && r.ClubId == clubId, ct);
            if (kopf is null) return "Das Hauptmitglied wurde nicht gefunden.";
            // Genau eine Ebene: Wer selbst angehängt ist, kann kein Hauptmitglied sein - und wer Angehörige hat, kann nicht angehängt werden.
            if (kopf.FamilyHeadId is not null) return "Das gewählte Hauptmitglied gehört selbst zu einer Familie.";
            if (selbst is { } id && await db.ClubMemberRecords.AnyAsync(r => r.FamilyHeadId == id, ct))
                return "Diese Person hat selbst Angehörige und kann nicht zu einer anderen Familie gehören.";
        }
        return null;
    }

    private static void Uebernimm(ClubMemberRecord satz, SaveClubMemberRecordRequest request, bool ohneKonto)
    {
        if (ohneKonto)
        {
            satz.FirstName = request.FirstName!.Trim();
            satz.LastName = request.LastName!.Trim();
        }
        satz.MemberNumber = Texte.NullIfBlank(request.MemberNumber);
        satz.JoinedOn = request.JoinedOn;
        satz.LeftOn = request.LeftOn;
        satz.FamilyHeadId = request.FamilyHeadId;
    }

    private static bool IstEindeutigerIndexVerletzt(Exception ex)
    {
        for (var e = ex; e is not null; e = e.InnerException)
            if (e is DbException { SqlState: EindeutigerIndexVerletzt })
                return true;
        return false;
    }
}
