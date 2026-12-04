using Dogity.Domain.Common;

namespace Dogity.Domain.Community;

/// <summary>
/// Die Stammdaten einer Person in der Vereinsliste (Paket VL8, Vorschau Vereinsleben): Vereine führen ihre Mitglieder
/// bisher in Excel, weil Dogity nur die Konten kennt. Ein Datensatz gehört entweder zu einem Dogity-Konto mit
/// Mitgliedschaft im Verein (<see cref="UserId"/> gesetzt; der Name kommt immer aus dem Konto, es gibt keine Kopie)
/// oder zu einer Person ohne Konto (<see cref="UserId"/> leer; dann tragen <see cref="FirstName"/> und
/// <see cref="LastName"/> den Namen). Bewusst keine Anschrift, kein Geburtsdatum, kein Telefon, keine E-Mail:
/// Dafür haben die Vereine ihre eigene Software, und jedes Feld wäre eine weitere Angabe zu einer Person.
///
/// Wird endgültig gelöscht, nicht weich: von der Verwaltung, mit dem Ende der Dogity-Mitgliedschaft, mit dem Konto,
/// mit dem Verein oder vom täglichen Aufbewahrungslauf (siehe <c>ClubMemberRecordCleanup</c>).
/// </summary>
public class ClubMemberRecord : Entity
{
    public Guid ClubId { get; set; }
    public Club? Club { get; set; }

    /// <summary>Gesetzt = Dogity-Konto mit Mitgliedschaft im Verein; leer = Person ohne Konto.</summary>
    public Guid? UserId { get; set; }

    /// <summary>Nur bei Personen ohne Konto (dort beide Pflicht); bei einem Konto leer.</summary>
    public string? FirstName { get; set; }
    public string? LastName { get; set; }

    /// <summary>Frei vergebene Nummer des Vereins; eindeutig je Verein, wenn gesetzt (der Dienst prüft sie).</summary>
    public string? MemberNumber { get; set; }

    /// <summary>Vereinseintritt - unabhängig vom Beitritt in Dogity.</summary>
    public DateOnly? JoinedOn { get; set; }

    /// <summary>Austritt; darf in der Zukunft liegen ("zum 31.12."), nicht vor <see cref="JoinedOn"/>.</summary>
    public DateOnly? LeftOn { get; set; }

    /// <summary>Das Hauptmitglied der Familie (ein anderer Datensatz desselben Vereins); nur eine Ebene.</summary>
    public Guid? FamilyHeadId { get; set; }

    /// <summary>Freie Notiz der Verwaltung (Teil B); sie lesen Mitgliederverwaltung, Verwaltung und Vorstand, die Person selbst nur im Datenexport.</summary>
    public string? Note { get; set; }

    public Guid? CreatedByUserId { get; set; }
}
