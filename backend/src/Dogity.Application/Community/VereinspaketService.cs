using Dogity.Application.Abstractions;
using Dogity.Application.Common;
using Dogity.Domain.Community;
using Microsoft.EntityFrameworkCore;

namespace Dogity.Application.Community;

public class VereinspaketService(IApplicationDbContext db, TimeProvider time) : IVereinspaketService
{
    public async Task<Result<IReadOnlyList<VereinspaketDto>>> GetAllAsync(CancellationToken ct = default)
    {
        var heute = Vereinszeit.Tag(time.GetUtcNow());
        var vereine = await db.Clubs
            .Where(c => c.GuestUntil == null)
            .OrderBy(c => c.Name)
            .AsNoTracking()
            .ToListAsync(ct);
        return Result<IReadOnlyList<VereinspaketDto>>.Success(vereine.Select(c => ZuDto(c, heute)).ToList());
    }

    public async Task<Result<VereinspaketDto>> SetAsync(Guid clubId, SetVereinspaketRequest request, CancellationToken ct = default)
    {
        var verein = await db.Clubs.FirstOrDefaultAsync(c => c.Id == clubId && c.GuestUntil == null, ct);
        if (verein is null) return Result<VereinspaketDto>.NotFound("Verein nicht gefunden.");

        var fehler = Textlaengen.ZuLang(request.Rechnungsname, Textlaengen.PaketRechnungsname, "Der Rechnungsname")
            ?? Textlaengen.ZuLang(request.Rechnungsanschrift, Textlaengen.PaketRechnungsanschrift, "Die Anschrift")
            ?? Textlaengen.ZuLang(request.RechnungsEmail, Textlaengen.PaketRechnungsEmail, "Die E-Mail-Adresse")
            ?? Textlaengen.ZuLang(request.Notiz, Textlaengen.PaketNotiz, "Die Notiz");
        if (fehler is not null) return Result<VereinspaketDto>.Failure(fehler);

        var email = Texte.NullIfBlank(request.RechnungsEmail);
        if (email is not null && !email.Contains('@')) return Result<VereinspaketDto>.Failure("Die E-Mail-Adresse ist ungültig.");

        verein.PaketTestBis = request.TestBis;
        verein.PaketBezahltBis = request.BezahltBis;
        verein.PaketRechnungsname = Texte.NullIfBlank(request.Rechnungsname);
        verein.PaketRechnungsanschrift = Texte.NullIfBlank(request.Rechnungsanschrift);
        verein.PaketRechnungsEmail = email;
        verein.PaketNotiz = Texte.NullIfBlank(request.Notiz);
        await db.SaveChangesAsync(ct);

        return Result<VereinspaketDto>.Success(ZuDto(verein, Vereinszeit.Tag(time.GetUtcNow())));
    }

    public async Task<Result<VereinspaketKurzDto>> GetFuerVerwaltungAsync(Guid userId, Guid clubId, CancellationToken ct = default)
    {
        if (!await db.CanManageClubAsync(userId, clubId, ct))
            return Result<VereinspaketKurzDto>.NotFound("Verein nicht gefunden.");

        var verein = await db.Clubs.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clubId, ct);
        if (verein is null) return Result<VereinspaketKurzDto>.NotFound("Verein nicht gefunden.");

        var (status, giltBis) = Vereinspaket.Berechne(verein.PaketTestBis, verein.PaketBezahltBis, Vereinszeit.Tag(time.GetUtcNow()));
        return Result<VereinspaketKurzDto>.Success(new VereinspaketKurzDto(status, giltBis));
    }

    public async Task<bool> HatVereinspaketAsync(Guid clubId, CancellationToken ct = default)
    {
        var verein = await db.Clubs.AsNoTracking().FirstOrDefaultAsync(c => c.Id == clubId, ct);
        if (verein is null) return false;
        var (status, _) = Vereinspaket.Berechne(verein.PaketTestBis, verein.PaketBezahltBis, Vereinszeit.Tag(time.GetUtcNow()));
        return status is PaketStatus.Test or PaketStatus.Bezahlt;
    }

    private static VereinspaketDto ZuDto(Club c, DateOnly heute)
    {
        var (status, giltBis) = Vereinspaket.Berechne(c.PaketTestBis, c.PaketBezahltBis, heute);
        return new VereinspaketDto(c.Id, c.Name, status, giltBis, c.PaketTestBis, c.PaketBezahltBis,
            c.PaketRechnungsname, c.PaketRechnungsanschrift, c.PaketRechnungsEmail, c.PaketNotiz);
    }
}
