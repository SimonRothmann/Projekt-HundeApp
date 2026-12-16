namespace Dogity.Application.Common;

/// <summary>
/// Höchstlängen der Freitexte - eine Quelle für die Spalten (EF-Konfiguration)
/// und die Prüfungen in den Services. Das Frontend spiegelt sie in
/// <c>frontend/src/lib/textlaengen.ts</c> als maxLength.
///
/// Vorher kannte nur die Datenbank die Grenzen: Ein zu langer Text scheiterte
/// erst beim Speichern, als 500er ohne Meldung - und hielt als offline
/// erfasster Eintrag die ganze Warteschlange an (siehe
/// Dogity.Api/Hosting/Fehlerantworten.cs für das Netz darunter).
/// </summary>
public static class Textlaengen
{
    public const int TrainingsNotiz = 4000;
    public const int UebungsNotiz = 2000;
    public const int TrainerRueckmeldung = 2000;
    /// <summary>TrainingSession.OwnerReply: Rückfrage des Besitzers zum Trainer-Feedback.</summary>
    public const int FeedbackRueckfrage = 500;
    public const int EigeneUebung = 150;
    public const int FaehrtenKommentar = 2000;
    public const int MarkerBeschriftung = 200;
    /// <summary>GpsPoint.Material: Material eines Gegenstands (Auswahl aus <c>GegenstandsMaterial</c>).</summary>
    public const int GegenstandsMaterial = 40;
    /// <summary>Untergrund, Wetter, Wind einer Fährte.</summary>
    public const int Kurzangabe = 100;
    /// <summary>GpsTrack.ScentArticle: Geruchsartikel eines Mantrailing-Trails.</summary>
    public const int Geruchsartikel = 100;
    /// <summary>Goal.ExamNote: Anmerkung zum Prüfungsergebnis.</summary>
    public const int PruefungsNotiz = 500;
    /// <summary>GroupRegistration: Vor-/Nachname der Angemeldeten und Rufname des Hundes.</summary>
    public const int Anmeldename = 100;
    /// <summary>Dog.Name: Rufname des Hundes.</summary>
    public const int Hundename = 100;
    /// <summary>Dog.Breed und GroupRegistration.DogBreed.</summary>
    public const int Hunderasse = 100;
    /// <summary>GroupRegistration.Phone.</summary>
    public const int Telefon = 30;
    /// <summary>GroupRegistration.Notes: Notiz der Trainer:innen zur Anmeldung.</summary>
    public const int AnmeldeNotiz = 500;
    /// <summary>DogPause.Note: Notiz zur Trainingspause eines Hundes.</summary>
    public const int PausenNotiz = 500;
    /// <summary>DogHealthRecord.Title: Titel eines Gesundheitseintrags (Impfung, Entwurmung, Tierarzttermin ...).</summary>
    public const int GesundheitTitel = 100;
    /// <summary>Fester Titel der Gewichtseinträge (DogHealthKind.Weight); die Oberfläche blendet das Feld aus.</summary>
    public const string GewichtTitel = "Gewicht";
    /// <summary>DogHealthRecord.Note: Notiz zu einem Gesundheitseintrag.</summary>
    public const int GesundheitNotiz = 500;
    /// <summary>TrainingNote.Text: ein Eintrag auf dem Merkzettel fürs nächste Training.</summary>
    public const int MerkzettelText = 500;
    /// <summary>PushSubscription.Endpoint: Adresse beim Push-Dienst (kein Freitext, vom Browser geliefert).</summary>
    public const int PushEndpoint = 2048;
    /// <summary>PushSubscription.P256dh/Auth: Schlüssel des Geräts (base64url, 87 bzw. 22 Zeichen).</summary>
    public const int PushSchluessel = 200;
    /// <summary>PushSubscription.UserAgent: Kurzbezeichnung des Geräts, vom Server gebildet.</summary>
    public const int GeraeteBezeichnung = 200;
    /// <summary>Sport.NameEn: englischer Name, so lang wie <c>Sport.Name</c>.</summary>
    public const int SportNameEn = 100;
    /// <summary>Regulation.NameEn: englischer Name, so lang wie <c>Regulation.Name</c>.</summary>
    public const int OrdnungNameEn = 100;
    /// <summary>Exercise.NameEn: englischer Name, so lang wie <c>Exercise.Name</c>.</summary>
    public const int UebungNameEn = 150;
    /// <summary>Exercise.DescriptionEn: englische Beschreibung; die Spalte ist wie die deutsche unbegrenzt, das Formular begrenzt beide auf 2000.</summary>
    public const int UebungBeschreibungEn = 2000;
    /// <summary>Exercise.ScoringCriteriaEn: englische Bewertungskriterien, so lang wie <c>Exercise.ScoringCriteria</c>.</summary>
    public const int UebungBewertungEn = 1000;
    /// <summary>Regulation.DescriptionEn: englische Beschreibung, so lang wie <c>Regulation.Description</c>.</summary>
    public const int OrdnungBeschreibungEn = 2000;
    /// <summary>RegulationExercise.ScoringNotesEn: englische Bewertungshinweise, so lang wie <c>RegulationExercise.ScoringNotes</c>.</summary>
    public const int OrdnungsuebungHinweisEn = 1000;
    /// <summary>Club.Name: Name des Vereins.</summary>
    public const int VereinsName = 150;
    /// <summary>Club.Description: Beschreibung des Vereins; die Spalte ist unbegrenzt, die Verwaltung des Vereins begrenzt sie auf 500.</summary>
    public const int VereinsBeschreibung = 500;
    /// <summary>ClubExam.Location: Ort eines Prüfungstags.</summary>
    public const int PruefungsOrt = 100;
    /// <summary>ClubExam.JudgeName: Name der Richter:in.</summary>
    public const int PruefungsRichter = 100;
    /// <summary>ClubExam.Note: Bemerkung zum Prüfungstag.</summary>
    public const int PruefungsBemerkung = 500;
    /// <summary>ClubExamEntry.GuestHandlerName und GuestDogName: Name von Hundeführer:in und Hund eines Gast-Teams.</summary>
    public const int GastName = 100;
    /// <summary>ClubExamEntry.GuestInfo: Verein und Rasse eines Gast-Teams, frei geschrieben.</summary>
    public const int GastInfo = 200;
    /// <summary>ClubWorkEvent.Title: Titel eines Arbeitseinsatzes.</summary>
    public const int ArbeitseinsatzTitel = 100;
    /// <summary>ClubWorkEvent.Note: Notiz zu einem Arbeitseinsatz.</summary>
    public const int ArbeitseinsatzNotiz = 500;
    /// <summary>ClubEvent.Title: Titel eines Vereinstermins.</summary>
    public const int VereinsterminTitel = 100;
    /// <summary>ClubEvent.Location: Ort eines Vereinstermins (wie beim Gruppentermin).</summary>
    public const int VereinsterminOrt = 200;
    /// <summary>ClubEvent.Notes: Notiz zu einem Vereinstermin (wie beim Gruppentermin).</summary>
    public const int VereinsterminNotiz = 2000;
    /// <summary>ClubAnnouncement.Title: Titel einer Mitteilung an Verein oder Gruppe.</summary>
    public const int MitteilungTitel = 120;
    /// <summary>ClubAnnouncement.Body: Text einer Mitteilung an Verein oder Gruppe.</summary>
    public const int MitteilungText = 2000;
    /// <summary>ClubWorkGuest.FirstName und LastName: Vor- und Nachname einer Helfer:in ohne Konto.</summary>
    public const int ArbeitseinsatzGastName = 100;
    /// <summary>ClubMemberRecord.FirstName und LastName: Vor- und Nachname einer Person ohne Konto in der Vereinsliste.</summary>
    public const int MitgliedsName = 100;
    /// <summary>ClubMemberRecord.MemberNumber: Mitgliedsnummer in der Vereinsliste (frei, z. B. "0815" oder "A-12").</summary>
    public const int Mitgliedsnummer = 20;
    /// <summary>ClubMemberRecord.Note: Notiz der Verwaltung zu einer Person der Vereinsliste.</summary>
    public const int MitgliedsNotiz = 1000;
    /// <summary>Wartungshinweis.Text: eigener Text des Banners.</summary>
    public const int WartungshinweisText = 300;
    /// <summary>Club.PaketRechnungsname: Name auf der Rechnung des Vereinspakets.</summary>
    public const int PaketRechnungsname = 200;
    /// <summary>Club.PaketRechnungsanschrift: mehrzeilige Anschrift auf der Rechnung.</summary>
    public const int PaketRechnungsanschrift = 500;
    /// <summary>Club.PaketRechnungsEmail: Adresse für die Rechnung.</summary>
    public const int PaketRechnungsEmail = 200;
    /// <summary>Club.PaketNotiz: Notiz des Betreibers zum Vereinspaket.</summary>
    public const int PaketNotiz = 1000;
    /// <summary>Club.OeffentlichKontakt: Kontaktzeile der öffentlichen Vereinsseite.</summary>
    public const int OeffentlichKontakt = 300;
    /// <summary>Suchbegriff der Admin-Nutzerliste (wird nicht gespeichert).</summary>
    public const int NutzerSuche = 100;
    /// <summary>ApplicationUser.FirstName und LastName: Vor- und Nachname einer Person; die Spalten selbst sind unbegrenzt, diese Grenze prüfen Registrierung und Profil.</summary>
    public const int PersonenName = 100;

    /// <summary>
    /// Meldung, wenn <paramref name="text"/> (ohne Rand-Leerzeichen, so wie er
    /// gespeichert wird) länger ist als erlaubt - sonst null.
    /// </summary>
    public static string? ZuLang(string? text, int hoechstens, string was) =>
        text is not null && text.Trim().Length > hoechstens
            ? $"{was} ist zu lang (höchstens {hoechstens} Zeichen)."
            : null;
}
