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
/// Keine E-Mail-Adressen: Auch der Vorstand liest mit. Teil B: Notiz der Verwaltung, "Beitrag bezahlt" je Jahr
/// (<see cref="ClubMemberFee"/>, nur der Haken) und der Import von CSV-Zeilen.
/// </summary>
public class ClubMemberRecordService(IApplicationDbContext db, IUserLookupService userLookup, TimeProvider timeProvider) : IClubMemberRecordService
{
    // ---------- Lesen ----------

    public async Task<Result<IReadOnlyList<ClubMemberListItemDto>>> GetListAsync(Guid userId, Guid clubId, int? year = null, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct) && !await db.CanViewClubOverviewAsync(userId, clubId, ct))
            return Result<IReadOnlyList<ClubMemberListItemDto>>.NotFound("Verein nicht gefunden.");
        var jahr = year ?? LaufendesJahr;
        var jahrFehler = PruefeJahr(jahr);
        if (jahrFehler is not null) return Result<IReadOnlyList<ClubMemberListItemDto>>.Failure(jahrFehler);
        return Result<IReadOnlyList<ClubMemberListItemDto>>.Success(await BaueListeAsync(clubId, jahr, ct));
    }

    private int LaufendesJahr => Vereinszeit.Tag(timeProvider.GetUtcNow()).Year;

    /// <summary>Beiträge gibt es von 2000 bis zum nächsten Jahr (im Dezember wird schon für das folgende Jahr abgerechnet).</summary>
    private string? PruefeJahr(int jahr)
    {
        var bis = LaufendesJahr + 1;
        return jahr < 2000 || jahr > bis ? $"Das Jahr muss zwischen 2000 und {bis} liegen." : null;
    }

    /// <summary>
    /// Der Beitragsstatus: nicht aktiv (Eintritt nach dem 31.12. oder Austritt vor dem 1.1. des Jahres; ohne Daten gilt aktiv),
    /// über das Hauptmitglied (Angehörige), sonst bezahlt oder offen.
    /// </summary>
    private static string Beitragsstatus(ClubMemberRecord? satz, int jahr, bool bezahlt) =>
        satz?.JoinedOn is { } ein && ein.Year > jahr || satz?.LeftOn is { } aus && aus.Year < jahr ? ClubFeeStatus.NotActive
        : satz?.FamilyHeadId is not null ? ClubFeeStatus.ViaFamily
        : bezahlt ? ClubFeeStatus.Paid
        : ClubFeeStatus.Open;

    private async Task<IReadOnlyList<ClubMemberListItemDto>> BaueListeAsync(Guid clubId, int jahr, CancellationToken ct)
    {
        var heute = Vereinszeit.Tag(timeProvider.GetUtcNow());
        var bezahlt = (await db.ClubMemberFees.Where(f => f.Year == jahr && f.Record!.ClubId == clubId).Select(f => f.RecordId).ToListAsync(ct)).ToHashSet();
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
                    satz?.LeftOn is { } weg && weg < heute,
                    satz?.Note,
                    Beitragsstatus(satz, jahr, satz is not null && bezahlt.Contains(satz.Id)));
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
        var vorhanden = await db.ClubMemberRecords.FirstOrDefaultAsync(r => r.ClubId == clubId && r.UserId == request.UserId, ct);
        if (vorhanden is not null && !await ErsetzeLeerenAsync(vorhanden, satz, ct))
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

    /// <summary>
    /// Ein Datensatz ohne Nummer, Daten, Notiz und Familie (etwa nur für einen Beitragshaken angelegt) weicht dem
    /// zugeordneten; seine Beitragsjahre ziehen um (ein Jahr, das beide haben, ist ohnehin bezahlt). Speichert nicht selbst.
    /// </summary>
    private async Task<bool> ErsetzeLeerenAsync(ClubMemberRecord leer, ClubMemberRecord ziel, CancellationToken ct)
    {
        if (leer.MemberNumber is not null || leer.JoinedOn is not null || leer.LeftOn is not null || leer.Note is not null
            || leer.FamilyHeadId is not null || await db.ClubMemberRecords.AnyAsync(r => r.FamilyHeadId == leer.Id, ct))
            return false;

        var jahre = await db.ClubMemberFees.Where(f => f.RecordId == ziel.Id).Select(f => f.Year).ToListAsync(ct);
        foreach (var beitrag in await db.ClubMemberFees.Where(f => f.RecordId == leer.Id).ToListAsync(ct))
        {
            if (jahre.Contains(beitrag.Year)) db.ClubMemberFees.Remove(beitrag);
            else beitrag.RecordId = ziel.Id;
        }
        db.ClubMemberRecords.Remove(leer);
        return true;
    }

    // ---------- Beitrag ----------

    public async Task<Result<ClubMemberListItemDto>> SetFeePaidAsync(Guid userId, Guid clubId, Guid recordId, int year, CancellationToken ct = default)
    {
        var satz = await LadeAsync(userId, clubId, recordId, ct);
        return satz is null ? Result<ClubMemberListItemDto>.NotFound("Person nicht gefunden.") : await BeitragAsync(userId, satz, year, bezahlt: true, ct);
    }

    public async Task<Result<ClubMemberListItemDto>> RemoveFeeAsync(Guid userId, Guid clubId, Guid recordId, int year, CancellationToken ct = default)
    {
        var satz = await LadeAsync(userId, clubId, recordId, ct);
        return satz is null ? Result<ClubMemberListItemDto>.NotFound("Person nicht gefunden.") : await BeitragAsync(userId, satz, year, bezahlt: false, ct);
    }

    public async Task<Result<ClubMemberListItemDto>> SetAccountFeePaidAsync(Guid userId, Guid clubId, Guid accountUserId, int year, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct) || !await db.GehoertZumVereinAsync(accountUserId, clubId, ct))
            return Result<ClubMemberListItemDto>.NotFound("Mitglied nicht gefunden.");
        var jahrFehler = PruefeJahr(year);
        if (jahrFehler is not null) return Result<ClubMemberListItemDto>.Failure(jahrFehler);

        var satz = await db.ClubMemberRecords.FirstOrDefaultAsync(r => r.ClubId == clubId && r.UserId == accountUserId, ct);
        if (satz is null)
        {
            satz = new ClubMemberRecord { ClubId = clubId, UserId = accountUserId, CreatedByUserId = userId };
            db.ClubMemberRecords.Add(satz);
        }
        return await BeitragAsync(userId, satz, year, bezahlt: true, ct);
    }

    /// <summary>Setzt oder nimmt zurück; "bezahlt" gibt es nur beim Hauptmitglied bzw. bei Einzelpersonen. Der Satz darf neu sein (noch nicht gespeichert).</summary>
    private async Task<Result<ClubMemberListItemDto>> BeitragAsync(Guid userId, ClubMemberRecord satz, int jahr, bool bezahlt, CancellationToken ct)
    {
        var jahrFehler = PruefeJahr(jahr);
        if (jahrFehler is not null) return Result<ClubMemberListItemDto>.Failure(jahrFehler);
        if (bezahlt && satz.FamilyHeadId is not null)
            return Result<ClubMemberListItemDto>.Failure("Bei Angehörigen wird der Beitrag beim Hauptmitglied vermerkt.");

        var zeile = await db.ClubMemberFees.FirstOrDefaultAsync(f => f.RecordId == satz.Id && f.Year == jahr, ct);
        if (bezahlt && zeile is null)
            db.ClubMemberFees.Add(new ClubMemberFee { RecordId = satz.Id, Year = jahr, PaidAt = timeProvider.GetUtcNow(), MarkedByUserId = userId });
        else if (!bezahlt && zeile is not null)
            db.ClubMemberFees.Remove(zeile);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex) when (IstEindeutigerIndexVerletzt(ex))
        {
            return Result<ClubMemberListItemDto>.Failure("Das hat sich mit einer anderen Änderung überschnitten. Bitte versuche es noch einmal.");
        }
        return await ErgebnisAsync(satz.ClubId, i => i.RecordId == satz.Id, ct, jahr);
    }

    // ---------- Import ----------

    public const int MaxImportZeilen = 2000;

    /// <summary>
    /// Eine Person beim Abgleich: ein vorhandener Datensatz, ein Konto ohne Datensatz oder eine im Lauf neu angelegte
    /// Person. Gearbeitet wird auf dieser Kopie, damit die Vorschau (<c>DryRun</c>) dasselbe ergibt wie das Übernehmen und
    /// Zeilen derselben Datei einander sehen (doppelte Nummer, zweimal derselbe Name) - gespeichert wird erst am Ende.
    /// </summary>
    private sealed class Person
    {
        public ClubMemberRecord? Satz;
        public Guid? Konto;
        public bool Angelegt;
        public bool Geaendert;
        /// <summary>Von einer früheren Zeile der Datei schon gemeint: Eine zweite Zeile mit derselben Nummer ist ein Fehler, über den Namen wird sie eine eigene Person.</summary>
        public bool Beruehrt;
        public string Vorname = "";
        public string Nachname = "";
        public string? Nummer;
        public DateOnly? Eintritt;
        public DateOnly? Austritt;

        public bool HatDatensatz => Satz is not null || Angelegt;
        public bool HatName(string vorname, string nachname) =>
            string.Equals(Vorname.Trim(), vorname, StringComparison.OrdinalIgnoreCase) && string.Equals(Nachname.Trim(), nachname, StringComparison.OrdinalIgnoreCase);
    }

    public async Task<Result<ImportClubMembersResultDto>> ImportAsync(Guid userId, Guid clubId, ImportClubMembersRequest request, CancellationToken ct = default)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct))
            return Result<ImportClubMembersResultDto>.NotFound("Verein nicht gefunden.");
        var zeilen = request.Rows ?? [];
        if (zeilen.Count == 0) return Result<ImportClubMembersResultDto>.Failure("Die Datei enthält keine Zeilen.");
        if (zeilen.Count > MaxImportZeilen)
        {
            var hoechstens = MaxImportZeilen;
            return Result<ImportClubMembersResultDto>.Failure($"Höchstens {hoechstens} Zeilen auf einmal.");
        }

        var grenze = ClubWorkRetention.Grenze(Vereinszeit.Tag(timeProvider.GetUtcNow()));
        var datensaetze = await db.ClubMemberRecords.Where(r => r.ClubId == clubId).ToListAsync(ct);
        var mitglieder = await db.VereinsPersonenIds(clubId).ToListAsync(ct);
        var konten = await userLookup.FindByIdsAsync(mitglieder, ct);

        var personen = datensaetze
            .Select(r => new Person
            {
                Satz = r, Konto = r.UserId, Vorname = r.FirstName ?? "", Nachname = r.LastName ?? "",
                Nummer = r.MemberNumber, Eintritt = r.JoinedOn, Austritt = r.LeftOn,
            })
            .ToList();
        // Namen der Konten kommen aus dem Konto (nicht aus dem Datensatz) und werden nie gespeichert.
        foreach (var p in personen.Where(p => p.Konto is { } k && konten.ContainsKey(k)))
            (p.Vorname, p.Nachname) = (konten[p.Konto!.Value].FirstName, konten[p.Konto!.Value].LastName);
        personen.AddRange(mitglieder
            .Where(id => konten.ContainsKey(id) && !datensaetze.Any(r => r.UserId == id))
            .Select(id => new Person { Konto = id, Vorname = konten[id].FirstName, Nachname = konten[id].LastName }));

        var ergebnisse = new List<ImportClubMemberRowResult>(zeilen.Count);
        foreach (var zeile in zeilen)
        {
            var (status, meldung) = Abgleichen(zeile, personen, grenze);
            ergebnisse.Add(new ImportClubMemberRowResult(status, meldung));
        }

        if (!request.DryRun)
        {
            foreach (var p in personen.Where(p => p.Geaendert || p.Angelegt))
            {
                var satz = p.Satz;
                if (satz is null)
                {
                    satz = new ClubMemberRecord { ClubId = clubId, UserId = p.Konto, CreatedByUserId = userId };
                    db.ClubMemberRecords.Add(satz);
                }
                else satz.UpdatedAt = timeProvider.GetUtcNow();
                if (p.Konto is null)
                {
                    satz.FirstName = p.Vorname;
                    satz.LastName = p.Nachname;
                }
                satz.MemberNumber = p.Nummer;
                satz.JoinedOn = p.Eintritt;
                satz.LeftOn = p.Austritt;
            }
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (Exception ex) when (IstEindeutigerIndexVerletzt(ex))
            {
                return Result<ImportClubMembersResultDto>.Failure("Das hat sich mit einer anderen Änderung überschnitten. Bitte versuche es noch einmal.");
            }
        }

        int Zahl(string status) => ergebnisse.Count(e => e.Status == status);
        return Result<ImportClubMembersResultDto>.Success(new ImportClubMembersResultDto(
            ergebnisse, Zahl(ClubImportStatus.New), Zahl(ClubImportStatus.Updated), Zahl(ClubImportStatus.Account),
            Zahl(ClubImportStatus.Unchanged), Zahl(ClubImportStatus.Error)));
    }

    /// <summary>
    /// Die Zeile einer Person zuordnen und, wenn sie stimmt, in der Arbeitskopie umsetzen. Reihenfolge: (1) gleiche Nummer,
    /// (2) gleicher Name bei genau einer Person ohne Konto, (3) gleicher Name bei genau einem Konto - mit Datensatz wird
    /// dieser ergänzt, ohne angelegt -, (4) sonst neue Person ohne Konto. Mehrdeutig ist ein Fehler. Leere Zellen lassen
    /// den bisherigen Wert stehen.
    /// </summary>
    private static (string Status, string? Meldung) Abgleichen(ImportClubMemberRow zeile, List<Person> personen, DateOnly grenze)
    {
        static (string, string?) Fehler(string meldung) => (ClubImportStatus.Error, meldung);

        var vorname = zeile.FirstName?.Trim() ?? "";
        var nachname = zeile.LastName?.Trim() ?? "";
        if (vorname.Length == 0) return Fehler("Der Vorname fehlt.");
        if (nachname.Length == 0) return Fehler("Der Nachname fehlt.");
        var zuLang = Textlaengen.ZuLang(vorname, Textlaengen.MitgliedsName, "Der Vorname")
            ?? Textlaengen.ZuLang(nachname, Textlaengen.MitgliedsName, "Der Nachname")
            ?? Textlaengen.ZuLang(zeile.MemberNumber, Textlaengen.Mitgliedsnummer, "Die Mitgliedsnummer");
        if (zuLang is not null) return Fehler(zuLang);
        var nummer = Texte.NullIfBlank(zeile.MemberNumber);

        var ziel = nummer is null ? null : personen.FirstOrDefault(p => p.HatDatensatz && string.Equals(p.Nummer, nummer, StringComparison.OrdinalIgnoreCase));
        if (ziel is { Beruehrt: true }) return Fehler("Diese Mitgliedsnummer kommt in der Datei mehrfach vor.");
        if (ziel is null)
        {
            var ohneKonto = personen.Where(p => !p.Beruehrt && p.Konto is null && p.HatDatensatz && p.HatName(vorname, nachname)).ToList();
            var mitKonto = personen.Where(p => !p.Beruehrt && p.Konto is not null && p.HatName(vorname, nachname)).ToList();
            if (ohneKonto.Count > 1 || ohneKonto.Count == 0 && mitKonto.Count > 1)
                return Fehler("Name mehrfach vorhanden – bitte mit Nummer.");
            ziel = ohneKonto.Count == 1 ? ohneKonto[0] : mitKonto.Count == 1 ? mitKonto[0] : null;
        }

        var neueNummer = nummer ?? ziel?.Nummer;
        var eintritt = zeile.JoinedOn ?? ziel?.Eintritt;
        var austritt = zeile.LeftOn ?? ziel?.Austritt;
        if (neueNummer is not null && personen.Any(p => p != ziel && p.HatDatensatz && string.Equals(p.Nummer, neueNummer, StringComparison.OrdinalIgnoreCase)))
            return Fehler("Diese Mitgliedsnummer ist im Verein schon vergeben.");
        if (eintritt is { } ein && austritt is { } aus && aus < ein)
            return Fehler("Der Austritt darf nicht vor dem Eintritt liegen.");
        if (ziel?.Konto is null && austritt is { } weg && weg < grenze)
        {
            var jahr = grenze.Year;
            return Fehler($"Austritte vor dem Jahr {jahr} werden bei Personen ohne Konto nicht aufbewahrt.");
        }

        if (ziel is null)
        {
            personen.Add(new Person { Angelegt = true, Beruehrt = true, Vorname = vorname, Nachname = nachname, Nummer = neueNummer, Eintritt = eintritt, Austritt = austritt });
            return (ClubImportStatus.New, null);
        }

        ziel.Beruehrt = true;
        var anlegen = !ziel.HatDatensatz;
        // Ein Konto ohne Datensatz bekommt nur dann einen, wenn die Zeile etwas mitbringt.
        if (anlegen && neueNummer is null && eintritt is null && austritt is null) return (ClubImportStatus.Unchanged, null);
        var gleich = !anlegen && ziel.Nummer == neueNummer && ziel.Eintritt == eintritt && ziel.Austritt == austritt
            && (ziel.Konto is not null || (ziel.Vorname == vorname && ziel.Nachname == nachname));
        if (gleich) return (ClubImportStatus.Unchanged, null);

        if (ziel.Konto is null) (ziel.Vorname, ziel.Nachname) = (vorname, nachname);
        (ziel.Nummer, ziel.Eintritt, ziel.Austritt) = (neueNummer, eintritt, austritt);
        if (anlegen) ziel.Angelegt = true;
        else ziel.Geaendert = true;
        return (anlegen ? ClubImportStatus.Account : ClubImportStatus.Updated, null);
    }

    // ---------- Hilfen ----------

    /// <summary>Der Datensatz des Vereins, wenn die Person schreiben darf (Mitgliederverwaltung, Verwaltung) - sonst null.</summary>
    private async Task<ClubMemberRecord?> LadeAsync(Guid userId, Guid clubId, Guid recordId, CancellationToken ct)
    {
        if (!await db.CanManageMembersAsync(userId, clubId, ct)) return null;
        return await db.ClubMemberRecords.FirstOrDefaultAsync(r => r.Id == recordId && r.ClubId == clubId, ct);
    }

    private async Task<Result<ClubMemberListItemDto>> ErgebnisAsync(Guid clubId, Func<ClubMemberListItemDto, bool> gesucht, CancellationToken ct, int? jahr = null)
    {
        var zeile = (await BaueListeAsync(clubId, jahr ?? LaufendesJahr, ct)).FirstOrDefault(gesucht);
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
        var zuLang = Textlaengen.ZuLang(nummer, Textlaengen.Mitgliedsnummer, "Die Mitgliedsnummer")
            ?? Textlaengen.ZuLang(request.Note, Textlaengen.MitgliedsNotiz, "Die Notiz");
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
        satz.Note = Texte.NullIfBlank(request.Note);
    }

    private static bool IstEindeutigerIndexVerletzt(Exception ex)
    {
        for (var e = ex; e is not null; e = e.InnerException)
            if (e is DbException { SqlState: EindeutigerIndexVerletzt })
                return true;
        return false;
    }
}
