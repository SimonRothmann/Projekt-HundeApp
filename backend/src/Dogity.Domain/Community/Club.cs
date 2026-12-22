using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// Ein Verein (siehe DATABASE.md "Multi Tenant Struktur" - ein Verein ist
/// langfristig ein Tenant). MVP-Funktionsumfang: einfache Stammdaten,
/// Mitgliederverwaltung folgt über <see cref="Group"/>.
/// </summary>
public class Club : Entity
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }

    /// <summary>
    /// Geheimer Teil des Einladungslinks (<c>/v/{code}</c>); null, solange der
    /// Verein keinen hat oder der Link abgeschaltet ist. Wer den Code kennt,
    /// kann eine Beitrittsanfrage stellen - mehr nicht, die Freigabe bleibt
    /// beim Verein. Ein neuer Code ersetzt den alten, der damit ungültig wird.
    /// </summary>
    public string? InviteCode { get; set; }

    /// <summary>
    /// Gesetzt nur beim erfundenen Verein eines Gastzugangs (bis wann er besteht); null = echter Verein.
    /// Gast-Vereine tauchen in keiner Liste und keiner Statistik echter Nutzer:innen auf.
    /// </summary>
    public DateTimeOffset? GuestUntil { get; set; }

    /// <summary>
    /// Soll an Arbeitsstunden je Mitglied und Jahr (1-200); null = kein Soll (Standard). Freiwillig je Verein
    /// (Vorschau Vereinsleben): Es steuert nur die Anzeige "x von y Stunden", nichts wird erzwungen.
    /// </summary>
    public int? WorkHoursTargetPerYear { get; set; }

    /// <summary>
    /// Vereinspaket (Vorschau Vereinsleben): Testzeit endet an diesem Tag (einschließlich); null = nie eine gehabt.
    /// Der Stand ist nur eine Auskunft - nichts wird deswegen gesperrt.
    /// </summary>
    public DateOnly? PaketTestBis { get; set; }

    /// <summary>Vereinspaket: bezahlt bis einschließlich diesem Tag; null = nie bezahlt.</summary>
    public DateOnly? PaketBezahltBis { get; set; }

    /// <summary>Vereinspaket, Rechnungsdaten (Kontaktdaten des Vereins, ggf. mit Name einer Ansprechperson).</summary>
    public string? PaketRechnungsname { get; set; }
    public string? PaketRechnungsanschrift { get; set; }
    public string? PaketRechnungsEmail { get; set; }

    /// <summary>Notiz nur für den Betreiber; erscheint nirgends beim Verein.</summary>
    public string? PaketNotiz { get; set; }

    /// <summary>
    /// Öffentliche Vereinsseite (OV1, Vorschau Vereinsleben): an/aus, Adresse (/vereine/{slug}) und ein Kontakt-Freitext.
    /// Öffentlich werden nur, was die Verwaltung je Gruppe, Termin und Prüfung ausdrücklich freigibt - nie Namen.
    /// </summary>
    public bool OeffentlichAktiv { get; set; }
    public string? OeffentlichSlug { get; set; }
    public string? OeffentlichKontakt { get; set; }

    public ICollection<Group> Groups { get; set; } = new List<Group>();
    public ICollection<ClubTrainer> Trainers { get; set; } = new List<ClubTrainer>();
    public ICollection<ClubMembership> Memberships { get; set; } = new List<ClubMembership>();
}
