using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// Der Mitgliedsbeitrag eines Jahres ist bezahlt (Paket VL8 Teil B, Vorschau Vereinsleben): nur der Haken, kein
/// Betrag und kein Zahlungsweg - Dogity führt keine Buchhaltung. Eine Zeile je Datensatz und Jahr; "offen" ist,
/// wo es keine Zeile gibt. Bei Familien steht der Haken beim Hauptmitglied.
///
/// Zurücknehmen und Löschen des Datensatzes entfernen die Zeile endgültig (siehe <c>ClubMemberRecordCleanup</c>).
/// </summary>
public class ClubMemberFee : Entity
{
    public Guid RecordId { get; set; }
    public ClubMemberRecord? Record { get; set; }

    public int Year { get; set; }

    public DateTimeOffset PaidAt { get; set; }

    public Guid? MarkedByUserId { get; set; }
}
